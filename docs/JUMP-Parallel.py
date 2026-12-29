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

import re, uuid
from urllib.parse import unquote
JOBS={}
FIFO=queue.Queue()
STOP=threading.Event()

def work():
    while not STOP.is_set():
        ident=FIFO.get()
        if ident is None:return
        with LOCK:
            job=JOBS.get(ident)
            if not job:continue
            job.update(state='running',percent=0)
        proc=None
        try:
            n=job['threads']
            env=dict(os.environ,JUMP_CPU='1',JUMP_THREADS=str(n),OMP_NUM_THREADS=str(n),MKL_NUM_THREADS=str(n),PYTHONIOENCODING='utf-8')
            src=ROOT/ident/'input.bin'
            proc=subprocess.Popen([str(PY),str(Path(__file__).resolve()),'--worker',str(src)],env=env,stdout=subprocess.PIPE,stderr=subprocess.STDOUT,text=True,encoding='utf-8',errors='replace')
            with LOCK:
                job['proc']=proc
                if STOP.is_set() or job.get('cancel'):proc.terminate()
            with proc.stdout:
                for line in proc.stdout:
                    print(line.rstrip(),flush=True)
                    match=re.search(r'(\d+)%\|',line)
                    if match:
                        with LOCK:job['percent']=min(99,int(match[1]))
            if proc.wait() or not all((ROOT/ident/'input-JUMP'/(k+'.mp3')).stat().st_size for k in KEYS):
                raise RuntimeError('Kontrollera Python-fönstret')
            src.unlink(missing_ok=True)
            with LOCK:job.update(state='ready',percent=100)
        except Exception as exc:
            print('Jobb',ident,exc,flush=True)
            with LOCK:job.update(state='error')
        finally:
            if proc and proc.poll() is None:proc.kill();proc.wait()
            with LOCK:
                job.pop('proc',None)
                if job.get('cancel'):
                    JOBS.pop(ident,None)
                    shutil.rmtree(ROOT/ident,ignore_errors=True)

class Bridge(BaseHTTPRequestHandler):
    timeout=90
    def allowed(self):
        return self.headers.get('Host')==f'{HOST}:{PORT}' and self.headers.get('Origin')==ORIGIN
    def reply(self,status,data=None):
        body=json.dumps(data).encode() if data is not None else b''
        self.send_response(status)
        self.send_header('Access-Control-Allow-Origin',ORIGIN)
        self.send_header('Access-Control-Allow-Methods','POST, OPTIONS')
        self.send_header('Access-Control-Allow-Headers','content-type, x-jump-code, x-jump-owner, x-jump-meta')
        self.send_header('Access-Control-Allow-Private-Network','true')
        self.send_header('Cache-Control','no-store')
        self.send_header('Content-Type','application/json')
        self.end_headers()
        if body:self.wfile.write(body)
    def do_OPTIONS(self):
        if not self.allowed():return self.send_error(403)
        self.reply(204)
    def do_POST(self):
        if not self.allowed():return self.send_error(403)
        if not secrets.compare_digest(self.headers.get('X-Jump-Code','').encode(),TOKEN.encode()):return self.reply(401)
        owner=self.headers.get('X-Jump-Owner','')
        if not re.fullmatch('[a-f0-9-]{36}',owner):return self.reply(400)
        if self.path=='/jobs':
            with LOCK:
                rows=[{k:j[k] for k in ('id','title','target','original','state','percent','threads')} for j in JOBS.values() if j['owner']==owner and j['state']!='receiving']
            return self.reply(200,dict(version=55,jobs=rows))
        if self.path=='/queue':
            try:
                meta=json.loads(unquote(self.headers['X-Jump-Meta']))
                size=int(self.headers['Content-Length'])
                target=str(uuid.UUID(meta['target'])) if meta['target'] else ''
                title=meta['title']
                original=meta['original']
                n=int(meta['threads'])
                if n not in (1,2,4,6,8) or not isinstance(title,str) or not isinstance(original,str) or len(title)>512 or len(original)>4096:raise ValueError()
            except (TypeError,KeyError,ValueError):return self.reply(400)
            if not 0<size<=LIMIT:return self.reply(413)
            ident=str(uuid.uuid4())
            with LOCK:
                if len(JOBS)>=24 or target and any(j['owner']==owner and j['target']==target for j in JOBS.values()):return self.reply(409)
                JOBS[ident]=dict(id=ident,owner=owner,target=target,original=original,title=title,threads=min(n,os.cpu_count() or 1),state='receiving',percent=0)
            try:
                folder=ROOT/ident
                folder.mkdir()
                with (folder/'input.bin').open('wb') as f:
                    while size:
                        chunk=self.rfile.read(min(size,1024*1024))
                        if not chunk:raise OSError('Överföringen avbröts')
                        f.write(chunk)
                        size-=len(chunk)
            except OSError:
                with LOCK:JOBS.pop(ident,None)
                shutil.rmtree(ROOT/ident,ignore_errors=True)
                return self.reply(500)
            with LOCK:
                JOBS[ident]['state']='queued'
                FIFO.put(ident)
            return self.reply(202,{'id':ident})
        parts=self.path.strip('/').split('/')
        if len(parts)<2:return self.reply(404)
        action,ident=parts[:2]
        with LOCK:
            job=JOBS.get(ident)
            if not job or job['owner']!=owner or job['state']=='receiving':return self.reply(404)
            if action=='get' and len(parts)==3 and parts[2] in KEYS and job['state']=='ready':
                stream=(ROOT/ident/'input-JUMP'/(parts[2]+'.mp3')).open('rb')
            elif action=='drop':
                if job['state']=='running':
                    job['cancel']=True
                    if job.get('proc'):job['proc'].terminate()
                else:
                    del JOBS[ident]
                    shutil.rmtree(ROOT/ident,ignore_errors=True)
                return self.reply(204)
            else:return self.reply(400)
        with stream:
            self.send_response(200)
            self.send_header('Access-Control-Allow-Origin',ORIGIN)
            self.send_header('Content-Type','audio/mpeg')
            self.send_header('Content-Length',str(os.fstat(stream.fileno()).st_size))
            self.send_header('Cache-Control','no-store')
            self.end_headers()
            shutil.copyfileobj(stream,self.wfile)

def serve():
    global ROOT,PY
    print('J.U.M.P 5.5.0 · lokal jobbkö. Förbereder Python ...',flush=True)
    PY=setup(False)
    with tempfile.TemporaryDirectory(prefix='jump-queue-',ignore_cleanup_errors=True) as tmp, ThreadingHTTPServer((HOST,PORT),Bridge) as http:
        ROOT=Path(tmp)
        worker=threading.Thread(target=work,daemon=True)
        worker.start()
        print('Anslutningskod:',TOKEN,'\nBehåll fönstret öppet tills JUMP visar Sparat. Ctrl+C avslutar kön och tar bort lokala resultat.',flush=True)
        try:http.serve_forever()
        finally:
            STOP.set()
            with LOCK:
                for j in JOBS.values():
                    if j.get('proc'):j['proc'].terminate()
            FIFO.put(None)
            worker.join(timeout=10)

if __name__=='__main__':
    if len(sys.argv)==3 and sys.argv[1]=='--worker':process(Path(sys.argv[2]),True)
    else:
        try:serve()
        except KeyboardInterrupt:pass
        except Exception as exc:
            print('Kontrollera om en annan hjälpare redan körs.',exc)
            input('Tryck Enter för att stänga.')
