/* Note-editing operations for Bandstudio. No changes to the stored MIDI schema. */
(function(root,factory){const v=factory(typeof module==='object'&&module.exports?require('./midi-core70.js'):root.BS70);if(typeof module==='object'&&module.exports)module.exports=v;else root.BS70Edit=v})(globalThis,M=>{
'use strict';
const clamp=(v,l,h)=>Math.max(l,Math.min(h,v));
const selected=(t,ids)=>t.notes.filter(n=>ids.has(n.id));
const snap=(v,step)=>Math.round(v/step)*step;
function bounds(notes,step){if(!notes.length)return null;const start=Math.floor(Math.min(...notes.map(n=>n.tick))/step)*step,end=Math.ceil(Math.max(...notes.map(n=>n.tick+n.dur))/step)*step;return {start,end:Math.max(start+step,end)}}
function clipboard(notes,start,trackId){return notes.length?{notes:notes.map(n=>({...n,tick:n.tick-start})),start,trackId}:null}
function paste(t,clip,at){if(!clip?.notes.length)return [];if(t.notes.length+clip.notes.length>M.MAX_NOTES)throw Error('För många noter.');const ns=clip.notes.map(n=>({...n,id:M.id(),tick:Math.max(0,at+n.tick),ch:clip.trackId===t.id?n.ch:t.channel}));t.notes.push(...ns);t.length=Math.max(t.length,...ns.map(n=>n.tick+n.dur));return ns.map(n=>n.id)}
function shift(notes,delta,pitch){if(!notes.length)return;delta=Math.max(delta,-Math.min(...notes.map(n=>n.tick)));pitch=clamp(pitch,-Math.min(...notes.map(n=>n.pitch)),127-Math.max(...notes.map(n=>n.pitch)));for(const n of notes){n.tick+=delta;n.pitch+=pitch}}
function resize(notes,delta){if(!notes.length)return;delta=Math.max(delta,1-Math.min(...notes.map(n=>n.dur)));for(const n of notes)n.dur+=delta}
function extend(t){t.length=M.trackEnd(t)}
function repeat(t,from,end,copies){const source=t.notes.filter(n=>n.tick>=from&&n.tick<end),clip=clipboard(source,from,t.id);let ids=[];if(end<=from||!clip)return ids;for(let i=1;i<=clamp(Math.floor(copies),1,64);i++)ids.push(...paste(t,clip,from+i*(end-from)));return ids}
function slice(p,t,from,end){const map=a=>[{...a.filter(x=>x.tick<=from).at(-1),tick:0},...a.filter(x=>x.tick>from&&x.tick<end).map(x=>({...x,tick:x.tick-from}))];const notes=t.notes.filter(n=>n.tick<end&&n.tick+n.dur>from).map(n=>({...n,tick:Math.max(0,n.tick-from),dur:Math.min(end,n.tick+n.dur)-Math.max(from,n.tick)}));const prev=new Map();for(const e of t.events){if(e.tick>=from)break;const k=e.data[0]&240;prev.set(e.data[0]+':'+(k===176||k===160?e.data[1]:0),{...e,tick:0})}return {...p,tempo:map(p.tempo),meter:map(p.meter),tracks:[{...t,notes,events:[...prev.values(),...t.events.filter(e=>e.tick>=from&&e.tick<end).map(e=>({...e,tick:e.tick-from}))],length:end-from}]}}
// A Studio sequence covers the complete content of the MIDI track, with its trailing rest.
function sequenceBounds(t){const starts=[...t.notes.map(n=>n.tick),...t.events.map(e=>e.tick)];const start=starts.length?Math.floor(Math.min(...starts)/M.PPQ)*M.PPQ:0;const end=Math.max(start+M.PPQ,Math.ceil(M.trackEnd(t)/M.PPQ)*M.PPQ);return {start,end}}
function sequence(project,id,action,value){
 const p=structuredClone(project),t=p.tracks.find(x=>x.id===id);if(!t)throw Error('MIDI-spåret finns inte längre.');
 const r=sequenceBounds(t),span=r.end-r.start,copyNotes=t.notes.slice(),copyEvents=t.events.slice(),copyPatterns=t.patterns.slice();
 if(!copyNotes.length&&!copyEvents.length)throw Error('Sekvensen saknar noter eller MIDI-händelser.');
 if(action==='move'){
  const dest=Math.max(0,snap(value,M.PPQ)),delta=dest-r.start;
  for(const a of [t.notes,t.events,t.patterns])for(const x of a){if('tick' in x)x.tick+=delta;else x.start=Math.max(0,x.start+delta)}
  t.length=Math.max(M.PPQ,r.end+delta);
 }else{
  const repeat=action==='repeat';if(!repeat&&action!=='copy')throw Error('Okänd sekvensåtgärd.');
  const count=repeat?Math.max(1,Math.min(64,Math.floor(value))):1;
  const dest=repeat?r.end:Math.max(0,snap(value,M.PPQ));
  if((copyNotes.length+copyEvents.length)*(count+1)>M.MAX_NOTES)throw Error('För många MIDI-händelser.');
  for(let i=0;i<count;i++){
   const delta=dest+i*span-r.start;
   t.notes.push(...copyNotes.map(n=>({...n,id:M.id(),tick:n.tick+delta})));
   t.events.push(...copyEvents.map(e=>({...e,tick:e.tick+delta})));
   t.patterns.push(...copyPatterns.map(x=>({...x,start:Math.max(0,x.start+delta)})).slice(0,Math.max(0,64-t.patterns.length)));
  }
  t.length=Math.max(t.length,dest+count*span);
 }
 if(t.length>M.PPQ*4000||t.notes.some(n=>n.tick+n.dur>M.PPQ*4000)||t.events.some(e=>e.tick>M.PPQ*4000))throw Error('Sekvensen är för lång.');
 return M.normalize(p);
}
return {selected,snap,bounds,clipboard,paste,shift,resize,extend,repeat,slice,sequenceBounds,sequence};
});
