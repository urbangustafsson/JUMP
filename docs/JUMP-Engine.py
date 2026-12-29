from pathlib import Path
import subprocess,sys

import os
def compatible(cmd):
    try:
        probe="import sys; print('OK' if sys.version_info[:2] in ((3,11),(3,12)) and sys.maxsize>2**32 else 'NO')"
        return subprocess.check_output(cmd+['-c',probe],timeout=10,stderr=subprocess.DEVNULL).strip()==b'OK'
    except (OSError,subprocess.SubprocessError):
        return False

def setup():
    home=Path.home()
    rel='Scripts/python.exe' if sys.platform=='win32' else 'bin/python'
    print('Startad med',sys.version.split()[0],sys.executable,flush=True)
    env=home/'.jump-engine-v1'
    if env.exists() and not compatible([str(env/rel)]):
        env=home/'.jump-engine-alt'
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
    if not (env/'deps1').exists():
        subprocess.run([str(py),'-m','pip','install','--only-binary=:all:','numpy==1.26.4','sounddevice==0.5.3'],check=True)
        (env/'deps1').touch()
    return py

import secrets, json, time, threading, wave
from http.server import BaseHTTPRequestHandler, HTTPServer
HOST='127.0.0.1'
PORT=47614
CODE=secrets.token_hex(8)
ORIGIN='https://urbangustafsson.github.io'
AMPS={'btq': (1.1, 0.18, 0.12, 0.02), 'black': (1.55, 0.41, -0.24, 0.04), 'tweed': (2.4, -0.23, 0.42, 0.18), 'ac15': (2.85, 0.22, 0.38, 0.12), 'ac30': (3.5, 0.57, 0.21, 0.08), 'uk70': (4.4, -0.07, 0.59, 0.14), 'uk80': (6.6, 0.26, 0.48, 0.06), 'uk90': (9, 0.12, 0.19, 0.09), 'cali': (12, 0.31, -0.48, 0.01), 'us': (16, -0.09, -0.22, 0.04), 'line': (0, 0, 0, 0)}
class Engine:
    def __init__(self,plugin=None):
        self.plugin=plugin
        self.plugin_error=''
        self.plugin_name=str(getattr(plugin,'name','VST3')) if plugin is not None else '' 
        self.stream=None
        self.lock=threading.Lock()
        self.blocks=None
        self.saved={}
        self.last=0
        self.fault=''
        self.init(48000,0)
    def init(self,sr,ch):
        self.vst_pending=np.zeros((0,2),np.float32)
        self.vst_warmup=0
        self.sr=sr
        self.ch=ch
        self.prev=np.zeros(8,np.float32)
        self.cab=np.array([1,4,8,12,14,12,8,4,1],np.float32)/64
        self.echo=np.zeros((round(.29*sr),2),np.float32)
        self.ptr=0
        self.history=np.zeros(40,np.float32)
        self.post=np.zeros(5,np.float32)
        self.modbuf=np.zeros(round(.04*sr),np.float32)
        self.sample=0
        self.space=None
        self.drops=0
        self.peak=self.wetpeak=0
        self.fault=''
        self.done=False
        self.frames=0
        self.setopts({})
    def setopts(self,a):
        mode=a.get('fx','clean')
        if (mode not in AMPS and mode not in ('clean','crunch','rock','vst')) or (mode=='vst' and self.plugin is None):
            raise ValueError('Välj en tillgänglig effekt.')
        def num(key,default,lo,hi):return max(lo,min(hi,float(a.get(key,default))))
        self.opts=(mode,10**(num('gain',0,-24,24)/20),num('echo',0,0,45)/100,
                   num('listen',0,0,80)/100,num('drive',4,1,16),
                   num('tone',5,0,10),a.get('mod','off'),a.get('space','echo'))
    def process(self,x):
        mode,gain,mix,vol,drive,tone,mod,space=self.opts
        if mode!='vst' and (self.vst_warmup or len(self.vst_pending)):
            self.vst_warmup=0
            self.vst_pending=np.zeros((0,2),np.float32)
        y=x*gain
        if mode=='vst':
            try:
                z=np.asarray(self.plugin.process(np.stack((y,y)),self.sr,buffer_size=len(x),reset=False),dtype=np.float32)
                if z.ndim==1:z=z[None,:]
                if z.ndim!=2 or z.shape[0] not in (1,2):
                    raise ValueError('Expected mono or stereo output.')
                if z.shape[0]==1:z=np.repeat(z,2,axis=0)
                data=np.concatenate((self.vst_pending,z.T))
                if len(data)<len(x):
                    self.vst_warmup+=len(x)
                    if self.vst_warmup>self.sr:raise ValueError('No complete block after one second.')
                    wet=np.zeros((len(x),2),np.float32)
                    self.vst_pending=data
                else:
                    if len(data)>self.sr+len(x):raise ValueError('Unsupported output buffering.')
                    wet=data[:len(x)].copy()
                    self.vst_pending=data[len(x):].copy()
                    self.vst_warmup=0
            except Exception as exc:
                raise ValueError('VST3 '+self.plugin_name+': '+str(exc)[:180]) from exc
        else:
            pre=np.concatenate((self.history,y))
            self.history=pre[-40:].copy()
            if mode in AMPS and mode!='line':
                boost,bright,mid,bias=AMPS[mode]
                low=np.convolve(pre,np.full(41,1/41,np.float32),'valid')
                body=np.convolve(pre[24:],np.full(17,1/17,np.float32),'valid')
                shape=y+bright*(y-body)+mid*(body-low)
                raw=(np.tanh(shape*(drive*boost*.5)+bias)-np.tanh(np.float32(bias)))*.87
            elif mode in ('crunch','rock'):
                raw=np.tanh(y*drive*(3 if mode=='rock' else 1))
            else:raw=y
            buf=np.concatenate((self.prev,raw))
            self.prev=buf[-8:].copy()
            if mode not in ('clean','line'):
                y=np.convolve(buf,self.cab,mode='valid')*.65
            buf=np.concatenate((self.post,y))
            self.post=buf[-5:].copy()
            if tone!=5:
                y=y+(tone-5)*.17*(y-np.convolve(buf,np.full(6,1/6,np.float32),'valid'))
            if mod=='comp':y=np.tanh(y*2)*.74
            if mod in ('chorus','flange','trem'):
                pos=self.sample+np.arange(len(x))
                if mod=='trem':y=y*(.72+.28*np.sin(pos*(2*np.pi*4.6/self.sr)))
                else:
                    base,swing,hz=(.017,.003,.84) if mod=='chorus' else (.002,.0017,.34)
                    lag=(base+swing*np.sin(pos*(2*np.pi*hz/self.sr)))*self.sr
                    bank=np.concatenate((self.modbuf,y))
                    j=len(self.modbuf)+np.arange(len(x))-lag
                    k=j.astype(int)
                    y=.72*y+.4*(bank[k]+(bank[k+1]-bank[k])*(j-k))
            self.modbuf=np.concatenate((self.modbuf,y))[-len(self.modbuf):].copy()
            self.sample+=len(x)
            wet=np.column_stack((y,y)).astype(np.float32,copy=False)
        if space!=self.space:
            self.echo.fill(0)
            self.space=space
        if mix and space!='off':
            taps={'analog':[(.215,1)],'spring':[(.031,.54),(.047,-.36),(.073,.34),(.097,.24)],
                  'room':[(.023,.39),(.039,.34),(.061,.32),(.083,.24),(.113,.14)]}.get(space,[(.29,1)])
            idx=np.arange(len(x))+self.ptr
            back=sum(self.echo[(idx-round(t*self.sr))%len(self.echo)]*level for t,level in taps)
            if space=='analog':back=np.tanh(back*1.35)*.8
            self.echo[idx%len(self.echo)]=wet+.37*back
            self.ptr=(self.ptr+len(x))%len(self.echo)
            wet+=mix*back
        elif self.ptr:
            self.echo.fill(0)
            self.ptr=0
        if not np.isfinite(wet).all():raise ValueError('Ogiltigt ljud från effekten.')
        self.peak=max(self.peak,float(np.max(np.abs(x))))
        self.wetpeak=max(self.wetpeak,float(np.max(np.abs(wet))))
        np.clip(wet,-1,1,out=wet)
        return wet,vol
    def callback(self,indata,outdata,n,clock,status):
        outdata.fill(0)
        if self.fault:return
        try:
            if status:self.drops+=1
            x=indata[:,self.ch]
            wet,vol=self.process(x)
            if vol:outdata[:]=wet*vol
            with self.lock:
                if self.blocks is not None and not self.done:
                    cut=min(n,self.skip)
                    self.skip-=cut
                    end=min(n,cut+self.sr*480-self.frames)
                    if end>cut:
                        self.blocks.append(np.column_stack((x[cut:end],wet[cut:end])).astype(np.float32,copy=False))
                        self.frames+=end-cut
                    self.done=self.frames>=self.sr*480
        except Exception as e:
            outdata.fill(0)
            self.fault=str(e) or 'Ljudfel'
    def devices(self):
        result=[]
        for i,d in enumerate(sd.query_devices()):
            if d['max_input_channels'] and d['max_output_channels']>=2:
                host=sd.query_hostapis(d['hostapi'])['name']
                result.append(dict(id=i,label=host+' · '+d['name'],channels=min(2,d['max_input_channels'])))
        return sorted(result,key=lambda r:('asio' not in r['label'].lower(),'focusrite' not in r['label'].lower()))
    def connect(self,a):
        if self.stream:raise ValueError('Koppla från först.')
        dev=int(a['device'])
        item=next((x for x in self.devices() if x['id']==dev),None)
        sr=int(a['rate'])
        size=int(a['buffer'])
        ch=int(a['channel'])
        if not item or sr not in (44100,48000) or size not in (64,128,256,512) or not 0<=ch<item['channels']:
            raise ValueError('Kontrollera ljudkort, kanal och buffert.')
        self.init(sr,ch)
        self.setopts(a)
        self.stream=sd.Stream(device=dev,channels=(item['channels'],2),samplerate=sr,blocksize=size,
                              dtype='float32',latency='low',callback=self.callback)
        try:
            self.stream.start()
            return dict(latency=round(sum(self.stream.latency)*1000,1))
        except Exception:
            self.close()
            raise
    def start(self,a):
        if self.blocks is not None:raise ValueError('Inspelning pågår.')
        self.mode=a['mode']
        if self.mode not in ('dry','wet','both'):raise ValueError('Fel läge')
        with self.lock:
            self.skip=round(self.sr*min(30,max(0,float(a['wait']))))
            self.frames=0
            self.done=False
            self.blocks=[]
        return {}
    def finish(self):
        with self.lock:
            blocks,self.blocks=self.blocks,None
            self.done=False
        if not blocks:raise ValueError('Ingen inspelning efter inräkning.')
        folder=Path.home()/'Music'/'JUMP'/(time.strftime('%Y%m%d-%H%M%S')+'-'+secrets.token_hex(3))
        folder.mkdir(parents=True)
        self.saved={}
        for key in (['dry','wet'] if self.mode=='both' else [self.mode]):
            path=folder/(key+'.wav')
            with wave.open(str(path),'wb') as w:
                w.setparams((1 if key=='dry' else 2,2,self.sr,0,'NONE',''))
                for i in range(0,len(blocks),256):
                    part=np.concatenate(blocks[i:i+256])
                    v=part[:,0] if key=='dry' else part[:,1:]
                    w.writeframesraw(np.rint(np.clip(v,-1,1)*32767).astype('<i2').tobytes())
            self.saved[key]=path
        print('Sparat:',folder,flush=True)
        return dict(keys=list(self.saved),folder=str(folder))
    def close(self):
        try:
            if self.stream:self.stream.close()
        finally:
            self.stream=None
            if self.blocks is not None:
                if self.blocks:self.finish()
                else:self.blocks=None
    def call(self,path,a):
        self.last=time.monotonic()
        if path=='/devices':return dict(retro=True,devices=self.devices(),plugin=self.plugin is not None,pluginName=self.plugin_name,pluginError=self.plugin_error)
        if path=='/open':return self.connect(a)
        if path=='/close':
            self.close()
            self.saved.clear()
            return {}
        if path=='/stop':return self.finish()
        if path in ('/dry','/wet'):return self.saved[path[1:]].read_bytes()
        if not self.stream:raise ValueError('Ljudkortet är frånkopplat.')
        if path=='/status':
            r=dict(peak=self.peak,wet=self.wetpeak,drops=self.drops,done=self.done,
                   fault=self.fault or ('' if self.stream.active else 'Ljudkortet stannade.'))
            self.peak=self.wetpeak=0
            return r
        if path=='/start':return self.start(a)
        if path=='/set':
            self.setopts(a)
            return {}
        raise ValueError('Okänd åtgärd')

