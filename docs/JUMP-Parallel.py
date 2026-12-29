"""JUMP: lokal extraktion och separation. Python 3.11 eller 3.12."""
from pathlib import Path
import subprocess,sys,tempfile,venv,shutil

import zipfile,os
def compatible(cmd):
    try:
        probe="import sys; print('OK' if sys.version_info[:2] in ((3,11),(3,12)) and sys.maxsize>2**32 else 'NO')"
        return subprocess.check_output(cmd+['-c',probe],timeout=10,stderr=subprocess.DEVNULL).strip()==b'OK'
    except (OSError,subprocess.SubprocessError):
        return False

def setup(gpu=False):
    home=Path.home()
    rel='Scripts/python.exe' if sys.platform=='win32' else 'bin/python'
    print('Startad med',sys.version.split()[0],sys.executable,flush=True)
    env=home/'.jump-audio-v1'
    if env.exists() and not compatible([str(env/rel)]):
        env=home/'.jump-audio-413'
    py=env/rel
    if not compatible([str(py)]):
        candidates=[[sys.executable]]
        for v in ('3.12','3.11'):
            if sys.platform=='win32':
                folder='Python'+v.replace('.','')
                candidates.extend([[str(home/'AppData'/'Local'/'Programs'/'Python'/folder/'python.exe')],
                    [str(Path(os.environ.get('ProgramFiles',r'C:\Program Files'))/folder/'python.exe')],['py','-'+v]])
            else:
                candidates.append(['python'+v])
        base=next((c for c in candidates if compatible(c)),None)
        if not base:
            raise RuntimeError('Hittade ingen 64-bitars Python 3.12 eller 3.11. Installera Python 3.12 (64 bitar) och starta om hjälparen.')
        if env.exists():
            raise RuntimeError('Kontrollera den befintliga miljön '+str(env))
        subprocess.run(base+['-m','venv',str(env)],check=True)
    print('Använder',py,flush=True)
    if not (env/'ok').exists():
        cmd=[str(py),'-m','pip','install']
        subprocess.run(cmd+['torch==2.5.1','torchaudio==2.5.1']+([] if sys.platform=='darwin' else ['--index-url','https://download.pytorch.org/whl/'+('cu121' if gpu else 'cpu')]),check=True)
        subprocess.run(cmd+['demucs==4.0.1','numpy==1.26.4','soundfile','imageio-ffmpeg'],check=True)
        (env/'ok').touch()
    return py

def process(src,split):
    out=src.with_name(src.stem+'-JUMP')
    count=1
    while out.exists():
        count+=1
        out=src.with_name(src.stem+'-JUMP-'+str(count))
    ff=shutil.which('ffmpeg')
    if not ff:
        import imageio_ffmpeg
        ff=imageio_ffmpeg.get_ffmpeg_exe()
    def convert(a,b):
        args=['-codec:a','libmp3lame','-b:a','192k'] if b.suffix=='.mp3' else []
        subprocess.run([ff,'-v','error','-nostdin','-protocol_whitelist','file','-i',str(a),'-map','0:a:0','-vn','-ar','44100','-ac','2',*args,str(b)],check=True)
    with tempfile.TemporaryDirectory() as tmp:
        d=Path(tmp)
        convert(src,d/'Mix.wav')
        out.mkdir()
        convert(d/'Mix.wav',out/'Mix.mp3')
        print('Ljudfil sparad i',out,flush=True)
        if split:
            print('Separering pågår. Första gången hämtas modellen.',flush=True)
            separate(d)
            from concurrent.futures import ThreadPoolExecutor
            with ThreadPoolExecutor(max_workers=min(2,int(os.environ['JUMP_THREADS']))) as pool:
                tasks=[pool.submit(convert,f,out/(f.stem+'.mp3')) for f in d.glob('*.wav') if f.stem!='Mix']
                for task in tasks:task.result()
    if split:
        files=list(out.glob('*.mp3'))
        if len(files)!=7:raise RuntimeError('Saknar spår. Kontrollera mappen.')
    return out

def separate(d):
    from demucs.pretrained import get_model
    from demucs.apply import apply_model
    from pathlib import Path
    import torch,soundfile as sf
    torch.set_num_threads(int(os.environ['JUMP_THREADS']))
    torch.set_num_interop_threads(1)
    x,sr=sf.read(d/'Mix.wav',dtype='float32')
    model=get_model('htdemucs_6s').eval()
    mix=torch.from_numpy(x.T.copy())
    ref=mix.mean(0)
    scale=ref.std().clamp_min(1e-7)
    with torch.no_grad():
        device='cuda' if os.getenv('JUMP_CPU')!='1' and torch.cuda.is_available() else 'cpu'
        data=((mix-ref.mean())/scale)[None]
        def run(dev):
            print('Separering •',dev.upper(),'• tid kvar visas efter första blocket (< i förloppsraden)',flush=True)
            return apply_model(model,data,device=dev,progress=True,shifts=1,num_workers=0)[0].cpu()
        try:
            out=run(device)
        except RuntimeError as err:
            if device=='cpu':raise
            print('GPU-fel. Startar om på CPU.',err,flush=True)
            model.cpu()
            out=run('cpu')
    for name,t in zip(model.sources,out):
     sf.write(d/(name+'.wav'),(t*scale+ref.mean()).numpy().T,sr)


