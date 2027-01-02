"""Bandstudio optional offline VST3/AU host. No remote paths or executable commands.
Local user chooses trusted plugins. Rendering runs in a bounded child process.
"""
from pathlib import Path
import sys, os, json, secrets, tempfile, subprocess, threading, time, wave, io, math
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
PORT=47617
HOST='127.0.0.1'
ORIGIN='https://urbangustafsson.github.io'
CODE=secrets.token_hex(16)
MAX_REQUEST=8*1024*1024
MAX_WAV=120*1024*1024
MAX_SECONDS=300
SR=44100
CONFIG={'instrument':None,'effects':[]}
LOCK=threading.Lock()
WORKLOCK=threading.Lock()
def check_plugin(s):
    p=Path(s).expanduser().resolve(strict=True)
    if p.suffix.lower() not in ('.vst3','.component'):raise ValueError('Välj en installerad .vst3 eller .component.')
    if p.suffix.lower()=='.component' and sys.platform!='darwin':raise ValueError('Audio Units stöds endast på Mac.')
    return str(p)
def validate_events(obj):
    if not isinstance(obj,dict):raise ValueError('Fel format.')
    duration=obj.get('duration')
    if not isinstance(duration,(int,float)) or not math.isfinite(duration) or not .01<=duration<=MAX_SECONDS:raise ValueError('Rendera högst 5 minuter åt gången.')
    events=obj.get('events')
    if not isinstance(events,list) or len(events)>36000:raise ValueError('För många MIDI-händelser.')
    result=[]
    for event in events:
        if not isinstance(event,list) or len(event)!=2:raise ValueError('Ogiltig MIDI-händelse.')
        data,t=event
        if not isinstance(data,list) or not 2<=len(data)<=3 or any(type(v) is not int for v in data):raise ValueError('Ogiltig MIDI-data.')
        if not 128<=data[0]<240 or any(not 0<=v<=127 for v in data[1:]):raise ValueError('Endast MIDI-kanalmeddelanden stöds.')
        if len(data)!=(2 if (data[0]&240) in (192,208) else 3):raise ValueError('Fel MIDI-meddelandelängd.')
        if not isinstance(t,(int,float)) or not math.isfinite(t) or not 0<=t<=duration:raise ValueError('Fel tid.')
        result.append((bytes(data),float(t)))
    return result,float(duration)
def wav_info(raw):
    if len(raw)>MAX_WAV:raise ValueError('Ljudfil för stor.')
    with wave.open(io.BytesIO(raw),'rb') as f:
        rate=f.getframerate();n=f.getnframes();ch=f.getnchannels()
        if rate not in (22050,24000,32000,44100,48000,88200,96000) or ch not in (1,2) or f.getsampwidth()!=2 or n>rate*MAX_SECONDS:raise ValueError('Välj PCM WAV 16 bit, mono/stereo, högst 5 minuter.')
        data=f.readframes(n)
        if len(data)!=n*ch*2:raise ValueError('Ofullständig WAV.')
    return data,n,ch,rate
def worker(spec_path):
    import numpy as np
    from pedalboard import load_plugin, Pedalboard
    spec=json.loads(Path(spec_path).read_text(encoding='utf-8'))
    conf=spec['config'];effects=[]
    for path in conf['effects']:
        p=load_plugin(check_plugin(path))
        if not p.is_effect:raise ValueError('Vald plugin är inte en effekt: '+Path(path).name)
        effects.append(p)
    if spec['mode']=='render':
        if not conf['instrument']:raise ValueError('Välj ett instrument i den lokala pluginvärden.')
        p=load_plugin(check_plugin(conf['instrument']))
        if not p.is_instrument:raise ValueError('Vald plugin är inte ett instrument.')
        if spec.get('editor'):p.show_editor()
        events,duration=validate_events(spec['payload'])
        rate=SR;audio=p.process(events,duration=duration,sample_rate=rate,num_channels=2,buffer_size=1024,reset=True)
    else:
        raw=Path(spec['input']).read_bytes()
        data,n,ch,rate=wav_info(raw)
        audio=np.frombuffer(data,dtype='<i2').astype(np.float32).reshape(n,ch).T/32768
    if effects:
        if spec.get('editor'):
            for effect in effects:effect.show_editor()
        audio=Pedalboard(effects).process(audio,rate,reset=True)
    if audio.ndim==1:audio=audio[None,:]
    if audio.ndim!=2 or audio.shape[0] not in (1,2) or audio.shape[1]>rate*MAX_SECONDS or audio.shape[1]<1 or not np.isfinite(audio).all():raise ValueError('Pluginen gav ett ogiltigt ljudresultat.')
    peak=float(np.max(np.abs(audio)))
    if peak>1:audio=audio*.99/peak
    with wave.open(spec['output'],'wb') as f:
        f.setnchannels(audio.shape[0]);f.setsampwidth(2);f.setframerate(rate)
        f.writeframes(np.rint(np.clip(audio,-1,1)*32767).astype('<i2').T.tobytes())