class Handler(BaseHTTPRequestHandler):
    timeout=3
    def log_message(self,*args):pass
    def valid(self):return self.headers.get('Host')==f'{HOST}:{PORT}' and self.headers.get('Origin')==ORIGIN
    def reply(self,status,data):
        wav=isinstance(data,bytes)
        buf=data if wav else json.dumps(data).encode()
        self.send_response(status)
        self.send_header('Content-Type','audio/wav' if wav else 'application/json')
        self.send_header('Content-Length',str(len(buf)))
        self.send_header('Cache-Control','no-store')
        self.send_header('Access-Control-Allow-Origin',ORIGIN)
        self.send_header('Access-Control-Allow-Headers','Content-Type, X-Jump-Code')
        self.send_header('Access-Control-Allow-Methods','POST, OPTIONS')
        self.send_header('Access-Control-Allow-Private-Network','true')
        self.end_headers()
        if buf:self.wfile.write(buf)
    def do_OPTIONS(self):
        if not self.valid():return self.send_error(403)
        self.reply(204,b'')
    def do_POST(self):
        if not self.valid():return self.send_error(403)
        if not secrets.compare_digest(self.headers.get('X-Jump-Code','').encode(),CODE.encode()):
            return self.reply(401,{'error':'Fel kod. Använd koden från JUMP-Engine.'})
        try:
            size=int(self.headers.get('Content-Length','0'))
            if not 0<=size<=4096:raise ValueError('Fel storlek')
            data=engine.call(self.path,json.loads(self.rfile.read(size) or b'{}'))
        except Exception as exc:return self.reply(400,{'error':str(exc)})
        self.reply(200,data)