from http.server import BaseHTTPRequestHandler,ThreadingHTTPServer
import secrets,threading,queue,json,base64,time

HOST='127.0.0.1'
PORT=47613
ORIGIN='https://urbangustafsson.github.io'
KEYS=['Mix','vocals','drums','bass','other','guitar','piano']
LOCK=threading.Lock()
TOKEN=secrets.token_hex(6)
LIMIT=256*1024*1024

class Bridge(BaseHTTPRequestHandler):
    timeout=60
    def allowed(self):
        return self.headers.get('Host')==f'{HOST}:{PORT}' and self.headers.get('Origin')==ORIGIN
    def headers_out(self,status):
        self.send_response(status)
        self.send_header('Access-Control-Allow-Origin',ORIGIN)
        self.send_header('Access-Control-Allow-Methods','POST, OPTIONS')
        self.send_header('Access-Control-Allow-Headers','content-type, x-jump-code, x-jump-threads')
        self.send_header('Access-Control-Allow-Private-Network','true')
        self.send_header('Cache-Control','no-store')
        self.send_header('Content-Type','application/x-ndjson')
        self.end_headers()
    def do_OPTIONS(self):
        if not self.allowed():return self.send_error(403)
        self.headers_out(204)
    def emit(self,**msg):
        self.wfile.write((json.dumps(msg)+'\n').encode())
    def do_POST(self):
        if not self.allowed():return self.send_error(403)
        if not secrets.compare_digest(self.headers.get('X-Jump-Code','').encode(),TOKEN.encode()):
            return self.headers_out(401)
        if self.path=='/check':return self.headers_out(204)
        threads=self.headers.get('X-Jump-Threads')
        if self.path!='/split' or threads not in ('1','2','4','6','8'):return self.headers_out(400)
        size=self.headers.get('Content-Length','')
        if not size.isdecimal() or len(size)>10 or not 0<int(size)<=LIMIT:return self.headers_out(413)
        if not LOCK.acquire(False):return self.headers_out(409)
        try:
            with tempfile.TemporaryDirectory(prefix='jump-') as tmp:
                src=Path(tmp)/'input.bin'
                remaining=int(size)
                with src.open('wb') as f:
                    while remaining:
                        chunk=self.rfile.read(min(remaining,1024*1024))
                        if not chunk:return
                        f.write(chunk)
                        remaining-=len(chunk)
                self.headers_out(200)
                n=min(int(threads),os.cpu_count() or 1)
                self.emit(status=f'Demucs · {n} CPU-trådar')
                env=dict(os.environ,JUMP_CPU='1',JUMP_THREADS=str(n),OMP_NUM_THREADS=str(n),MKL_NUM_THREADS=str(n),PYTHONIOENCODING='utf-8')
                p=subprocess.Popen([str(PY),str(Path(__file__).resolve()),'--worker',str(src)],env=env,stdout=subprocess.PIPE,stderr=subprocess.STDOUT,text=True,encoding='utf-8',errors='replace')
                q=queue.Queue()
                def read():
                    for line in p.stdout:
                        print(line.rstrip(),flush=True)
                        if '%|' in line:q.put(line.strip()[:140])
                threading.Thread(target=read,daemon=True).start()
                try:
                    while p.poll() is None:
                        try:self.emit(status=q.get(timeout=2))
                        except queue.Empty:self.emit(tick=True)
                    if p.returncode:return self.emit(error='Python avbröt. Läs felmeddelandet i Python-fönstret.')
                    for key in KEYS:
                        data=(Path(tmp)/'input-JUMP'/(key+'.mp3')).read_bytes()
                        for i in range(0,len(data),196608):
                            self.emit(key=key,data=base64.b64encode(data[i:i+196608]).decode())
                    self.emit(done=True)
                finally:
                    if p.poll() is None:
                        p.terminate()
                        p.wait()
        except (BrokenPipeError,ConnectionResetError):pass
        finally:LOCK.release()

if __name__=='__main__':
    if len(sys.argv)==3 and sys.argv[1]=='--worker':
        process(Path(sys.argv[2]),True)
    else:
        try:
            print('J.U.M.P 4.4.13a - lokal CPU-hjälpare. Förbereder Python ...',flush=True)
            PY=setup(False)
            with ThreadingHTTPServer((HOST,PORT),Bridge) as http:
                print('Anslutningskod:',TOKEN,'\nLåt fönstret vara öppet. Avsluta med Ctrl+C.',flush=True)
                http.serve_forever()
        except KeyboardInterrupt:pass
        except OSError as exc:
            print('Kontrollera om hjälparen redan körs.' if getattr(exc,'winerror',0)==10048 else 'Systemfel',exc)
            input('Tryck Enter för att stänga.')
        except Exception as exc:
            print('Kunde inte starta.',exc)
            input('Tryck Enter för att stänga.')
