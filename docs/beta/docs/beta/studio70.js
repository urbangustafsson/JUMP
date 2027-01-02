/* Bandstudio 7.0 optional Studio module. Keeps MIDI data outside jump_books. */
(function(root){
'use strict';
const M=root.BS70;
const E=(tag,txt,parent,cls)=>{let e=document.createElement(tag);if(txt!=null)e.textContent=txt;if(cls)e.className=cls;if(parent)parent.append(e);return e};
const B=(p,txt,fn,cls)=>{let b=E('button',txt,p,cls);b.type='button';b.onclick=fn;return b};
const L=(p,name)=>E('label',name,p,'bs70field');
const input=(p,name,type,value,min,max,step)=>{let l=L(p,name),e=E('input',null,l);e.type=type;if(value!=null)e.value=value;if(min!=null)e.min=min;if(max!=null)e.max=max;if(step!=null)e.step=step;return e};
const select=(p,name,options,val)=>{let l=L(p,name),e=E('select',null,l);for(const [v,t] of options)e.append(new Option(t,v));e.value=val;return e};
const dl=(blob,name)=>{const a=E('a');a.href=URL.createObjectURL(blob);a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),60000)};
const inames={piano:'Piano',bass:'Bas',synth:'Synth',organ:'Orgel',strings:'Stråkar',drums:'Trummor',external:'Extern MIDI'};
const noteName=n=>['C','C♯','D','D♯','E','F','F♯','G','G♯','A','A♯','B'][n%12]+(Math.floor(n/12)-1);
const copy=x=>structuredClone(x);
function create(h){
 let active=null,openDialog=null,renderSeq=0,worker=null,workerReject=null,workerTimer=null,preview=null,playCapture=null,access=null,inport=null,outport=null,connectionCode='',hostStatus=null;
 const caches=new Map(),outputs=new Set(),previewNodes=new Map();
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
 function tapNote(n,v=90){previewNote(n,true,v);setTimeout(()=>previewNote(n,false),180)}
 function stopPreview(){for(const n of [...previewNodes.keys()])previewNote(n,false);if(preview){try{preview.stop()}catch{}preview=null}}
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
 function closeClean(d){d.addEventListener('click',e=>{if(e.target!==d)return;let r=d.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)d.close()});d.addEventListener('close',()=>d.remove(),{once:true})}
 function chooseNew(){
  if(!h.song()||h.locked())return;
  const d=E('dialog',null,document.body,'bs70dialog bs70chooser');d.setAttribute('aria-label','Nytt spår');
  E('h2','Nytt spår',d);let grid=E('div',null,d,'bs70choices');
  for(const [kind,title,desc] of [['audio','Ljudspår','Gitarr, sång eller annan inspelning'],['piano','MIDI-instrument','Piano, synth, orgel eller bas'],['drums','Trumspår','Skapa ett eget trummönster'],['external','Extern MIDI','Ansluten keyboard eller ljudmodul']]){
   const btn=B(grid,'',()=>{d.close();kind==='audio'?h.newAudio():open(kind)});E('strong',title,btn);E('span',desc,btn)
  }
  B(d,'Avbryt',()=>d.close());closeClean(d);d.showModal()
 }
 async function open(kind=null,trackId=null){
  if(openDialog?.open)return;
  if(h.locked()||!h.song())return;
  const song=h.song();h.ensureID(song);
  let state=await get(song);if(!validState(state)||openDialog?.open)return;active=state;
  if(kind){if(state.project.tracks.length>=M.MAX_TRACKS)return h.notice('Max '+M.MAX_TRACKS+' MIDI-spår.');let tr=M.newTrack(kind,kind==='drums'?'Trummor '+(state.project.tracks.length+1):kind==='external'?'Extern MIDI '+(state.project.tracks.length+1):'MIDI '+(state.project.tracks.length+1));state.project.tracks.push(tr);trackId=tr.id;update(state)}
  const d=openDialog=E('dialog',null,document.body,'bs70dialog bs70editor');d.setAttribute('aria-labelledby','bs70Title');
  const top=E('header',null,d,'bs70top');const heading=E('div',null,top);const title=E('h2','MIDI Studio',heading);title.id='bs70Title';const sub=E('small',h.title(),heading);const close=B(top,'Stäng',()=>finishClose());close.setAttribute('aria-label','Stäng MIDI Studio');
  const status=E('p','',d,'bs70status');status.setAttribute('role','status');
  const note=msg=>{status.textContent=msg};const baseStatus=()=>state.conflict?'Versionskonflikt – exportera utkastet eller läs molnversionen.':state.dirty?(state.localOk?'Utkast sparat på enheten. Spara till biblioteket.':'Utkast endast i minnet. Exportera eller spara innan du stänger.'):(state.cloud?'Sparat i gemensam databas':'MIDI-tabell ej tillgänglig. Du kan arbeta lokalt och exportera MIDI.');
  const nav=E('nav',null,d,'bs70tools');let pick=select(nav,'Spår',[],''),type=select(nav,'Lägg till',Object.entries(inames).map(([v,n])=>[v,n]),'piano');
  let chosen=trackId||state.project.tracks[0]?.id||null,selectedNote=null,bar=0,pitchHi=72,step=M.PPQ/4,steps=16,velocity=96,relative=0,recording=false,down=new Map(),undo=[],redo=[],busy=false,dirtyApply=!!kind;
  const track=()=>state.project.tracks.find(t=>t.id===chosen);
  const stack=()=>{undo.push(copy(state.project));if(undo.length>24)undo.shift();redo=[]};
  function mutate(fn,redraw=true){if(busy||recording)return;stack();try{fn();update(state);dirtyApply=true;note(baseStatus());if(redraw)draw()}catch(e){state.project=undo.pop()||state.project;note(e.message)}}
  const createTrack=()=>mutate(()=>{if(state.project.tracks.length>=M.MAX_TRACKS)throw Error('För många spår.');let t=M.newTrack(type.value,inames[type.value]+' '+(state.project.tracks.length+1));state.project.tracks.push(t);chosen=t.id;selectedNote=null});
  B(nav,'+ Spår',()=>{try{createTrack()}catch(e){note(e.message)}});
  let file=E('input',null,nav);file.type='file';file.accept='.mid,.midi,audio/midi,audio/x-midi';file.hidden=true;B(nav,'Importera MIDI',()=>file.click());file.onchange=async()=>{let f=file.files[0];file.value='';if(!f||busy)return;try{if(f.size>M.MAX_BYTES)throw Error('MIDI-filen är för stor.');let p=M.parseSMF(await f.arrayBuffer());if(!state.project.tracks.length)mutate(()=>{state.project=p;chosen=p.tracks[0].id;selectedNote=null});else{if(state.project.tracks.length+p.tracks.length>M.MAX_TRACKS)throw Error('För många spår.');if(!confirm('Lägg till importerade spår och behåll det befintliga projektets tempo/taktart?'))return;mutate(()=>{let ns=p.tracks.map(t=>({...t,id:M.id()}));state.project.tracks.push(...ns);chosen=ns[0].id;selectedNote=null})}}catch(e){note(e.message)}};
  let fmt=select(nav,'MIDI-format',[[1,'Typ 1'],[0,'Typ 0']],1);B(nav,'Exportera alla MIDI',()=>{try{dl(new Blob([M.encodeSMF(state.project,null,+fmt.value)],{type:'audio/midi'}),h.title()+'.mid')}catch(e){note(e.message)}});
  B(nav,'Exportera spår',()=>{try{if(!track())return;dl(new Blob([M.encodeSMF(state.project,chosen,+fmt.value)],{type:'audio/midi'}),track().name+'.mid')}catch(e){note(e.message)}});
  const commands=E('nav',null,d,'bs70tools');
  const un=B(commands,'Ångra',()=>{if(busy||recording||!undo.length)return;redo.push(copy(state.project));state.project=undo.pop();update(state);dirtyApply=true;draw()});
  const re=B(commands,'Gör om',()=>{if(busy||recording||!redo.length)return;undo.push(copy(state.project));state.project=redo.pop();update(state);dirtyApply=true;draw()});
  const tempo=input(commands,'BPM','number',state.project.tempo[0].bpm,20,400,1);const meter=select(commands,'Taktart',[[44,'4/4'],[34,'3/4'],[24,'2/4'],[68,'6/8'],[78,'7/8'],[98,'9/8'],[128,'12/8']],state.project.meter[0].beats*10+state.project.meter[0].den);
  B(commands,'Sätt tempo/taktart från markör',()=>{const t=bar*steps*step,bpm=+tempo.value,beats=Math.floor(+meter.value/10),den=+meter.value%10;mutate(()=>{state.project.tempo=state.project.tempo.filter(x=>x.tick!==t);state.project.tempo.push({tick:t,bpm});if(beats){state.project.meter=state.project.meter.filter(x=>x.tick!==t);state.project.meter.push({tick:t,beats,den})}})});
  const tempoInfo=E('small','',commands);
  const body=E('section',null,d,'bs70body');
  const detail=E('div',null,body,'bs70details'),editor=E('div',null,body,'bs70work');
  const name=input(detail,'Spårnamn','text','');name.maxLength=100;name.onchange=()=>mutate(()=>{track().name=name.value.trim()||'MIDI'});
  const inst=select(detail,'Instrument',Object.entries(inames),'piano');inst.onchange=()=>mutate(()=>{track().kind=inst.value;if(inst.value==='drums'){track().channel=9;track().notes.forEach(n=>n.ch=9)}});
  const chan=input(detail,'MIDI-kanal','number',1,1,16,1);chan.onchange=()=>mutate(()=>{let v=Math.min(16,Math.max(1,+chan.value||1))-1,t=track();t.channel=v;t.notes.forEach(n=>n.ch=v);t.events.forEach(e=>e.data[0]=(e.data[0]&240)|v)});
  const clr=input(detail,'Spårfärg','color','#9474cc');clr.onchange=()=>mutate(()=>{track().color=clr.value});
  B(detail,'Automatisk färg',()=>mutate(()=>{track().color='auto'}));
  const trackLength=input(detail,'Längd i fyrslagstakter','number',1,1,400,1);trackLength.onchange=()=>mutate(()=>{track().length=Math.round((+trackLength.value||1)*M.PPQ*4)});
  const erase=B(detail,'Ta bort spår',()=>{if(!track()||!confirm('Ta bort MIDI-spåret '+track().name+'? Ångra finns.'))return;mutate(()=>{state.project.tracks=state.project.tracks.filter(t=>t.id!==chosen);chosen=state.project.tracks[0]?.id||null;selectedNote=null})},'bs70danger');
  const settings=E('nav',null,editor,'bs70tools');
  const prev=B(settings,'‹',()=>{bar=Math.max(0,bar-1);drawGrid()});const position=E('strong','',settings);const next=B(settings,'›',()=>{bar=Math.min(399,bar+1);drawGrid()});
  const size=select(settings,'Steg',[[8,'8'],[16,'16'],[32,'32']],16);size.onchange=()=>{steps=+size.value;drawGrid()};
  const res=select(settings,'Rutnät',[[M.PPQ/2,'1/8'],[M.PPQ/4,'1/16'],[M.PPQ/8,'1/32'],[M.PPQ,'1/4']],step);res.onchange=()=>{step=+res.value;drawGrid()};
  const vel=input(settings,'Velocity','number',velocity,1,127,1);vel.onchange=()=>{velocity=Math.max(1,Math.min(127,+vel.value||96))};
  const swing=input(settings,'Swing %','number',0,0,45,1);B(settings,'Swing',()=>{if(!track())return;let from=bar*steps*step,finish=from+steps*step,amount=Math.min(.45,+swing.value/100||0);mutate(()=>{for(let n of track().notes){if(n.tick<from||n.tick>=finish)continue;const ix=Math.round((n.tick-from)/step);n.tick=from+ix*step+(ix%2?Math.round(step*amount):0)}})});
  const strength=input(settings,'Kvantisering %','number',100,0,100,1);B(settings,'Kvantisera',()=>track()&&mutate(()=>M.quantize(track(),step,Math.max(0,Math.min(1,+strength.value/100)))));
  const octaveDown=B(settings,'Oktav −',()=>{pitchHi=Math.max(23,pitchHi-12);drawGrid()});const octaveUp=B(settings,'Oktav +',()=>{pitchHi=Math.min(127,pitchHi+12);drawGrid()});
  const grid=E('div',null,editor,'bs70gridscroll');
  const noteControls=E('nav',null,editor,'bs70tools');
  const notePitch=input(noteControls,'Tonnummer','number',60,0,127,1),noteTick=input(noteControls,'Start (tick)','number',0,0,M.PPQ*4000,1),noteDur=input(noteControls,'Längd (tick)','number',step,1,M.PPQ*4000,1),noteVel=input(noteControls,'Velocity','number',96,1,127,1);
  const chooseNote=()=>track()?.notes.find(n=>n.id===selectedNote);
  const noteApply=B(noteControls,'Ändra vald not',()=>{let n=chooseNote();if(!n)return;mutate(()=>Object.assign(n,{pitch:+notePitch.value,tick:+noteTick.value,dur:+noteDur.value,vel:+noteVel.value}))});
  const noteDelete=B(noteControls,'Ta bort not',()=>{if(!chooseNote())return;mutate(()=>{track().notes=track().notes.filter(n=>n.id!==selectedNote);selectedNote=null})});
  const noteDuplicate=B(noteControls,'Duplicera not',()=>{let n=chooseNote();if(n)mutate(()=>{let c={...n,id:M.id(),tick:n.tick+n.dur};track().notes.push(c);selectedNote=c.id})});
  B(noteControls,'Transponera −1',()=>track()&&mutate(()=>track().notes.forEach(n=>n.pitch=Math.max(0,n.pitch-1))));
  B(noteControls,'Transponera +1',()=>track()&&mutate(()=>track().notes.forEach(n=>n.pitch=Math.min(127,n.pitch+1))));
  const patterns=E('section',null,editor,'bs70patterns');E('strong','Mönster & klipp',patterns);const patternName=input(patterns,'Namn','text','Pattern A');patternName.maxLength=60;
  B(patterns,'Döp aktuellt mönster',()=>track()&&mutate(()=>{let start=bar*steps*step;track().patterns=track().patterns.filter(x=>x.start!==start);track().patterns.push({name:patternName.value||'Mönster',start,steps})}));
  B(patterns,'Kopiera till nästa',()=>track()&&mutate(()=>{let t=track(),from=bar*steps*step,l=steps*step,a=t.notes.filter(n=>n.tick>=from&&n.tick<from+l);t.notes.push(...a.map(n=>({...n,id:M.id(),tick:n.tick+l})));t.length=Math.max(t.length,from+2*l);bar++}));
  B(patterns,'Rensa aktuellt mönster',()=>track()&&confirm('Rensa noter i aktuellt mönster?')&&mutate(()=>{let from=bar*steps*step;track().notes=track().notes.filter(n=>n.tick<from||n.tick>=from+steps*step)}));
  const patternText=E('small','',patterns);
  const midiPanel=E('details',null,d,'bs70sub');E('summary','MIDI-enheter och inspelning',midiPanel);
  const io=E('nav',null,midiPanel,'bs70tools'),inSel=select(io,'MIDI-ingång',[['','Ej ansluten']],''),outSel=select(io,'MIDI-utgång',[['','Ej ansluten']],''),rec=B(io,'● Spela in MIDI',()=>{if(recording)finishRec();else startRec()});
  B(io,'Anslut MIDI',async()=>{try{await tryMidi(inSel,outSel,note, midiHandler)}catch(e){note(e.message)}});
  B(io,'Panic / alla toner av',()=>{stopAll();panic();stopPreview();note('Alla toner av.')});
  E('small','Spela på ansluten klaviatur eller använd A W S E D F T G Y H U J K. Inspelning följer den interna MIDI-klockan. SysEx är avstängt.',midiPanel);
  function timeNow(){return Math.max(0,recording?relative+(performance.now()-playCapture)/1000:0)}
  function doNote(p,v,on,ch=track()?.channel??0){
   if(on)previewNote(p,true,v);else previewNote(p,false);
   if(!recording||!track())return;
   const tick=M.tickAt(state.project,timeNow()),key=ch+':'+p;
   if(on){if(down.has(key))return;down.set(key,{tick,pitch:p,vel:v,ch,id:M.id()})}
   else if(down.has(key)){let n=down.get(key);down.delete(key);n.dur=Math.max(1,tick-n.tick);track().notes.push(n);track().length=Math.max(track().length,n.tick+n.dur)}
  }
  function midiHandler(e){let [s,a,b]=e.data,ch=s&15,k=s&240;if(k===144&&b)doNote(a,b,true,ch);else if(k===128||k===144)doNote(a,0,false,ch);else if(recording&&track()&&[176,192,224,160,208].includes(k))track().events.push({tick:M.tickAt(state.project,timeNow()),data:[...e.data]})}
  function startRec(){if(!track()||busy)return;stack();recording=true;playCapture=performance.now();relative=M.secondsAt(state.project,bar*steps*step);down=new Map();rec.textContent='■ Stoppa MIDI';rec.classList.add('bs70danger');note('● MIDI-inspelning pågår – spela på MIDI-klaviaturen. Stoppa innan sparning.');setControlDisabled(true)}
  function finishRec(){if(!recording)return;const tick=M.tickAt(state.project,timeNow());for(let n of down.values())track()?.notes.push({...n,dur:Math.max(1,tick-n.tick)});down.clear();recording=false;playCapture=null;stopPreview();rec.textContent='● Spela in MIDI';rec.classList.remove('bs70danger');try{update(state);dirtyApply=true;draw();note('MIDI-inspelning stoppad. '+baseStatus())}catch(e){state.project=undo.pop();draw();note(e.message)}setControlDisabled(false)}
  const keys='awsedftgyhujk';const keyState=new Map();
  d.addEventListener('keydown',e=>{if(e.repeat||e.ctrlKey||e.altKey||e.metaKey||/INPUT|TEXTAREA|SELECT/.test(e.target.tagName)||!keys.includes((typeof e.key==='string'?e.key.toLowerCase():'')))return;const p=Math.max(0,Math.min(127,pitchHi-12+keys.indexOf((typeof e.key==='string'?e.key.toLowerCase():''))));e.preventDefault();keyState.set(e.code,p);doNote(p,velocity,true)});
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
  const audition=B(footer,'▶ Provlyssna',async()=>{if(preview){stopPreview();audition.textContent='▶ Provlyssna';return}if(busy||recording||!track())return;try{const ac=h.ctx;await ac.resume();let t=track(),part=copy(state.project),from=bar*step*steps,end=from+steps*step;let base=M.secondsAt(part,from),finish=M.secondsAt(part,end);let piece={...t,notes:t.notes.filter(n=>n.tick>=from&&n.tick<end),length:end};let rendered=M.renderTrack(part,piece),first=Math.floor(base*M.SR),last=Math.min(rendered.length,Math.ceil(finish*M.SR)+Math.floor(.1*M.SR)),data=rendered.subarray(first,last);if(!data.length)return;let buf=ac.createBuffer(1,data.length,M.SR);buf.copyToChannel(data,0);preview=ac.createBufferSource();preview.buffer=buf;let g=ac.createGain();g.gain.value=.65;preview.connect(g).connect(h.bus);const node=preview;node.onended=()=>{if(preview===node)preview=null;audition.textContent='▶ Provlyssna';g.disconnect()};node.start();audition.textContent='■ Stoppa provlyssning'}catch(e){note(e.message)}});
  const applyBtn=B(footer,'Använd i Studio',async()=>{await perform(false)},'');
  const saveBtn=B(footer,'Spara MIDI-projekt',async()=>{await perform(true)},'bs70primary');
  const freeze=B(footer,'Frys valt spår till WAV',async()=>{if(busy||recording||!track())return;busy=true;setControlDisabled(true);try{let t=track(),rs=await render({...state.project,tracks:[t]}),x=rs[0];await h.freeze(t,x.data,x.sr);note('Fryst lokal WAV-tagning. Spara tagningen i Studio eller dela den senare.')}catch(e){note(e.message)}finally{busy=false;setControlDisabled(false)}});
  B(footer,'Läs molnversion',async()=>{if(busy||recording||!confirm('Läs om molnversionen? Exportera först om du vill behålla det lokala utkastet.'))return;try{const r=await h.db().from('jump_midi70').select('revision,project').eq('owner',state.owner).eq('song_id',state.songId).maybeSingle();if(r.error)throw Error(r.error.message);state.project=r.data?M.normalize(r.data.project):M.blank(...h.tempo());state.rev=Number(r.data?.revision||0);state.dirty=false;state.cloud=true;state.conflict=false;localPut(state);chosen=state.project.tracks[0]?.id;selectedNote=null;dirtyApply=true;draw();note(baseStatus())}catch(e){note(e.message)}});
  function setControlDisabled(v){for(const x of d.querySelectorAll('button,input,select'))if(x!==rec&&x!==close&&x!==audition)x.disabled=v;rec.disabled=busy;close.disabled=busy||recording}
  async function perform(cloud){if(busy||recording)return;busy=true;setControlDisabled(true);let msg='';try{await apply(state);dirtyApply=false;msg='Tillämpat i Studio.';if(cloud){try{msg=await save(state)}catch(e){msg='Tillämpat. '+(state.localOk?'Utkast sparat lokalt. ':'Utkast endast i minnet. ')+e.message}}note(msg)}catch(e){note(e.message)}finally{busy=false;setControlDisabled(false);draw(false)}}
  async function finishClose(){if(busy||recording)return;if(state.dirty&&!state.localOk&&!confirm('Utkastet är endast i minnet. Öppna export/sparning först om du vill behålla det. Stäng ändå?'))return;if(dirtyApply){busy=true;setControlDisabled(true);try{await apply(state)}catch(e){note(e.message);busy=false;setControlDisabled(false);return}busy=false}d.close()}
  function drawGrid(){const t=track();grid.replaceChildren();if(!t){E('p','Lägg till ett MIDI-spår eller importera en fil.',grid);return}
   const start=bar*steps*step,finish=start+steps*step;position.textContent='Sida '+(bar+1)+' · slag '+(start/M.PPQ+1);prev.disabled=bar===0;const pat=t.patterns.find(p=>p.start===start);patternText.textContent=pat?'Mönster: '+pat.name:'Mönster: '+(bar+1);
   const inner=E('div',null,grid,'bs70grid');inner.style.setProperty('--steps',steps);const dr=t.kind==='drums';let rows=dr?M.DRUMS.map(([n,v])=>({label:n,n:v})):Array.from({length:24},(_,i)=>({label:noteName(pitchHi-i),n:pitchHi-i})).filter(x=>x.n>=0);
   E('span',dr?'Trumljud':'Ton',inner,'bs70key');for(let c=0;c<steps;c++)E('span',String(c+1),inner,'bs70index');
   for(let r of rows){let nkey=B(inner,r.label,()=>tapNote(r.n,velocity),'bs70key');nkey.title='Provton';for(let c=0;c<steps;c++){let tick=start+c*step,n=t.notes.find(n=>n.pitch===r.n&&n.tick<=tick&&n.tick+n.dur>tick)||t.notes.find(n=>n.pitch===r.n&&n.tick>=tick&&n.tick<tick+step);let cell=B(inner,'',()=>{if(recording||busy)return;if(n){if(dr){mutate(()=>{t.notes=t.notes.filter(x=>x.id!==n.id);selectedNote=null})}else{selectedNote=n.id;tapNote(n.pitch,n.vel);drawGrid()}}else{mutate(()=>{let x={id:M.id(),tick,dur:step,pitch:r.n,vel:velocity,ch:t.channel};t.notes.push(x);t.length=Math.max(t.length,tick+step);selectedNote=x.id});if(!dr)tapNote(r.n,velocity)}},'bs70cell');
    cell.setAttribute('aria-label',r.label+' steg '+(c+1)+(n?' · aktiv':' · tom'));cell.setAttribute('aria-pressed',String(!!n));if(c%4===0)cell.classList.add('bs70beat');if(n){cell.classList.add('bs70on');cell.style.setProperty('--note',t.color==='auto'?(dr?'#caa55f':'#9d87dc'):t.color);if(n.id===selectedNote)cell.classList.add('bs70selected');cell.title='Ton '+n.pitch+', velocity '+n.vel+', längd '+n.dur+' tick';if(!dr){cell.draggable=true;cell.ondragstart=e=>{e.dataTransfer.setData('text/plain',n.id);e.dataTransfer.effectAllowed='move'}}}
    cell.ondragover=e=>{if(!dr){e.preventDefault();e.dataTransfer.dropEffect='move'}};cell.ondrop=e=>{e.preventDefault();const nn=t.notes.find(x=>x.id===e.dataTransfer.getData('text/plain'));if(nn)mutate(()=>{nn.tick=tick;nn.pitch=r.n;selectedNote=nn.id})}
   }}
   let n=chooseNote();noteControls.hidden=dr;noteApply.disabled=noteDelete.disabled=noteDuplicate.disabled=!n;if(n){notePitch.value=n.pitch;noteTick.value=n.tick;noteDur.value=n.dur;noteVel.value=n.vel}
  }
  function draw(statusUpdate=true){const t=track();pick.replaceChildren(...state.project.tracks.map(x=>new Option(x.name,x.id,false,x.id===chosen)));if(!t&&state.project.tracks.length){chosen=state.project.tracks[0].id;return draw(statusUpdate)}
   pick.onchange=()=>{chosen=pick.value;selectedNote=null;bar=0;draw()};body.hidden=!t;if(t){name.value=t.name;inst.value=t.kind;chan.value=t.channel+1;clr.value=t.color==='auto'?'#9474cc':t.color;trackLength.value=Math.max(1,Math.ceil(t.length/(M.PPQ*4)));octaveDown.hidden=octaveUp.hidden=t.kind==='drums';drawGrid()}else grid.replaceChildren();
   tempoInfo.textContent=state.project.tempo.length+' tempopunkt(er) · '+state.project.meter.length+' taktartspunkt(er)';un.disabled=!undo.length;re.disabled=!redo.length;freeze.disabled=!t||t.kind==='external';saveBtn.disabled=false;if(statusUpdate)note(baseStatus())
  }
  d.addEventListener('cancel',e=>{e.preventDefault();finishClose()});
  d.addEventListener('close',()=>{if(recording)finishRec();stopPreview();keyState.clear();if(inport)inport.onmidimessage=null;if(access)access.onstatechange=null;openDialog=null;d.remove()},{once:true});
  draw();d.showModal();
 }
 async function pluginFetch(path,body,code,timeout=10000){const blob=body instanceof Blob;let r=await fetch('http://127.0.0.1:47617'+path,{method:'POST',headers:{'Content-Type':blob?'audio/wav':'application/json','X-Bandstudio-Code':code},body:blob?body:JSON.stringify(body),credentials:'omit',cache:'no-store',redirect:'error',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(timeout)});if(!r.ok){let msg;try{msg=(await r.json()).error}catch{}throw Error(msg||'Pluginvärden svarade '+r.status)}return r}
 return {load,prepare:song=>accountSong(song)?get(song):Promise.resolve(null),open,chooseNew,schedule,stopAll,forget(){cancelRender();stopAll();stopPreview();caches.clear();active=null;connectionCode='';if(inport)inport.onmidimessage=null;inport=outport=access=null},editButton(t,head){if(!t.midi7)return;B(head,'MIDI',()=>open(null,t.midi7.id),'bs70trackedit')},hasLocal(song){return !!(song?.uid41&&localGet(song)?.pending)}}
}
root.BandstudioStudio70={create};
})(globalThis);