def pick_plugin():
    from tkinter import Tk,filedialog,messagebox
    root=Tk()
    root.withdraw()
    try:
        if not messagebox.askyesno('JUMP Engine','Vill du ladda en betrodd VST3, exempelvis TONE3000? Välj Nej för inbyggda ljud.'):
            return None
        initial=Path(os.environ.get('CommonProgramFiles',''))/'VST3' if os.name=='nt' else Path('/Library/Audio/Plug-Ins/VST3')
        if not initial.is_dir():initial=Path.home()
        folder=messagebox.askyesno('VST3','Är pluginen en mapp eller ett paket med namnet .vst3? Välj Ja för mapp, Nej för fil.',default='yes' if sys.platform=='darwin' else 'no')
        if folder:
            name=filedialog.askdirectory(title='Välj pluginens .vst3-mapp',initialdir=str(initial))
        else:
            name=filedialog.askopenfilename(title='Välj betrodd VST3',initialdir=str(initial),filetypes=[('VST3','*.vst3')])
        if name and Path(name).suffix.lower()!='.vst3':raise ValueError('Select a .vst3 file or bundle.')
        if not name or Path(name).suffix.lower()!='.vst3':return None
        if not messagebox.askokcancel('Ladda VST3','Pluginen kör lokal kod. Ladda endast en betrodd installation.\n'+name+'\nVälj ljud i pluginen och stäng sedan dess fönster.'):return None
        try:from pedalboard import load_plugin
        except ImportError:
            subprocess.run([sys.executable,'-m','pip','install','--only-binary=:all:','pedalboard==0.9.19'],check=True)
            from pedalboard import load_plugin
        selected=Path(name)
        bundle=next((x for x in selected.parents if x.suffix.lower()=='.vst3'),selected)
        p=load_plugin(str(bundle))
        if messagebox.askyesno('VST3','Öppna pluginens fönster? Stäng det efter ljudvalet. Välj Nej för att prova standardljudet.'):
            try:p.show_editor()
            except Exception as exc:
                if not messagebox.askyesno('VST3','Kunde inte öppna redigeraren. '+str(exc)[:140]+' Fortsätta med standardljudet?'):raise
        print('VST3 loaded:',bundle.name,flush=True)
        return p
    finally:root.destroy()

if __name__=='__main__':
    try:
        if '--engine' not in sys.argv:
            py=setup()
            sys.exit(subprocess.call([str(py),str(Path(__file__).resolve()),'--engine']))
        os.environ['SD_ENABLE_ASIO']='1'
        import numpy as np
        import sounddevice as sd
        with HTTPServer((HOST,PORT),Handler) as server:
            server.timeout=.5
            problem=''
            try:plugin=pick_plugin()
            except Exception as exc:
                print('VST3 kunde inte starta. Fortsätter med inbyggda ljud.',exc)
                problem='Load failed: '+type(exc).__name__+'. See the JUMP-Engine terminal.'
                plugin=None
            engine=Engine(plugin)
            engine.plugin_error=problem
            print('J.U.M.P Engine 5.1.4 | Anslutningskod:',CODE,'\nAvsluta med Ctrl+C.',flush=True)
            try:
                while True:
                    server.handle_request()
                    if engine.stream and time.monotonic()-engine.last>40:engine.close()
            finally:engine.close()
    except KeyboardInterrupt:pass
    except Exception as e:
        print('Kunde inte starta:',e)
        input('Tryck Enter för att avsluta.')