def render(mode,raw):
    if not WORKLOCK.acquire(False):raise ValueError('Pluginvärden renderar redan.')
    try:
        if mode=='render':validate_events(json.loads(raw))
        else:wav_info(raw)
        with LOCK:
            cfg={'instrument':CONFIG['instrument'],'effects':list(CONFIG['effects'])}
            editor=bool(CONFIG.get('editor',False))
        if mode=='fx' and not cfg['effects']:raise ValueError('Välj minst en effekt i pluginvärden.')
        with tempfile.TemporaryDirectory(prefix='bandstudio70-') as tmp:
            tmp=Path(tmp);out=tmp/'result.wav';inp=tmp/'input.wav';sp=tmp/'spec.json'
            spec={'mode':mode,'config':cfg,'output':str(out),'editor':editor}
            if mode=='render':spec['payload']=json.loads(raw)
            else:inp.write_bytes(raw);spec['input']=str(inp)
            sp.write_text(json.dumps(spec),encoding='utf-8')
            try:r=subprocess.run([sys.executable,str(Path(__file__).resolve()),'--worker',str(sp)],capture_output=True,timeout=125,check=False,text=True)
            except subprocess.TimeoutExpired:raise ValueError('Pluginen tog för lång tid. Renderingen avbröts.')
            if r.returncode or not out.is_file():
                detail=(r.stderr or r.stdout or 'Pluginprocessen avslutades.').strip().splitlines()[-1][:280]
                raise ValueError('Pluginrendering misslyckades: '+detail)
            if out.stat().st_size>MAX_WAV:raise ValueError('Pluginresultatet är för stort.')
            return out.read_bytes()
    finally:WORKLOCK.release()
class Handler(BaseHTTPRequestHandler):
    timeout=8
    def log_message(self,*_):pass
    def allowed(self):return self.headers.get('Host')==f'{HOST}:{PORT}' and self.headers.get('Origin')==ORIGIN
    def reply(self,status,data):
        wav=isinstance(data,bytes);raw=data if wav else json.dumps(data,ensure_ascii=False).encode()
        self.send_response(status);self.send_header('Content-Type','audio/wav' if wav else 'application/json')
        self.send_header('Access-Control-Allow-Origin',ORIGIN);self.send_header('Access-Control-Allow-Headers','Content-Type, X-Bandstudio-Code')
        self.send_header('Access-Control-Allow-Methods','POST, OPTIONS');self.send_header('Access-Control-Allow-Private-Network','true')
        self.send_header('Content-Length',str(len(raw)));self.send_header('Cache-Control','no-store');self.end_headers()
        if raw:self.wfile.write(raw)
    def do_OPTIONS(self):
        if not self.allowed():return self.send_error(403)
        self.reply(204,b'')
    def do_POST(self):
        if not self.allowed():return self.send_error(403)
        if not secrets.compare_digest(self.headers.get('X-Bandstudio-Code','').encode(),CODE.encode()):return self.reply(401,{'error':'Fel anslutningskod.'})
        try:
            n=int(self.headers.get('Content-Length','0'));limit=MAX_WAV if self.path=='/fx' else MAX_REQUEST
            if not 0<=n<=limit:raise ValueError('För stor begäran.')
            raw=self.rfile.read(n)
            if self.path=='/status':
                if raw not in (b'{}',b''):raise ValueError('Inga argument tillåtna.')
                with LOCK:result={'instrument':Path(CONFIG['instrument']).name if CONFIG['instrument'] else None,'effects':[Path(p).name for p in CONFIG['effects']],'maxSeconds':MAX_SECONDS}
            elif self.path=='/render':result=render('render',raw)
            elif self.path=='/fx':result=render('fx',raw)
            else:raise ValueError('Okänd åtgärd.')
            self.reply(200,result)
        except (BrokenPipeError,ConnectionResetError):pass
        except Exception as e:
            try:self.reply(400,{'error':str(e)[:350]})
            except (BrokenPipeError,ConnectionResetError):pass
