/* Bandstudio 7.0 optional Studio module. Keeps MIDI data outside jump_books. */
(function(root){
'use strict';
const M=root.BS70,Q=root.BS70Edit;
const E=(tag,txt,parent,cls)=>{let e=document.createElement(tag);if(txt!=null)e.textContent=txt;if(cls)e.className=cls;if(parent)parent.append(e);return e};
const B=(p,txt,fn,cls)=>{let b=E('button',txt,p,cls);b.type='button';b.onclick=fn;return b};
const L=(p,name)=>E('label',name,p,'bs70field');
const input=(p,name,type,value,min,max,step)=>{let l=L(p,name),e=E('input',null,l);e.type=type;if(value!=null)e.value=value;if(min!=null)e.min=min;if(max!=null)e.max=max;if(step!=null)e.step=step;return e};
const select=(p,name,options,val)=>{let l=L(p,name),e=E('select',null,l);for(const [v,t] of options)e.append(new Option(t,v));e.value=val;return e};
const dl=(blob,name)=>{const a=E('a');a.href=URL.createObjectURL(blob);a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),60000)};
const inames={piano:'Piano',bass:'Bas',guitar:'Gitarr',synth:'Synth',organ:'Orgel',strings:'Stråkar',drums:'Trummor',external:'Extern MIDI'};
const noteName=n=>['C','C♯','D','D♯','E','F','F♯','G','G♯','A','A♯','B'][n%12]+(Math.floor(n/12)-1);
const copy=x=>structuredClone(x);
function create(h){
 let active=null,openDialog=null,renderSeq=0,worker=null,workerReject=null,workerTimer=null,preview=null,playCapture=null,access=null,inport=null,outport=null,connectionCode='',hostStatus=null;
 const caches=new Map(),outputs=new Set(),previewNodes=new Map(),tapNodes=new Set();
 function key(song){return 'bandstudio70.midi.'+h.uid()+'.'+song.uid41}
 function localGet(song){try{const x=JSON.parse(localStorage.getItem(key(song))||'null');if(x?.project)return {...x,project:M.normalize(x.project)}}catch{}return null}
 function localPut(state){try{localStorage.setItem(state.key,JSON.stringify({project:state.project,rev:state.rev,pending:state.dirty}));state.localOk=true;return true}catch{state.localOk=false;return false}}
 function accountSong(song){return h.uid()&&song?.uid41}
 function rpcTimeout(p,ms=5500){return Promise.race([p,new Promise((_,no)=>setTimeout(()=>no(Error('Molnet svarade inte i tid.')),ms))])}
 async function get(song,force=false){
  if(!accountSong(song))return null;
  let k=key(song);if(!force&&caches.has(k))return caches.get(k);
  let d=localGet(song),s={key:k,songId:song.uid41,owner:h.uid(),project:d?.project||M.blank(...h.tempo()),rev:d?.rev||0,dirty:!!d?.pending,cloud:false,conflict:false,localOk:!!d};caches.set(k,s);
  try{
   const r=await rpcTimeout(h.db().from('jump_midi70').select('revision,project').eq('owner',s.owner).eq('song_id',s.songId).maybeSingle());
   if(r.error)throw Error(r.error.message);s.cloud=true;let remote=Number(r.data?.revision||0);
   if(s.dirty&&s.rev!==remote){s.conflict=true;s.remote=r.data?.project||M.blank(...h.tempo());s.remoteRev=remote}
   else if(!s.dirty&&r.data){s.project=M.normalize(r.data.project);s.rev=remote;localPut(s)}
   else if(!s.dirty&&!r.data){s.rev=0;s.project=M.blank(...h.tempo());localPut(s)}
  }catch(e){s.error=e.message}
  return s
 }
 function validState(s){return s&&h.uid()===s.owner&&h.song()?.uid41===s.songId}
 function update(s){s.project=M.normalize(s.project);s.dirty=true;localPut(s)}
 async function save(s){
  if(!validState(s))throw Error('Låten eller kontot har ändrats.');
  await h.ensureCloudSong?.();if(!validState(s))throw Error('Låten har ändrats.');
  if(!s.dirty)return s.cloud?'Sparat i biblioteket':'Lokalt projekt';
  if(s.conflict)throw Error('MIDI-projektet ändrades på en annan enhet. Exportera din kopia eller läs molnversionen.');
  // Never overwrite unknown revisions after an unavailable SELECT.
  if(!s.cloud){const r=await rpcTimeout(h.db().from('jump_midi70').select('revision,project').eq('owner',s.owner).eq('song_id',s.songId).maybeSingle());if(r.error)throw Error(r.error.message);s.cloud=true;let v=Number(r.data?.revision||0);if(v!==s.rev){s.conflict=true;s.remote=r.data?.project||M.blank(...h.tempo());s.remoteRev=v;throw Error('Molnversionen har ändrats. Exportera din kopia eller läs molnversionen.')}}
  let row={owner:s.owner,song_id:s.songId,revision:s.rev+1,project:s.project};
  let q=h.db().from('jump_midi70');let r=await rpcTimeout((s.rev?q.update(row).eq('owner',s.owner).eq('song_id',s.songId).eq('revision',s.rev):q.insert(row)).select('revision'),12000);
  if(r.error){if(r.error.code==='23505')s.conflict=true;throw Error(r.error.message)}
  if(!r.data?.length){s.conflict=true;throw Error('Versionskonflikt. Läs om molnversionen.')}
  s.rev++;s.dirty=false;s.conflict=false;localPut(s);return 'MIDI-projekt sparat i biblioteket'
 }
 function cancelRender(){renderSeq++;if(worker){worker.terminate();worker=null}clearTimeout(workerTimer);if(workerReject){workerReject(Error('Rendering avbruten.'));workerReject=null}}
 function render(p){
  cancelRender();const token=renderSeq;
  if(!p.tracks.length)return Promise.resolve([]);
  if(!root.Worker)return Promise.resolve(M.renderProject(p));
  return new Promise((ok,no)=>{workerReject=no;try{worker=new Worker('midi-worker70.js');workerTimer=setTimeout(()=>{if(worker){worker.terminate();worker=null}workerReject=null;no(Error('MIDI-rendering tog för lång tid. Minska projektets storlek.'))},60000);
   worker.onmessage=e=>{if(e.data.token!==token)return;clearTimeout(workerTimer);worker.terminate();worker=null;workerReject=null;e.data.error?no(Error(e.data.error)):ok(e.data.tracks)};
   worker.onerror=()=>{clearTimeout(workerTimer);worker?.terminate();worker=null;workerReject=null;no(Error('MIDI-renderarens worker kunde inte starta. Kontrollera filerna.'))};
   worker.postMessage({token,project:p})
  }catch(e){worker=null;workerReject=null;no(e)}})
 }
 async function load(song,serial){
  if(!accountSong(song)){active=null;return}
  cancelRender();const state=await get(song);if(!state||!h.current(song,serial))return;active=state;
  try{
   let result=await render(state.project);
   if(!h.current(song,serial))return;
   for(const x of result){let t=state.project.tracks.find(t=>t.id===x.id);if(t)h.addMidi(t,x.data,x.sr,state.project)}
  }catch(e){if(h.current(song,serial))h.notice('MIDI kunde inte renderas: '+e.message)}
 }
 async function apply(state){
  if(!validState(state)||h.locked())throw Error('Avsluta annat arbete först.');
  const song=h.song();h.stop();
  let result=await render(state.project);if(!validState(state)||h.song()!==song||h.locked())throw Error('Låten eller arbetsläget har ändrats.');
  h.removeMidi();for(let x of result){const t=state.project.tracks.find(t=>x.id===t.id);if(t)h.addMidi(t,x.data,x.sr,state.project)}active=state;h.finishMidi();
 }
 const panic=(port=outport)=>{if(!port)return;try{port.clear?.();for(let i=0;i<16;i++){port.send([0xb0|i,64,0]);port.send([0xb0|i,123,0]);port.send([0xb0|i,120,0])}}catch{}};
 function schedule(t,when,from,to,ctx){
  if(!outport||!t.midi7||t.midi7.kind!=='external'||!t.project70)return {stop(){}};
  const source=t.midi7,p=t.project70,port=outport;
  if(!h.audible(t))return {stop(){}};
  const events=M.channelEvents(source);const max=Number.isFinite(to)?to:M.secondsAt(p,M.trackEnd(source));
  const whenMs=performance.now()+Math.max(0,when-ctx.currentTime)*1000;let sent=false;
  try{for(const n of source.notes){let a=M.secondsAt(p,n.tick),b=M.secondsAt(p,n.tick+n.dur);if(a<from&&b>from){port.send([144|n.ch,n.pitch,n.vel],whenMs);sent=true}}
   for(const event of events){let sec=M.secondsAt(p,event.tick);if(sec<from||sec>=max)continue;port.send(event.data,whenMs+(sec-from)*1000);sent=true}
   if(sent){const whenEnd=whenMs+Math.max(0,max-from)*1000;for(let ch of new Set(source.notes.map(n=>n.ch)))port.send([176|ch,123,0],whenEnd);outputs.add(port)}
  }catch(e){h.notice('MIDI-utgången är frånkopplad: '+e.message)}
  return {stop(){if(sent){panic(port);outputs.delete(port)}}}
 }
 function stopAll(){for(const x of outputs)panic(x);outputs.clear()}
 function previewNote(n,on=true,velocity=90){
  if(!on){let o=previewNodes.get(n);if(o){try{o.g.gain.setTargetAtTime(0,h.ctx.currentTime,.015);o.o.stop(h.ctx.currentTime+.08)}catch{}previewNodes.delete(n)}return}
  previewNote(n,false);try{const ac=h.ctx;ac.resume().catch(()=>{});let o=ac.createOscillator(),g=ac.createGain();o.type='triangle';o.frequency.value=440*2**((n-69)/12);g.gain.value=.035*velocity/127;o.connect(g).connect(h.bus);o.start();previewNodes.set(n,{o,g})}catch{}
 }
 function tapNote(t,n,v=90,bpm=120){
  if(!t)return;
  // Same built-in instrument as the Studio renderer, not a generic oscillator.
  try{const ac=h.ctx;ac.resume().catch(()=>{});const p=M.blank(bpm),dur=Math.max(1,Math.round(bpm*M.PPQ*.18/60));
   const tr={...t,kind:t.kind==='external'?'piano':t.kind,notes:[{id:M.id(),tick:0,dur,pitch:n,vel:v,ch:t.kind==='external'?0:t.channel}],events:[],length:dur};
   const data=M.renderTrack(p,tr);const buf=ac.createBuffer(1,data.length,M.SR);buf.copyToChannel(data,0);const src=ac.createBufferSource(),g=ac.createGain();src.buffer=buf;g.gain.value=.65;src.connect(g).connect(h.bus);src.onended=()=>{tapNodes.delete(src);src.disconnect();g.disconnect()};if(tapNodes.size>=4){const old=tapNodes.values().next().value;tapNodes.delete(old);try{old.stop()}catch{}}tapNodes.add(src);src.start();
  }catch{}
 }
 function stopPreview(){for(const src of tapNodes){try{src.stop()}catch{}}tapNodes.clear();for(const n of [...previewNodes.keys()])previewNote(n,false);if(preview){try{preview.stop()}catch{}preview=null}}
 async function tryMidi(inputSel,outputSel,note,handler){
  if(!navigator.requestMIDIAccess)throw Error('Web MIDI stöds inte i denna webbläsare. Piano Roll fungerar ändå. Prova Chrome/Edge på datorn eller använd en extern MIDI-fil.');
  access=await navigator.requestMIDIAccess({sysex:false});
  const refresh=()=>{
   let oldIn=inputSel.value,oldOut=outputSel.value;
   inputSel.replaceChildren(new Option('Ingen MIDI-ingång',''),...[...access.inputs.values()].map(p=>new Option(p.name||p.id,p.id)));
   outputSel.replaceChildren(new Option('Ingen MIDI-utgång',''),...[...access.outputs.values()].map(p=>new Option(p.name||p.id,p.id)));
   inputSel.value=access.inputs.has(oldIn)?oldIn:access.inputs.has(inport?.id)?inport.id:'';
   outputSel.value=access.outputs.has(oldOut)?oldOut:access.outputs.has(outport?.id)?outport.id:'';
   if(!inputSel.value&&inport){inport.onmidimessage=null;inport=null;note('MIDI-ingången kopplades från.');stopPreview()}
   if(!outputSel.value&&outport){panic(outport);outport=null;note('MIDI-utgången kopplades från.')}
  };
  refresh();access.onstatechange=refresh;
  inputSel.onchange=()=>{if(inport)inport.onmidimessage=null;inport=access.inputs.get(inputSel.value)||null;if(inport)inport.onmidimessage=handler;stopPreview()};
  outputSel.onchange=()=>{if(outport)panic(outport);outport=access.outputs.get(outputSel.value)||null;note(outport?'MIDI-utgång: '+outport.name:'MIDI-utgång frånkopplad.')};
  if(inport)inport.onmidimessage=handler;
  note('Välj MIDI-ingång/utgång. Behörighet beviljad.')
 }
 function closeClean(d){d.addEventListener('close',()=>d.remove(),{once:true})}
 function chooseNew(){
  if(!h.song()||h.locked())return;
  const d=E('dialog',null,document.body,'bs70dialog bs70chooser');d.setAttribute('aria-label','Nytt spår');
  E('h2','Nytt spår',d);let grid=E('div',null,d,'bs70choices');
  for(const [kind,title,desc] of [['audio','Ljudspår','Gitarr, sång eller annan inspelning'],['piano','MIDI-instrument','Piano, synth, orgel eller bas'],['drums','Trumspår','Skapa ett eget trummönster'],['external','Extern MIDI','Ansluten keyboard eller ljudmodul']]){
   const btn=B(grid,'',()=>{d.close();kind==='audio'?h.newAudio():open(kind)});E('strong',title,btn);E('span',desc,btn)
  }
  B(d,'Avbryt',()=>d.close());closeClean(d);d.showModal()
 }
 async function open(kind=null,trackId=null,initialFile=null,action=null){
  if(openDialog?.open)return;
  if(h.locked()||!h.song())return;
  const song=h.song();h.ensureID(song);h.stop();
  let state=await get(song);if(!validState(state)||openDialog?.open)return;active=state;
  if(kind){if(state.project.tracks.length>=M.MAX_TRACKS)return h.notice('Max '+M.MAX_TRACKS+' MIDI-spår.');let tr=M.newTrack(kind,kind==='drums'?'Trummor '+(state.project.tracks.length+1):kind==='external'?'Extern MIDI '+(state.project.tracks.length+1):'MIDI '+(state.project.tracks.length+1));state.project.tracks.push(tr);trackId=tr.id;update(state)}
  const d=openDialog=E('dialog',null,document.body,'bs70dialog bs70editor');d.setAttribute('aria-labelledby','bs70Title');
  const top=E('header',null,d,'bs70top');const heading=E('div',null,top);const title=E('h2','MIDI Studio',heading);title.id='bs70Title';const sub=E('small',h.title(),heading);const close=B(top,'×',()=>finishClose());close.dataset.close703='true';close.classList.add('cornerExisting703');close.setAttribute('aria-label','Stäng MIDI Studio');
  const status=E('p','',d,'bs70status');status.setAttribute('role','status');
  const note=msg=>{status.textContent=msg};const baseStatus=()=>state.conflict?'Versionskonflikt – exportera utkastet eller läs molnversionen.':state.dirty?(state.localOk?'Utkast sparat på enheten. Spara till biblioteket.':'Utkast endast i minnet. Exportera eller spara innan du stänger.'):(state.cloud?'Sparat i gemensam databas':'MIDI-tabell ej tillgänglig. Du kan arbeta lokalt och exportera MIDI.');
  const nav=E('nav',null,d,'bs70tools');let pick=select(nav,'Spår',[],''),type=select(nav,'Lägg till',Object.entries(inames).map(([v,n])=>[v,n]),'piano');
  let chosen=trackId||state.project.tracks[0]?.id||null,selectedNote=null,bar=0,pitchHi=72,step=M.PPQ/4,steps=16,velocity=96,relative=0,recording=false,down=new Map(),undo=[],redo=[],busy=false,dirtyApply=!!kind;
  let marked=new Set(),clip=null,cursor=0,drawMode=true,hear=true,loop=false,loopFrom=0,loopEnd=steps*step,loopCustom=false,zoom=1,keysMode=false,previewEpoch=0;
  let drag=null;
  const startTick=()=>bar*steps*step, endTick=()=>startTick()+steps*step;
  const setMarked=ids=>{marked=new Set(ids);selectedNote=marked.values().next().value||null};
  const notesMarked=()=>track()?Q.selected(track(),marked):[];
  const pageNotes=()=>track()?.notes.filter(n=>n.tick>=startTick()&&n.tick<endTick())||[];
  const editedNotes=()=>notesMarked().length?notesMarked():pageNotes();
  const range=()=>loopCustom?{start:loopFrom,end:loopEnd}:{start:startTick(),end:endTick()};
  const audibleNote=(n,v=velocity)=>{if(hear&&track())tapNote(track(),n,v,state.project.tempo.filter(x=>x.tick<=cursor).at(-1)?.bpm||120)};
  function pageChanged(){cursor=startTick();loopCustom=false;stopEditorPreview();drawGrid()}
  function movePageTo(tick){bar=Math.max(0,Math.floor(tick/(steps*step)));cursor=tick;loopCustom=false}
  function stopEditorPreview(){previewEpoch++;stopPreview();if(typeof audition!=='undefined')audition.textContent='▶ Provlyssna'}

  const track=()=>state.project.tracks.find(t=>t.id===chosen);
  const stack=()=>{undo.push(copy(state.project));if(undo.length>24)undo.shift();redo=[]};
  function mutate(fn,redraw=true){if(busy||recording)return false;const before={project:copy(state.project),chosen,marked:[...marked],bar,cursor};try{stopEditorPreview();fn();state.project=M.normalize(state.project)}catch(e){state.project=before.project;chosen=before.chosen;setMarked(before.marked);bar=before.bar;cursor=before.cursor;draw(false);note(e.message);return false}undo.push(before.project);if(undo.length>24)undo.shift();redo=[];state.dirty=true;localPut(state);dirtyApply=true;note(baseStatus());if(redraw)draw();return true}
  const createTrack=()=>mutate(()=>{if(state.project.tracks.length>=M.MAX_TRACKS)throw Error('För många spår.');let t=M.newTrack(type.value,inames[type.value]+' '+(state.project.tracks.length+1));state.project.tracks.push(t);chosen=t.id;setMarked([]);movePageTo(0)});
  B(nav,'+ Spår',()=>{try{createTrack()}catch(e){note(e.message)}});
  let file=E('input',null,nav);file.type='file';file.accept='.mid,.midi,audio/midi,audio/x-midi';file.hidden=true;
  const importBtn=B(nav,'Importera MIDI…',()=>file.click(),'bs70primary');importBtn.title='Importera .mid eller .midi';
  async function importFile(f){if(!f||busy||recording)return;const songAtImport=state.songId;try{if(f.size>M.MAX_BYTES)throw Error('MIDI-filen är för stor.');const p=M.parseSMF(await f.arrayBuffer());if(!validState(state)||state.songId!==songAtImport||!d.open||busy||recording)return;
    const desc=p.tracks.length+' spår · '+p.tracks.reduce((c,t)=>c+t.notes.length,0)+' noter · '+Math.round(p.tempo[0].bpm)+' BPM';
    if(state.project.tracks.length+p.tracks.length>M.MAX_TRACKS)throw Error('För många spår.');
    if(!confirm('Importera '+f.name+'?\n'+desc+(state.project.tracks.length?'\nNya spår läggs till. Befintligt tempo och taktart behålls.':'\nFilens tempo och taktart används.')))return;
    if(mutate(()=>{if(!state.project.tracks.length){state.project=p;chosen=p.tracks[0].id}else{let ns=p.tracks.map(t=>({...t,id:M.id()}));state.project.tracks.push(...ns);chosen=ns[0].id}setMarked([]);movePageTo(0);const n=track()?.notes[0];if(n&&track().kind!=='drums')pitchHi=Math.max(23,Math.min(127,n.pitch+8))}))note('Importerad: '+desc+'. '+baseStatus());
  }catch(e){note('MIDI-import: '+e.message)}}
  file.onchange=()=>{const f=file.files[0];file.value='';importFile(f)};
  const fileHint=E('small','Dra hit en .mid/.midi-fil',nav,'bs70dropHint');
  const hasFiles=e=>[...(e.dataTransfer?.types||[])].includes('Files');
  d.addEventListener('dragover',e=>{if(hasFiles(e)){e.preventDefault();e.dataTransfer.dropEffect='copy';d.classList.add('bs70drop')}});
  d.addEventListener('dragleave',e=>{if(!d.contains(e.relatedTarget))d.classList.remove('bs70drop')});
  d.addEventListener('drop',e=>{if(!hasFiles(e))return;e.preventDefault();d.classList.remove('bs70drop');const f=e.dataTransfer.files[0];if(f&&/\.midi?$/i.test(f.name))importFile(f);else note('Välj en .mid- eller .midi-fil.');});
  const ex=E('details',null,nav,'bs70export');E('summary','Exportera MIDI',ex);const exRow=E('div',null,ex,'bs70tools');let fmt=select(exRow,'MIDI-format',[[1,'Typ 1'],[0,'Typ 0']],1);B(exRow,'Exportera alla MIDI',()=>{try{dl(new Blob([M.encodeSMF(state.project,null,+fmt.value)],{type:'audio/midi'}),h.title()+'.mid')}catch(e){note(e.message)}});
  B(exRow,'Exportera spår',()=>{try{if(!track())return;dl(new Blob([M.encodeSMF(state.project,chosen,+fmt.value)],{type:'audio/midi'}),track().name+'.mid')}catch(e){note(e.message)}});
  const commandsBox=E('details',null,d,'bs70sub');E('summary','Tempo, taktart och historik',commandsBox);const commands=E('nav',null,commandsBox,'bs70tools');
  const un=B(commands,'Ångra',()=>{if(busy||recording||!undo.length)return;redo.push(copy(state.project));stopEditorPreview();state.project=undo.pop();setMarked([]);update(state);dirtyApply=true;draw()});
  const re=B(commands,'Gör om',()=>{if(busy||recording||!redo.length)return;undo.push(copy(state.project));stopEditorPreview();state.project=redo.pop();setMarked([]);update(state);dirtyApply=true;draw()});
  const tempo=input(commands,'BPM','number',state.project.tempo[0].bpm,20,400,1);const meter=select(commands,'Taktart',[[44,'4/4'],[34,'3/4'],[24,'2/4'],[68,'6/8'],[78,'7/8'],[98,'9/8'],[128,'12/8']],state.project.meter[0].beats*10+state.project.meter[0].den);
  B(commands,'Sätt tempo/taktart från markör',()=>{const t=bar*steps*step,bpm=+tempo.value,beats=Math.floor(+meter.value/10),den=+meter.value%10;mutate(()=>{state.project.tempo=state.project.tempo.filter(x=>x.tick!==t);state.project.tempo.push({tick:t,bpm});if(beats){state.project.meter=state.project.meter.filter(x=>x.tick!==t);state.project.meter.push({tick:t,beats,den})}})});
  const tempoInfo=E('small','',commands);
  const body=E('section',null,d,'bs70body');
  const detail=E('details',null,body,'bs70details');E('summary','Spårinställningar',detail);detail.open=!matchMedia('(max-width:760px),(pointer:coarse)').matches;const editor=E('div',null,body,'bs70work');
  const name=input(detail,'Spårnamn','text','');name.maxLength=100;name.onchange=()=>mutate(()=>{track().name=name.value.trim()||'MIDI'});
  const inst=select(detail,'Instrument',Object.entries(inames),'piano');inst.onchange=()=>mutate(()=>{const t=track(),old=t.kind;t.kind=inst.value;if(inst.value==='drums'||old==='drums'){const ch=inst.value==='drums'?9:0;t.channel=ch;t.notes.forEach(n=>n.ch=ch);t.events.forEach(e=>e.data[0]=(e.data[0]&240)|ch)}});
  const chan=input(detail,'MIDI-kanal','number',1,1,16,1);chan.onchange=()=>mutate(()=>{let v=Math.min(16,Math.max(1,+chan.value||1))-1,t=track();t.channel=v;t.notes.forEach(n=>n.ch=v);t.events.forEach(e=>e.data[0]=(e.data[0]&240)|v)});
  const clr=input(detail,'Spårfärg','color','#9474cc');clr.onchange=()=>mutate(()=>{track().color=clr.value});
  B(detail,'Automatisk färg',()=>mutate(()=>{track().color='auto'}));
  const trackLength=input(detail,'Längd i fyrslagstakter','number',1,1,400,1);trackLength.onchange=()=>mutate(()=>{track().length=Math.round((+trackLength.value||1)*M.PPQ*4)});
  const duplicateTrack=B(detail,'Duplicera spår',()=>{if(!track())return;mutate(()=>{if(state.project.tracks.length>=M.MAX_TRACKS)throw Error('För många MIDI-spår.');const t=copy(track());t.id=M.id();t.name=(t.name+' · kopia').slice(0,100);for(const n of t.notes)n.id=M.id();state.project.tracks.push(t);chosen=t.id;setMarked([]);movePageTo(0)})});
  const erase=B(detail,'Ta bort spår',()=>{if(!track()||!confirm('Ta bort MIDI-spåret '+track().name+'? Ångra finns.'))return;mutate(()=>{state.project.tracks=state.project.tracks.filter(t=>t.id!==chosen);chosen=state.project.tracks[0]?.id||null;setMarked([]);movePageTo(0)})},'bs70danger');
  const settings=E('nav',null,editor,'bs70tools');
  const prev=B(settings,'‹',()=>{bar=Math.max(0,bar-1);pageChanged()});const position=E('strong','',settings);const next=B(settings,'›',()=>{bar=Math.min(399,bar+1);pageChanged()});
  const size=select(settings,'Steg',[[8,'8'],[16,'16'],[32,'32']],16);size.onchange=()=>{steps=+size.value;pageChanged()};
  const res=select(settings,'Rutnät',[[M.PPQ/2,'1/8'],[M.PPQ/4,'1/16'],[M.PPQ/8,'1/32'],[M.PPQ,'1/4']],step);res.onchange=()=>{step=+res.value;pageChanged()};
  const vel=input(settings,'Velocity','number',velocity,1,127,1);vel.onchange=()=>{velocity=Math.max(1,Math.min(127,+vel.value||96))};
  const swing=input(settings,'Swing %','number',0,0,45,1);B(settings,'Swing',()=>{if(!track())return;let from=bar*steps*step,finish=from+steps*step,amount=Math.min(.45,+swing.value/100||0);mutate(()=>{for(let n of track().notes){if(n.tick<from||n.tick>=finish)continue;const ix=Math.round((n.tick-from)/step);n.tick=from+ix*step+(ix%2?Math.round(step*amount):0)}})});
  const strength=input(settings,'Kvantisering %','number',100,0,100,1);const quant=B(settings,'Kvantisera',()=>track()&&mutate(()=>{M.quantize({notes:editedNotes()},step,Math.max(0,Math.min(1,+strength.value/100)));Q.extend(track())}));quant.title='Ctrl/⌘+U · markerade noter eller aktuell sida';
  const octaveDown=B(settings,'Oktav −',()=>{pitchHi=Math.max(23,pitchHi-12);drawGrid()});const octaveUp=B(settings,'Oktav +',()=>{pitchHi=Math.min(127,pitchHi+12);drawGrid()});
  const tools=E('nav',null,editor,'bs70tools bs70editbar');tools.append(un,re);un.title='Ctrl/⌘+Z';re.title='Ctrl/⌘+Shift+Z eller Ctrl+Y';
  const mode=B(tools,'Rita',()=>{drawMode=!drawMode;drawGrid()},'bs70toggle');mode.title='B · Rita eller markera';
  const sound=B(tools,'Provton på',()=>{hear=!hear;drawGrid()},'bs70toggle');sound.title='Spela valt instrument när du placerar eller väljer noter';
  const cp=B(tools,'Kopiera',copyNotes),ct=B(tools,'Klipp ut',cutNotes),ps=B(tools,'Klistra in',pasteNotes),du=B(tools,'Duplicera',duplicateNotes),del=B(tools,'Ta bort',deleteNotes);
  cp.title='Ctrl/⌘+C';ct.title='Ctrl/⌘+X';ps.title='Ctrl/⌘+V';du.title='Ctrl/⌘+D';del.title='Delete';
  const all=B(tools,'Markera alla',()=>{setMarked(track()?.notes.map(n=>n.id)||[]);drawGrid()});all.title='Ctrl/⌘+A';
  B(tools,'Zoom −',()=>{zoom=Math.max(.65,zoom-.25);drawGrid()});B(tools,'Zoom +',()=>{zoom=Math.min(2.5,zoom+.25);drawGrid()});
  const loopBtn=B(tools,'Loop av',toggleLoop,'bs70toggle');loopBtn.title='Ctrl/⌘+L · upprepa provlyssning, inga extra noter';
  const loopBar=E('div',null,editor,'bs70loopbar');const startField=input(loopBar,'Loop från (slag)','number',1,1,4001,.125),endField=input(loopBar,'Till (slag)','number',5,1,4001,.125);
  const loopReset=B(loopBar,'Aktuell sida',()=>{loopCustom=false;stopEditorPreview();drawGrid()});
  const rangeText=E('small','',loopBar);
  function setRange(a,b){if(!Number.isFinite(a)||!Number.isFinite(b)||a<0||b<=a||b>M.PPQ*4000){note('Loopens slut måste ligga efter start.');drawGrid();return}loopFrom=a;loopEnd=b;loopCustom=true;stopEditorPreview();drawGrid()}
  startField.onchange=endField.onchange=()=>setRange(Math.round((+startField.value-1)*M.PPQ),Math.round((+endField.value-1)*M.PPQ));
  function toggleLoop(){loop=!loop;if(loop){const r=Q.bounds(notesMarked(),step);if(r){loopFrom=r.start;loopEnd=r.end;loopCustom=true}}stopEditorPreview();drawGrid()}
  const grid=E('div',null,editor,'bs70gridscroll');
  const selectionStatus=E('small','',editor,'bs70selection');selectionStatus.setAttribute('role','status');
  const noteDetails=E('details',null,editor,'bs70sub');E('summary','Notegenskaper',noteDetails);
  const noteControls=E('nav',null,noteDetails,'bs70tools');
  const notePitch=input(noteControls,'Tonnummer','number',60,0,127,1),noteTick=input(noteControls,'Start (tick)','number',0,0,M.PPQ*4000,1),noteDur=input(noteControls,'Längd (tick)','number',step,1,M.PPQ*4000,1),noteVel=input(noteControls,'Velocity','number',96,1,127,1);
  const chooseNote=()=>track()?.notes.find(n=>n.id===selectedNote);
  const noteApply=B(noteControls,'Ändra vald not',()=>{let n=chooseNote();if(!n)return;mutate(()=>{if(marked.size===1)Object.assign(n,{pitch:+notePitch.value,tick:+noteTick.value,dur:+noteDur.value,vel:+noteVel.value});else for(const a of notesMarked())a.vel=+noteVel.value;Q.extend(track())})});
  function copyNotes(){if(!track()||busy||recording)return;const ns=editedNotes();if(!ns.length)return;const r=Q.bounds(ns,step);clip=Q.clipboard(ns,r.start,track().id);note(ns.length+' noter kopierade. Välj en position och klistra in.');drawGrid()}
  function deleteNotes(){if(!track()||!notesMarked().length)return;mutate(()=>{track().notes=track().notes.filter(n=>!marked.has(n.id));setMarked([])})}
  function cutNotes(){if(!notesMarked().length)return;copyNotes();deleteNotes()}
  function pasteNotes(){if(!track()||!clip)return;mutate(()=>{setMarked(Q.paste(track(),clip,cursor));movePageTo(cursor)})}
  function duplicateNotes(){const t=track();if(!t)return;let ns=editedNotes();if(!ns.length)return;let r=notesMarked().length?Q.bounds(ns,step):{start:startTick(),end:endTick()};mutate(()=>{setMarked(Q.paste(t,Q.clipboard(ns,r.start,track().id),r.end));movePageTo(r.end)})}
  function moveNotes(dt,dp){if(!notesMarked().length)return;let n=chooseNote();if(mutate(()=>{Q.shift(notesMarked(),dt,dp);Q.extend(track());cursor=chooseNote().tick;if(cursor<startTick()||cursor>=endTick())movePageTo(cursor);if(dp&&track().kind!=='drums')pitchHi=Math.max(23,Math.min(127,Math.max(chooseNote().pitch,Math.min(pitchHi,chooseNote().pitch+23))))})&&dp)audibleNote(chooseNote().pitch,n.vel)}
  B(noteControls,'Transponera −1',()=>moveNotes(0,-1));B(noteControls,'Transponera +1',()=>moveNotes(0,1));
  const patterns=E('section',null,editor,'bs70patterns');E('strong','Mönster & klipp',patterns);const patternName=input(patterns,'Namn','text','Pattern A');patternName.maxLength=60;
  B(patterns,'Döp aktuellt mönster',()=>track()&&mutate(()=>{let start=bar*steps*step;track().patterns=track().patterns.filter(x=>x.start!==start);track().patterns.push({name:patternName.value||'Mönster',start,steps})}));
  const repeats=input(patterns,'Antal extra kopior','number',1,1,64,1);
  B(patterns,'Repetera mönster',()=>{if(!track())return;const r=loop?range():{start:startTick(),end:endTick()};mutate(()=>{const ids=Q.repeat(track(),r.start,r.end,Math.max(1,Math.min(64,+repeats.value||1)));if(!ids.length)throw Error('Inga noter i valt område.');setMarked(ids);movePageTo(r.end)})});
  B(patterns,'Rensa aktuellt mönster',()=>track()&&confirm('Rensa noter i aktuellt mönster?')&&mutate(()=>{let from=bar*steps*step;track().notes=track().notes.filter(n=>n.tick<from||n.tick>=from+steps*step);setMarked([])}));
  const patternText=E('small','',patterns);
  const midiPanel=E('details',null,d,'bs70sub');E('summary','MIDI-enheter och inspelning',midiPanel);
  const io=E('nav',null,midiPanel,'bs70tools'),inSel=select(io,'MIDI-ingång',[['','Ej ansluten']],''),outSel=select(io,'MIDI-utgång',[['','Ej ansluten']],''),rec=B(io,'● Spela in MIDI',()=>{if(recording)finishRec();else startRec()});
  B(io,'Anslut MIDI',async()=>{try{await tryMidi(inSel,outSel,note, midiHandler)}catch(e){note(e.message)}});
  B(io,'Panic / alla toner av',()=>{stopAll();panic();stopPreview();note('Alla toner av.')});
  const keysBtn=B(io,'Datortangenter av',()=>{keysMode=!keysMode;keysBtn.textContent='Datortangenter '+(keysMode?'på':'av');keysBtn.setAttribute('aria-pressed',String(keysMode))});keysBtn.setAttribute('aria-pressed','false');
  E('small','Aktivera Datortangenter för A W S E D F T G Y H U J K. Vid inspelning är datortangenter alltid aktiva. Inspelning följer den interna MIDI-klockan. SysEx är avstängt.',midiPanel);
  function timeNow(){return Math.max(0,recording?relative+(performance.now()-playCapture)/1000:0)}
  function doNote(p,v,on,ch=track()?.channel??0){
   if(track()?.kind==='drums'){if(on)tapNote(track(),p,v)}else if(on)previewNote(p,true,v);else previewNote(p,false);
   if(!recording||!track())return;
   const tick=M.tickAt(state.project,timeNow()),key=ch+':'+p;
   if(on){if(down.has(key))return;down.set(key,{tick,pitch:p,vel:v,ch,id:M.id()})}
   else if(down.has(key)){let n=down.get(key);down.delete(key);n.dur=Math.max(1,tick-n.tick);track().notes.push(n);track().length=Math.max(track().length,n.tick+n.dur)}
  }
  function midiHandler(e){let [s,a,b]=e.data,ch=s&15,k=s&240;if(k===144&&b)doNote(a,b,true,ch);else if(k===128||k===144)doNote(a,0,false,ch);else if(recording&&track()&&[176,192,224,160,208].includes(k))track().events.push({tick:M.tickAt(state.project,timeNow()),data:[...e.data]})}
  function startRec(){if(!track()||busy)return;stopEditorPreview();stack();recording=true;playCapture=performance.now();relative=M.secondsAt(state.project,bar*steps*step);down=new Map();rec.textContent='■ Stoppa MIDI';rec.classList.add('bs70danger');note('● MIDI-inspelning pågår – spela på MIDI-klaviaturen. Stoppa innan sparning.');setControlDisabled(true)}
  function finishRec(){if(!recording)return;const tick=M.tickAt(state.project,timeNow());for(let n of down.values())track()?.notes.push({...n,dur:Math.max(1,tick-n.tick)});down.clear();recording=false;playCapture=null;stopPreview();rec.textContent='● Spela in MIDI';rec.classList.remove('bs70danger');try{update(state);dirtyApply=true;draw();note('MIDI-inspelning stoppad. '+baseStatus())}catch(e){state.project=undo.pop();draw();note(e.message)}setControlDisabled(false)}
  const keys='awsedftgyhujk';const keyState=new Map();
  d.addEventListener('keydown',e=>{
   if(/INPUT|TEXTAREA|SELECT/.test(e.target.tagName)||e.target.isContentEditable){e.stopPropagation();return}
   const k=e.key.toLowerCase(),mod=e.ctrlKey||e.metaKey;
   const run=fn=>{e.preventDefault();e.stopPropagation();fn()};
   if(busy)return;
   if(!recording&&mod&&!e.altKey){
    const ops={c:copyNotes,x:cutNotes,v:pasteNotes,d:duplicateNotes,a:()=>all.click(),z:()=>e.shiftKey?re.click():un.click(),y:()=>re.click(),l:toggleLoop,u:()=>quant.click(),s:()=>saveBtn.click()};
    if(ops[k])return run(ops[k]);
   }
   if((keysMode||recording)&&!mod&&!e.altKey&&keys.includes(k)){if(!e.repeat){const p=Math.max(0,Math.min(127,pitchHi-12+keys.indexOf(k)));keyState.set(e.code,p);doNote(p,velocity,true)}e.preventDefault();e.stopPropagation();return}
   if(recording||mod||e.altKey)return;
   if(k===' '&&(!/BUTTON|SUMMARY|A/.test(e.target.tagName)||grid.contains(e.target)))return run(()=>audition.click());
   if(k==='escape'&&marked.size){setMarked([]);drawGrid();return run(()=>{})}
   if(k==='b')return run(()=>mode.click());
   if(k==='delete'||k==='backspace')return run(deleteNotes);
   if(grid.contains(e.target)){
    const moves={arrowleft:[-step,0],arrowright:[step,0],arrowup:[0,e.shiftKey?12:1],arrowdown:[0,e.shiftKey?-12:-1]};
    if(moves[k])return run(()=>moveNotes(...moves[k]));
   }
  });
  d.addEventListener('keyup',e=>{if(!keyState.has(e.code))return;doNote(keyState.get(e.code),0,false);keyState.delete(e.code)});
  const plugin=E('details',null,d,'bs70sub');E('summary','Plugins · VST3 / AU · Rendera till ljud',plugin);
  E('p','Valfri lokal pluginvärd. Välj betrodda installerade plugins på datorn. Ett renderat resultat hamnar som separat ljudspår, original-MIDI behålls. Realtidsinstrumenthosting ingår inte i denna utgåva.',plugin);
  const plugrow=E('nav',null,plugin,'bs70tools');const plugcode=input(plugrow,'Kod från pluginvärden','text','');plugcode.autocomplete='off';plugcode.spellcheck=false;plugcode.name='bandstudio-local-pairing';plugcode.setAttribute('data-lpignore','true');plugcode.setAttribute('data-1p-ignore','true');plugcode.maxLength=64;
  const installer=E('a','Hämta Plugin Host',plugrow);installer.href='Bandstudio-Plugin-Host-7.0.zip';installer.download='';
  const pStatus=E('small','Ej ansluten',plugin);
  async function connectPlugin(){connectionCode=plugcode.value.trim()||connectionCode;if(!/^[a-f0-9]{32}$/i.test(connectionCode))throw Error('Ange den 32 tecken långa koden från pluginvärden.');let r=await pluginFetch('/status',{},connectionCode);hostStatus=await r.json();pStatus.textContent='Ansluten · '+(hostStatus.instrument||'Inget instrument')+' · '+((hostStatus.effects||[]).join(' → ')||'Inga FX');plugcode.value=''}
  B(plugrow,'Anslut pluginvärd',async()=>{try{await connectPlugin()}catch(e){pStatus.textContent=e.message}});
  B(plugrow,'Rendera MIDI med plugin',async()=>{if(busy||recording||!track())return;busy=true;setControlDisabled(true);try{if(!connectionCode)await connectPlugin();let t=track(),events=M.channelEvents(t).map(e=>[e.data,M.secondsAt(state.project,e.tick)]),duration=M.secondsAt(state.project,M.trackEnd(t))+.5;if(duration>300)throw Error('Pluginvärden renderar högst 5 minuter åt gången.');pStatus.textContent='Renderar i den lokala pluginvärden…';let r=await pluginFetch('/render',{events,duration},connectionCode,150000),blob=await r.blob();if(!validState(state))throw Error('Låten ändrades under renderingen.');await h.importWav(blob,t.name+' · '+(hostStatus?.instrument||'Plugin'),true);pStatus.textContent='Renderad lokal tagning. Spara tagningar i Studio. Original-MIDI behålls.';t.plugin=hostStatus?.instrument||'Plugin';update(state);dirtyApply=true}catch(e){pStatus.textContent=e.message}finally{busy=false;setControlDisabled(false)}});
  B(plugrow,'Rendera FX på valt ljudspår',async()=>{if(busy||recording)return;busy=true;setControlDisabled(true);try{if(!connectionCode)await connectPlugin();let source=h.audioForFx();if(!source)throw Error('Välj ett ljudspår i Studio först.');pStatus.textContent='Renderar FX…';let r=await pluginFetch('/fx',source.blob,connectionCode,150000),blob=await r.blob();if(!validState(state))throw Error('Låten ändrades.');await h.importWav(blob,source.label+' · Plugin FX',true);pStatus.textContent='FX-rendering klar som lokal tagning.'}catch(e){pStatus.textContent=e.message}finally{busy=false;setControlDisabled(false)}});
  const footer=E('footer',null,d,'bs70foot');
  const opBox=E('div',null,footer,'midiProgress703'),opStatus=E('span','Redo',opBox);opStatus.setAttribute('role','status');opStatus.setAttribute('aria-live','polite');const op=E('progress',null,opBox);op.hidden=true;op.setAttribute('aria-label','MIDI-arbete pågår');
  const opPhase=(text,running)=>{opStatus.textContent=text;op.hidden=!running;if(running)op.removeAttribute?.('value')};

  const audition=B(footer,'▶ Provlyssna',async()=>{if(preview){stopEditorPreview();return}if(busy||recording||!track())return;let token=++previewEpoch;
   try{const ac=h.ctx;await ac.resume();if(token!==previewEpoch||!d.open||busy||recording)return;const r=loop?range():{start:startTick(),end:endTick()};let part=Q.slice(state.project,track(),r.start,r.end);
    if(M.secondsAt(part,r.end-r.start)>M.MAX_SECONDS)throw Error('Loop får vara högst 10 minuter.');
    if(part.tracks[0].kind==='external')part.tracks[0].kind='piano';
    const rendered=M.renderTrack(part,part.tracks[0]),length=Math.min(rendered.length,Math.max(1,Math.round(M.secondsAt(part,r.end-r.start)*M.SR)+(loop?0:Math.round(.12*M.SR)))),data=rendered.subarray(0,length);
    let buf=ac.createBuffer(1,data.length,M.SR);buf.copyToChannel(data,0);preview=ac.createBufferSource();preview.buffer=buf;preview.loop=loop;let g=ac.createGain();g.gain.value=.65;preview.connect(g).connect(h.bus);const node=preview;node.onended=()=>{if(preview===node){preview=null;audition.textContent='▶ Provlyssna'}g.disconnect();node.disconnect()};node.start();audition.textContent='■ Stoppa provlyssning'
   }catch(e){note(e.message)}});
  const applyBtn=B(footer,'Använd i Studio',async()=>{await perform(false)},'');
  const saveBtn=B(footer,'Spara MIDI-projekt',async()=>{await perform(true)},'bs70primary');
  const freeze=B(footer,'Frys valt spår till WAV',async()=>{if(busy||recording||!track())return;busy=true;setControlDisabled(true);try{let t=track(),rs=await render({...state.project,tracks:[t]}),x=rs[0];await h.freeze(t,x.data,x.sr);note('Fryst lokal WAV-tagning. Spara tagningen i Studio eller dela den senare.')}catch(e){note(e.message)}finally{busy=false;setControlDisabled(false)}});
  B(footer,'Läs molnversion',async()=>{if(busy||recording||!confirm('Läs om molnversionen? Exportera först om du vill behålla det lokala utkastet.'))return;try{const r=await h.db().from('jump_midi70').select('revision,project').eq('owner',state.owner).eq('song_id',state.songId).maybeSingle();if(r.error)throw Error(r.error.message);state.project=r.data?M.normalize(r.data.project):M.blank(...h.tempo());state.rev=Number(r.data?.revision||0);state.dirty=false;state.cloud=true;state.conflict=false;localPut(state);chosen=state.project.tracks[0]?.id;setMarked([]);movePageTo(0);dirtyApply=true;draw();note(baseStatus())}catch(e){note(e.message)}});
  function setControlDisabled(v){for(const x of d.querySelectorAll('button,input,select'))if(x!==rec&&x!==close&&x!==audition)x.disabled=v;rec.disabled=busy;close.disabled=busy||recording}
  async function perform(cloud){if(busy||recording)return;stopEditorPreview();busy=true;setControlDisabled(true);let msg='';opPhase('Renderar och uppdaterar Studio…',true);note('Renderar och uppdaterar Studio…');try{await apply(state);dirtyApply=false;msg='Tillämpat i Studio.';if(cloud){opPhase('Sparar MIDI-projekt i biblioteket…',true);note('Sparar MIDI-projekt i biblioteket…');try{msg=await save(state)}catch(e){msg='Tillämpat. '+(state.localOk?'Utkast sparat lokalt. ':'Utkast endast i minnet. ')+e.message}}note(msg)}catch(e){msg='Kunde inte slutföra: '+e.message;note(msg)}finally{busy=false;setControlDisabled(false);draw(false);opPhase(msg||'Klart',false)}}
  async function finishClose(){if(busy||recording)return;stopEditorPreview();if(state.dirty&&!state.localOk&&!confirm('Utkastet är endast i minnet. Öppna export/sparning först om du vill behålla det. Stäng ändå?'))return;if(dirtyApply){busy=true;setControlDisabled(true);opPhase('Renderar och uppdaterar Studio…',true);try{await apply(state)}catch(e){note(e.message);opPhase('Kunde inte stänga: '+e.message,false);busy=false;setControlDisabled(false);return}busy=false}d.close()}
  function drawGrid(){
   const t=track(),focused=grid.contains(document.activeElement),scrollX=grid.scrollLeft,scrollY=grid.scrollTop;grid.replaceChildren();if(!t){E('p','Lägg till ett MIDI-spår eller importera en fil.',grid);return}
   const start=startTick(),finish=endTick(),dr=t.kind==='drums',r=range();const existingIds=new Set(t.notes.map(n=>n.id));marked=new Set([...marked].filter(id=>existingIds.has(id)));selectedNote=marked.values().next().value||null;
   position.textContent='Sida '+(bar+1)+' · slag '+(start/M.PPQ+1);prev.disabled=bar===0;const pat=t.patterns.find(p=>p.start===start);patternText.textContent=pat?'Mönster: '+pat.name:'Mönster: '+(bar+1);
   mode.textContent=drawMode?'Rita':'Markera';mode.setAttribute('aria-pressed',String(drawMode));sound.textContent='Provton '+(hear?'på':'av');sound.setAttribute('aria-pressed',String(hear));loopBtn.textContent='Loop '+(loop?'på':'av');loopBtn.setAttribute('aria-pressed',String(loop));loopBar.hidden=!loop;startField.value=r.start/M.PPQ+1;endField.value=r.end/M.PPQ+1;rangeText.textContent='Loop upprepar provlyssning, inte noter.';
   cp.disabled=du.disabled=!editedNotes().length;ct.disabled=del.disabled=!marked.size;ps.disabled=!clip;all.disabled=!t.notes.length;selectionStatus.textContent=marked.size?marked.size+' markerade · position '+(cursor/M.PPQ+1)+' slag':'Position '+(cursor/M.PPQ+1)+' slag · '+(drawMode?'Klicka för att rita.':'Dra en markeringsruta.');
   const rows=dr?M.DRUMS.map(([n,v])=>({label:n,n:v})):Array.from({length:24},(_,i)=>({label:noteName(pitchHi-i),n:pitchHi-i})).filter(x=>x.n>=0);
   const inner=E('div',null,grid,'bs70roll');inner.style.setProperty('--step-width',(Math.round((matchMedia('(pointer:coarse)').matches?44:32)*zoom))+'px');inner.style.setProperty('--steps',steps);inner.classList.toggle('bs70drums',dr);
   const keysPanel=E('div',null,inner,'bs70keys'),right=E('div',null,inner,'bs70rollright');E('div',dr?'Trumljud':'Ton',keysPanel,'bs70rulerLabel');
   const ruler=E('div',null,right,'bs70ruler');for(let c=0;c<steps;c++){let tick=start+c*step,b=B(ruler,tick%M.PPQ===0?String(tick/M.PPQ+1):'·',()=>{cursor=tick;drawGrid()});b.title='Position '+(tick/M.PPQ+1);if(tick%M.PPQ===0)b.classList.add('bs70beat')}
   if(loop){
    const from=Math.max(start,r.start),to=Math.min(finish,r.end);
    if(to>from){const strip=E('div',null,ruler,'bs70loopstrip');strip.style.left=100*(from-start)/(finish-start)+'%';strip.style.width=100*(to-from)/(finish-start)+'%';strip.title='Loopområde';
     for(const side of ['start','end'])if(r[side]>=start&&r[side]<=finish){const handle=E('button',side==='start'?'◀':'▶',strip,'bs70loophandle '+side);handle.type='button';handle.setAttribute('aria-label',side==='start'?'Dra loopens start':'Dra loopens slut');handle.onpointerdown=e=>{if(busy||recording)return;e.preventDefault();e.stopPropagation();handle.setPointerCapture(e.pointerId);let x=e.clientX,delta=0;handle.onpointermove=ev=>{delta=Q.snap((ev.clientX-x)/ruler.getBoundingClientRect().width*(finish-start),step);handle.style.transform='translateX('+delta/(finish-start)*ruler.getBoundingClientRect().width+'px)'};handle.onpointerup=()=>setRange(side==='start'?Math.max(0,Math.min(r.end-step,r.start+delta)):r.start,side==='end'?Math.max(r.start+step,r.end+delta):r.end);handle.onpointercancel=()=>drawGrid()}}
    }
   }
   for(let row of rows){const btn=B(keysPanel,row.label,()=>audibleNote(row.n),'bs70pianokey');btn.title='Provton: '+row.label;if(!dr&&[1,3,6,8,10].includes(row.n%12))btn.classList.add('black')}
   const roll=E('div',null,right,'bs70rollcanvas');roll.tabIndex=0;roll.setAttribute('role','group');roll.setAttribute('aria-label',dr?'Trummaskin':'Piano roll. B växlar rita och markera. Pilar flyttar markerade noter.');
   roll.style.setProperty('--rows',rows.length);
   for(let i=0;i<rows.length;i++){let line=E('div',null,roll,'bs70rollrow');if(!dr&&[1,3,6,8,10].includes(rows[i].n%12))line.classList.add('black');if(!dr&&rows[i].n%12===0)line.classList.add('octave');}
   const beatLines=E('div',null,roll,'bs70beatlines');for(let c=0;c<steps;c++)if((start+c*step)%M.PPQ===0){const line=E('i',null,beatLines);line.style.left=100*c/steps+'%'}
   const cursorLine=E('div',null,roll,'bs70cursor');cursorLine.hidden=cursor<start||cursor>finish;cursorLine.style.left=100*(cursor-start)/(finish-start)+'%';
   const blocks=new Map(),pct=tick=>100*(tick-start)/(finish-start);
   for(const n of t.notes){const row=rows.findIndex(x=>x.n===n.pitch);if(row<0||n.tick>=finish||n.tick+n.dur<=start)continue;
    const block=E('button',null,roll,'bs70noteblock');block.type='button';block.dataset.note=n.id;block.tabIndex=-1;block.style.left=pct(Math.max(n.tick,start))+'%';block.style.width=Math.max(.08,pct(Math.min(finish,n.tick+n.dur))-pct(Math.max(start,n.tick)))+'%';block.style.top='calc('+row+' * var(--row-height) + 2px)';block.style.setProperty('--note',t.color==='auto'?(dr?'#caa55f':'#9d87dc'):t.color);block.style.setProperty('--velocity',.55+.45*n.vel/127);block.classList.toggle('selected',marked.has(n.id));block.setAttribute('aria-pressed',String(marked.has(n.id)));block.setAttribute('aria-label',rows[row].label+', start '+(n.tick/M.PPQ+1)+', längd '+n.dur+' tick, velocity '+n.vel);block.title=block.getAttribute('aria-label');E('span',dr?'':noteName(n.pitch),block);if(!dr&&n.tick+n.dur<=finish)E('i',null,block,'bs70resize');block.onclick=e=>{if(e.detail!==0||busy||recording)return;setMarked([n.id]);cursor=n.tick;audibleNote(n.pitch,n.vel);drawGrid()};blocks.set(n.id,block);
   }
   function locate(e,rect=roll.getBoundingClientRect()){
    let c=Math.floor((e.clientX-rect.left)/rect.width*steps),i=Math.floor((e.clientY-rect.top)/rect.height*rows.length);return {tick:start+Math.min(steps-1,Math.max(0,c))*step,pitch:rows[Math.min(rows.length-1,Math.max(0,i))].n,row:Math.min(rows.length-1,Math.max(0,i))}
   }
   function updateSelect(){for(const [id,b] of blocks){b.classList.toggle('selected',marked.has(id));b.setAttribute('aria-pressed',String(marked.has(id)))}selectedNote=marked.values().next().value||null}
   function capture(e){roll.setPointerCapture(e.pointerId);roll.focus({preventScroll:true});e.preventDefault()}
   roll.onpointerdown=e=>{
    if(busy||recording||e.button!==0)return;const rect=roll.getBoundingClientRect(),at=locate(e,rect),hit=e.target.closest('.bs70noteblock'),n=t.notes.find(n=>n.id===hit?.dataset.note);cursor=at.tick;
    if(n){if(e.shiftKey){if(marked.has(n.id))marked.delete(n.id);else marked.add(n.id);updateSelect();audibleNote(n.pitch,n.vel);drawGrid();return}
     if(dr&&drawMode&&!e.altKey&&!e.ctrlKey&&!e.metaKey){setMarked([n.id]);deleteNotes();return}
     const touchMark=e.pointerType==='touch'&&!drawMode,wasMarked=marked.has(n.id);if(!wasMarked){if(touchMark)marked.add(n.id);else setMarked([n.id])}selectedNote=n.id;updateSelect();audibleNote(n.pitch,n.vel);
     drag={kind:e.target.classList.contains('bs70resize')?'resize':'move',at,x:e.clientX,y:e.clientY,rect,n,touchToggle:touchMark&&wasMarked,copy:e.altKey||e.ctrlKey||e.metaKey,dx:0,dp:0,moved:false};capture(e);
    }else if(!drawMode||e.shiftKey){if(!e.shiftKey)setMarked([]);drag={kind:'box',at,x:e.clientX,y:e.clientY,rect,base:new Set(marked),moved:false,box:E('div',null,roll,'bs70marquee')};capture(e)}
    else {drag={kind:'create',at,x:e.clientX,y:e.clientY,rect,dx:0,moved:false};if(e.pointerType==='mouse')capture(e)}
   };
   roll.onpointermove=e=>{if(!drag)return;const a=drag;const dx=e.clientX-a.x,dy=e.clientY-a.y;if(Math.abs(dx)+Math.abs(dy)<5&&!a.moved)return;a.moved=true;
    if(a.kind==='box'){const l=Math.min(e.clientX,a.x)-a.rect.left,top=Math.min(e.clientY,a.y)-a.rect.top,w=Math.abs(dx),height=Math.abs(dy);Object.assign(a.box.style,{left:l+'px',top:top+'px',width:w+'px',height:height+'px'});const ids=new Set(a.base);for(const [id,b] of blocks){const q=b.getBoundingClientRect();if(q.right>=a.rect.left+l&&q.left<=a.rect.left+l+w&&q.bottom>=a.rect.top+top&&q.top<=a.rect.top+top+height)ids.add(id)}setMarked(ids);updateSelect();return}
    a.dx=Q.snap(dx/a.rect.width*(finish-start),step);if(a.kind==='move'&&!dr){const dp=-(Math.round(dy/a.rect.height*rows.length));if(dp!==a.dp){a.dp=dp;audibleNote(Math.max(0,Math.min(127,a.n.pitch+dp)),a.n.vel)}}else if(a.kind==='move'&&dr){a.dp=locate(e,a.rect).row-a.at.row}
    if(a.kind==='move'||a.kind==='resize')for(const n of notesMarked()){const b=blocks.get(n.id);if(!b)continue;if(a.kind==='resize')b.style.width=Math.max(.08,pct(Math.max(1,n.dur+a.dx)+start)-pct(start))+'%';else b.style.transform='translate('+a.dx/(finish-start)*a.rect.width+'px,'+(dr?a.dp*a.rect.height/rows.length:-a.dp*a.rect.height/rows.length)+'px)'}
   };
   roll.onpointerup=e=>{if(!drag)return;const a=drag;drag=null;if(a.kind==='box'){drawGrid();return}
    if(a.kind==='create'){if(a.moved&&e.pointerType!=='mouse'){drawGrid();return}const n={id:M.id(),tick:a.at.tick,dur:dr?Math.min(step,M.PPQ/4):Math.max(step,step+a.dx),pitch:a.at.pitch,vel:velocity,ch:t.channel};if(mutate(()=>{t.notes.push(n);setMarked([n.id]);Q.extend(t)}))audibleNote(n.pitch,n.vel);return}
    if(!a.moved){if(a.touchToggle)marked.delete(a.n.id);drawGrid();return}
    mutate(()=>{let ns=notesMarked();if(a.kind==='resize')Q.resize(ns,a.dx);else{if(a.copy){const copies=ns.map(n=>({...n,id:M.id()}));t.notes.push(...copies);setMarked(copies.map(n=>n.id));ns=copies}if(dr){Q.shift(ns,a.dx,0);const indices=ns.map(n=>rows.findIndex(x=>x.n===n.pitch)).filter(i=>i>=0);const rowDelta=indices.length?Math.max(-Math.min(...indices),Math.min(rows.length-1-Math.max(...indices),a.dp)):0;for(const n of ns){const i=rows.findIndex(x=>x.n===n.pitch);if(i>=0)n.pitch=rows[i+rowDelta].n}}else Q.shift(ns,a.dx,a.dp)}Q.extend(t);cursor=chooseNote()?.tick??cursor});
   };
   roll.onpointercancel=()=>{drag=null;drawGrid()};
   roll.oncontextmenu=e=>{e.preventDefault();cursor=locate(e).tick;const n=t.notes.find(n=>n.id===e.target.closest('.bs70noteblock')?.dataset.note);if(n&&!marked.has(n.id))setMarked([n.id]);drawGrid();const menu=E('div',null,grid,'bs70context');menu.setAttribute('role','group');for(const [label,fn] of [['Kopiera',copyNotes],['Klistra in',pasteNotes],['Duplicera',duplicateNotes],['Ta bort',deleteNotes],['Stäng',()=>{}]])B(menu,label,()=>{menu.remove();fn()});menu.querySelector('button').focus()};
   let n=chooseNote();noteApply.disabled=!n;notePitch.disabled=noteTick.disabled=noteDur.disabled=marked.size!==1;if(n){notePitch.value=n.pitch;noteTick.value=n.tick;noteDur.value=n.dur;noteVel.value=n.vel}
   grid.scrollLeft=scrollX;grid.scrollTop=scrollY;if(focused)roll.focus({preventScroll:true})
  }
  function draw(statusUpdate=true){const t=track();pick.replaceChildren(...state.project.tracks.map(x=>new Option(x.name,x.id,false,x.id===chosen)));if(!t&&state.project.tracks.length){chosen=state.project.tracks[0].id;return draw(statusUpdate)}
   pick.onchange=()=>{stopEditorPreview();chosen=pick.value;setMarked([]);movePageTo(0);const n=track()?.notes[0];if(n&&track().kind!=='drums')pitchHi=Math.max(23,Math.min(127,n.pitch+8));draw()};body.hidden=!t;if(t){name.value=t.name;inst.value=t.kind;chan.value=t.channel+1;clr.value=t.color==='auto'?'#9474cc':t.color;trackLength.value=Math.max(1,Math.ceil(t.length/(M.PPQ*4)));octaveDown.hidden=octaveUp.hidden=t.kind==='drums';drawGrid()}else grid.replaceChildren();
   tempoInfo.textContent=state.project.tempo.length+' tempopunkt(er) · '+state.project.meter.length+' taktartspunkt(er)';un.disabled=!undo.length;re.disabled=!redo.length;freeze.disabled=!t||t.kind==='external';saveBtn.disabled=false;if(statusUpdate)note(baseStatus())
  }
  d.addEventListener('cancel',e=>{e.preventDefault();finishClose()});
  d.addEventListener('close',()=>{if(recording)finishRec();stopEditorPreview();keyState.clear();if(inport)inport.onmidimessage=null;if(access)access.onstatechange=null;openDialog=null;d.remove()},{once:true});
  draw();d.showModal();if(initialFile)importFile(initialFile);if(action==='remove'&&track()?.id===trackId)erase.click();else if(action==='rename'&&track()?.id===trackId)name.focus();else if(action==='duplicate'&&track()?.id===trackId)duplicateTrack.click();
 }
 let sequenceBusy703=false;
 async function changeSequence703(id,action,value){
  if(sequenceBusy703||openDialog?.open||h.locked()||!h.song())return;
  sequenceBusy703=true;const song=h.song();
  try{
   const state=await get(song);if(!validState(state)||h.song()!==song||h.locked())return;
   if(state.conflict)throw Error('Lös MIDI-projektets versionskonflikt i MIDI Studio först.');
   const before=state.project,dirtyBefore=state.dirty;
   const next=Q.sequence(before,id,action,value);
   state.project=next;state.dirty=true;
   if(!localPut(state)){state.project=before;state.dirty=dirtyBefore;throw Error('Kunde inte spara lokalt. Ingen sekvensändring gjordes.')}
   try{await apply(state)}catch(e){state.project=before;state.dirty=dirtyBefore;localPut(state);throw e}
   h.notice('MIDI-sekvens ändrad. Öppna MIDI Studio och välj Spara MIDI-projekt för molnsparning.');
  }catch(e){h.notice(e.message)}finally{sequenceBusy703=false}
 }
 async function pluginFetch(path,body,code,timeout=10000){const blob=body instanceof Blob;let r=await fetch('http://127.0.0.1:47617'+path,{method:'POST',headers:{'Content-Type':blob?'audio/wav':'application/json','X-Bandstudio-Code':code},body:blob?body:JSON.stringify(body),credentials:'omit',cache:'no-store',redirect:'error',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(timeout)});if(!r.ok){let msg;try{msg=(await r.json()).error}catch{}throw Error(msg||'Pluginvärden svarade '+r.status)}return r}
 return {changeSequence703,load,prepare:song=>accountSong(song)?get(song):Promise.resolve(null),open,chooseNew,schedule,stopAll,forget(){cancelRender();stopAll();stopPreview();caches.clear();active=null;connectionCode='';if(inport)inport.onmidimessage=null;inport=outport=access=null},editButton(t,head){if(!t.midi7)return;B(head,'MIDI',()=>open(null,t.midi7.id),'bs70trackedit')},hasLocal(song){return !!(song?.uid41&&localGet(song)?.pending)}}
}
root.BandstudioStudio70={create};
})(globalThis);
