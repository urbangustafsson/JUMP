from pathlib import Path
import subprocess,sys,tempfile,imageio_ffmpeg
src=Path(sys.argv[1]).resolve()
out=src.parent/(src.stem+'-JUMP')
out.mkdir(exist_ok=True)
def convert(a,b):
 subprocess.run([imageio_ffmpeg.get_ffmpeg_exe(),'-y','-v','error','-i',str(a),'-vn','-ar','44100','-ac','2',str(b)],check=True)
with tempfile.TemporaryDirectory() as tmp:
 d=Path(tmp)
 convert(src,d/'Mix.wav')
 convert(d/'Mix.wav',out/'Mix.mp3')
 subprocess.run([sys.executable,str(Path(__file__).with_name('split.py')),tmp],check=True)
 for f in d.glob('*.wav'):
  if f.stem!='Mix':convert(f,out/(f.stem+'.mp3'))
