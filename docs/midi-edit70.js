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
return {selected,snap,bounds,clipboard,paste,shift,resize,extend,repeat,slice};
});
