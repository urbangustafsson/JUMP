"""Lokal konvertering av video och ljud till MP3."""
from pathlib import Path
import shutil, subprocess, sys, venv, tempfile

types = "mp4 webm mov mkv avi m4v wav m4a flac ogg aac opus wma".split()

def encoder():
    ff = shutil.which('ffmpeg')
    if ff:
        return ff
    for name in ['.jump-audio-v1','.jump-cu121-v1','.jump-extract','.jump-mp3']:
        env = Path.home()/name
        py = env/('Scripts/python.exe' if sys.platform=='win32' else 'bin/python')
        if name=='.jump-mp3' and not py.exists():
            venv.create(env,with_pip=True)
        if not py.exists():
            continue
        for attempt in range(2):
            r=subprocess.run([str(py),'-c','import imageio_ffmpeg as f; print(f.get_ffmpeg_exe())'],capture_output=True,text=True)
            if r.returncode==0 and Path(r.stdout.strip()).is_file():
                return r.stdout.strip()
            if name!='.jump-mp3' or attempt:
                break
            print('Hämtar FFmpeg för engångsinstallation…',flush=True)
            subprocess.run([str(py),'-m','pip','install','imageio-ffmpeg'],check=True)
    raise RuntimeError('Kunde inte hitta FFmpeg. Kontrollera internetanslutningen vid första start.')

def convert(src):
    src=Path(src).resolve()
    if not src.is_file() or src.suffix.lower()[1:] not in types:
        raise ValueError('Välj en lokal video- eller ljudfil, exempelvis MP4.')
    ff=encoder()
    with tempfile.TemporaryDirectory(dir=src.parent) as folder:
        tmp=Path(folder)/'ljud.mp3'
        r=subprocess.run([ff,'-v','error','-nostdin','-protocol_whitelist','file,pipe','-i',str(src),'-map','0:a:0','-vn','-map_metadata','-1','-c:a','libmp3lame','-b:a','320k','-ar','44100','-ac','2',str(tmp)],capture_output=True)
        if r.returncode or not tmp.stat().st_size:
            raise ValueError('Kan inte läsa ljudspåret. Kontrollera att videon har ljud och går att spela.')
        for i in range(1,10000):
            out=src.with_name(src.stem+('' if i==1 else f' ({i})')+'.mp3')
            try:
                dest=out.open('xb')
            except FileExistsError:
                continue
            try:
                with dest,tmp.open('rb') as data:
                    shutil.copyfileobj(data,dest)
            except Exception:
                out.unlink(missing_ok=True)
                raise
            return out
        raise RuntimeError('För många filer med samma namn.')

if __name__=='__main__':
    import tkinter as tk
    from tkinter import filedialog,messagebox
    root=tk.Tk()
    root.withdraw()
    path=sys.argv[1] if len(sys.argv)>1 else filedialog.askopenfilename(title='J.U.M.P – välj video eller ljud för MP3',filetypes=[('Video och ljud',' '.join('*.'+t for t in types))])
    if path:
        try:
            result=convert(path)
            messagebox.showinfo('J.U.M.P – MP3',f'Klart! Filen finns här:\n{result}')
        except Exception as error:
            messagebox.showerror('J.U.M.P – MP3',str(error))
