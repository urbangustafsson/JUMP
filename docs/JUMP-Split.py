"""JUMP: lokal extraktion och separation. Python 3.11 eller 3.12."""
from pathlib import Path
import subprocess,sys,tempfile,venv,shutil

import zipfile,os
def nvidia():
    try:
        return subprocess.check_output(['nvidia-smi','--query-gpu=name','--format=csv,noheader'],text=True,timeout=6).strip()
    except (OSError,subprocess.SubprocessError):
        return ''

def setup(gpu=False):
    if sys.version_info[:2] not in [(3,11),(3,12)]:
        raise RuntimeError("Installera Python 3.11 eller 3.12 (64 bitar).")
    env=Path.home()/('.jump-cu121-v1' if gpu else '.jump-audio-v1')
    py=env/('Scripts/python.exe' if sys.platform=='win32' else 'bin/python')
    if not py.exists(): venv.create(env,with_pip=True)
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
        subprocess.run([ff,'-v','error','-nostdin','-i',str(a),'-map','0:a:0','-vn','-ar','44100','-ac','2',*args,str(b)],check=True)
    with tempfile.TemporaryDirectory() as tmp:
        d=Path(tmp)
        convert(src,d/'Mix.wav')
        out.mkdir()
        convert(d/'Mix.wav',out/'Mix.mp3')
        print('Ljudfil sparad i',out,flush=True)
        if split:
            print('Separering pågår. Första gången hämtas modellen.',flush=True)
            separate(d)
            for f in d.glob('*.wav'):
                if f.stem!='Mix':convert(f,out/(f.stem+'.mp3'))
    if split:
        files=list(out.glob('*.mp3'))
        if len(files)!=7:raise RuntimeError('Saknar spår. Kontrollera mappen.')
        with zipfile.ZipFile(out/'JUMP.zip','w') as archive:
            for file in files:archive.write(file,file.name)
        print('Sparat • 7 MP3 och JUMP.zip',flush=True)
    return out

def separate(d):
    from demucs.pretrained import get_model
    from demucs.apply import apply_model
    from pathlib import Path
    import torch,soundfile as sf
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
            return apply_model(model,data,device=dev,progress=True,shifts=1)[0].cpu()
        try:
            out=run(device)
        except RuntimeError as err:
            if device=='cpu':raise
            print('GPU-fel. Startar om på CPU.',err,flush=True)
            model.cpu()
            out=run('cpu')
    for name,t in zip(model.sources,out):
     sf.write(d/(name+'.wav'),(t*scale+ref.mean()).numpy().T,sr)

if __name__=='__main__':
    if len(sys.argv)==3 and sys.argv[1] in ('mix','split'):
        print(process(Path(sys.argv[2]).resolve(),sys.argv[1]=='split'))
    else:
        import tkinter as tk
        from tkinter import filedialog,messagebox
        root=tk.Tk();root.withdraw()
        path=filedialog.askopenfilename(filetypes=[('Video och ljud','*.mp3 *.wav *.mp4 *.mov *.webm *.flac *.m4a *.ogg *.avi *.mkv *.aac *.opus *.wma *.m4v')],title='J.U.M.P – välj din video eller ljudfil')
        if not path:sys.exit()
        split=messagebox.askyesnocancel('J.U.M.P','Separera instrument? Ja ger sex spår och mix. Nej ger enbart MP3. Första gången installeras ljudpaket lokalt (kan kräva flera GB).')
        if split is None:sys.exit()
        try:
            if split:
                card=nvidia()
                gpu=bool(card) and messagebox.askyesno('J.U.M.P',card+' • Använd NVIDIA CUDA? Första gången installeras flera GB i en separat miljö. Nej använder CPU.')
                try:
                    py=setup(gpu)
                except Exception:
                    if not gpu or not messagebox.askyesno('J.U.M.P','GPU-installationen misslyckades. Fortsätt med CPU?'):raise
                    py=setup(False)
                os.environ['JUMP_CPU']='0' if gpu else '1'
                os.environ['TQDM_MININTERVAL']='0.2' 
                subprocess.run([str(py),str(Path(__file__).resolve()),'split',path],check=True)
                messagebox.showinfo('J.U.M.P','Klart! Öppna den nya JUMP-mappen bredvid originalet och importera alla sju MP3 samtidigt i appen. Där finns även JUMP.zip som säkerhetskopia.')
            else:
                if not shutil.which('ffmpeg'):
                    env=Path.home()/'.jump-extract'
                    py=env/('Scripts/python.exe' if sys.platform=='win32' else 'bin/python')
                    if not py.exists():venv.create(env,with_pip=True)
                    subprocess.run([str(py),'-m','pip','install','imageio-ffmpeg'],check=True)
                    subprocess.run([str(py),str(Path(__file__).resolve()),'mix',path],check=True)
                else:process(Path(path),False)
                messagebox.showinfo('J.U.M.P','Mix.mp3 finns i den nya JUMP-mappen bredvid originalet.')
        except Exception as e:
            messagebox.showerror('J.U.M.P','Bearbetningen avbröts. Kontrollera Python-version, internet och filformat. '+str(e))
            raise
