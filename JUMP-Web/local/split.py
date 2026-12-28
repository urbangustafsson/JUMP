from demucs.pretrained import get_model
from demucs.apply import apply_model
import torch,soundfile as sf,sys
from pathlib import Path
d=Path(sys.argv[1])
x,sr=sf.read(d/'Mix.wav',dtype='float32')
model=get_model('htdemucs_6s').eval()
mix=torch.from_numpy(x.T.copy())
ref=mix.mean(0)
scale=ref.std().clamp_min(1e-7)
with torch.no_grad():
 out=apply_model(model,((mix-ref.mean())/scale)[None],device='cpu',progress=True,shifts=1)[0]
for name,t in zip(model.sources,out):
 sf.write(d/(name+'.wav'),(t*scale+ref.mean()).numpy().T,sr)