def gui():
    import tkinter as tk
    from tkinter import ttk,messagebox,filedialog
    try:import pedalboard
    except ImportError:
        print('Installera requirements.txt i en separat Python 3.11/3.12-miljö.');return
    root=tk.Tk();root.title('Bandstudio Plugin Host 7.0');root.minsize(530,390)
    f=ttk.Frame(root,padding=18);f.pack(fill='both',expand=True)
    ttk.Label(f,text='Bandstudio · Plugin Host',font=('TkDefaultFont',15,'bold')).pack(anchor='w')
    ttk.Label(f,text='Valfri lokal VST3/AU-rendering. Välj endast betrodda installerade plugins.',wraplength=490).pack(anchor='w',pady=8)
    ttk.Label(f,text='Anslutningskod – kopiera till Studio:').pack(anchor='w')
    token=tk.StringVar(value=CODE);ttk.Entry(f,textvariable=token,state='readonly',width=36).pack(fill='x')
    labels=tk.StringVar(value='Instrument: –\nEffekter: –')
    def refresh():
        with LOCK:labels.set('Instrument: '+(Path(CONFIG['instrument']).name if CONFIG['instrument'] else '–')+'\nEffekter: '+(' → '.join(Path(x).name for x in CONFIG['effects']) or '–'))
    ttk.Label(f,textvariable=labels,wraplength=490).pack(anchor='w',pady=10)
    def choose(key):
        if WORKLOCK.locked():return messagebox.showwarning('Bandstudio','Vänta tills renderingen är klar.')
        if not messagebox.askyesno('Betrodd plugin','En native plugin kör lokal kod. Använd endast en plugin du själv litar på. Fortsätt?'):return
        isdir=messagebox.askyesno('Pluginformat','Är pluginen en .vst3/.component-mapp eller bundle?\nJa = välj katalog. Nej = välj fil.')
        path=filedialog.askdirectory(title='Välj pluginbundle') if isdir else filedialog.askopenfilename(title='Välj plugin',filetypes=[('VST3/AU','*.vst3 *.component'),('Alla filer','*')])
        if not path:return
        try:
            plugin=check_plugin(path)
            with LOCK:
                if key=='instrument':CONFIG['instrument']=plugin
                elif len(CONFIG['effects'])<8:CONFIG['effects'].append(plugin)
                else:raise ValueError('Högst åtta effekter.')
            refresh()
        except Exception as e:messagebox.showerror('Plugin',str(e))
    def clear(key):
        with LOCK:CONFIG[key]=[] if key=='effects' else None
        refresh()
    for txt,key in [('Välj instrument','instrument'),('Lägg till effekt','effects')]:
        row=ttk.Frame(f);row.pack(fill='x',pady=3);ttk.Button(row,text=txt,command=lambda k=key:choose(k)).pack(side='left');ttk.Button(row,text='Rensa',command=lambda k=key:clear(k)).pack(side='left',padx=8)
    editor=tk.BooleanVar(value=False)
    def ed():
        with LOCK:CONFIG['editor']=editor.get()
    ttk.Checkbutton(f,text='Öppna pluginens editor vid varje rendering (lokalt)',variable=editor,command=ed).pack(anchor='w',pady=8)
    ttk.Label(f,text='Håll detta fönster öppet. Renderad WAV skickas enbart till den godkända Bandstudio-adressen. Ingen fjärrsökväg eller fjärrinstallation.',wraplength=490).pack(anchor='w')
    try:server=ThreadingHTTPServer((HOST,PORT),Handler)
    except OSError as e:messagebox.showerror('Pluginvärd',str(e));root.destroy();return
    server.daemon_threads=True
    thread=threading.Thread(target=server.serve_forever,daemon=True);thread.start()
    def close():
        if WORKLOCK.locked() and not messagebox.askyesno('Rendering pågår','Stäng ändå?'):return
        server.shutdown();server.server_close();root.destroy()
    root.protocol('WM_DELETE_WINDOW',close);root.mainloop()
if __name__=='__main__':
    if len(sys.argv)==3 and sys.argv[1]=='--worker':
        worker(sys.argv[2])
    else:gui()
