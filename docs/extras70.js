(function(root){
'use strict';
const E=(tag,text,p)=>{const e=document.createElement(tag);if(text!=null)e.textContent=text;if(p)p.append(e);return e};
const B=(p,text,fn)=>{const b=E('button',text,p);b.type='button';b.onclick=fn;return b};
function create(h){
 const shifts=new Map(),pitch=['C','C#','D','D#','E','F','F#','G','G#','A','A#','B'],flat=['C','Db','D','Eb','E','F','Gb','G','Ab','A','Bb','B'];
 function shift(s){return shifts.get(s)||0}
 function transposeChord(c,s){const off=shift(s);if(!off)return c;return c.replace(/(^|\/)([A-GH])([#♯b♭]?)/g,(_,p,n,a)=>{let i={C:0,D:2,E:4,F:5,G:7,A:9,B:11,H:11}[n]+(a==='#'||a==='♯'?1:a==='b'||a==='♭'?-1:0);return p+((a==='b'||a==='♭')?flat:pitch)[(i+off+24)%12]})}
 function dialog(title){const existing=document.querySelector('dialog.bs70extra[open]');if(existing)return null;const d=E('dialog',null,document.body);d.className='bs70dialog bs70extra';const top=E('header',null,d);E('h2',title,top);B(top,'Stäng',()=>d.close());d.addEventListener('close',()=>d.remove(),{once:true});d.showModal();return d}
 function transpose(){const s=h.song();if(!s)return;const d=dialog('Transponera ackordvisning');if(!d)return;E('p','Ändrar endast ackordtexten. Ljudet behåller sin tonart.',d);const out=E('output','',d);const change=n=>{shifts.set(s,Math.max(-12,Math.min(12,n)));out.textContent=(shift(s)>0?'+':'')+shift(s)+' halvtoner';h.refresh()};const row=E('div',null,d);row.className='bs70row';B(row,'−',()=>change(shift(s)-1));row.append(out);B(row,'+',()=>change(shift(s)+1));B(row,'Original',()=>change(0));change(shift(s))}
 function markers(){
 const s=h.song();if(!s||h.locked())return;const key=h.markerSource();if(!key){h.notice('Välj YouTube eller ljudfiler först.');return}
 const other=h.otherMarkerSource(key), d=dialog('Låtmarkörer · '+(key.startsWith('audio-')?'Ljudfiler':'YouTube'));if(!d)return;
 const clone=a=>JSON.parse(JSON.stringify(a||[]));const valid=()=>s===h.song()&&!h.locked()&&key===h.markerSource();
 const get=k=>Array.isArray(s.markers706?.[k])?s.markers706[k]:[];
 let undo=null;const field=E('input',null,d);field.placeholder='Namn på markör';field.maxLength=80;
 const row=E('div',null,d);row.className='bs70row';const status=E('p','',d),list=E('div',null,d);
 function commit(a){if(!valid())return;undo=clone(s.markers706||{});s.markers706??={};s.markers706[key]=clone(a);h.persist();draw()}
 function draw(){list.replaceChildren();for(const m of get(key).slice().sort((a,b)=>a.time-b.time)){const r=E('div',null,list);r.className='bs70row';B(r,Math.floor(m.time/60)+':'+String(Math.floor(m.time)%60).padStart(2,'0')+' · '+m.name,()=>{if(valid()){h.seek(m.time);d.close()}});B(r,'Ta bort',()=>commit(get(key).filter(x=>x!==m)))}}
 B(row,'Markera aktuell position',()=>{const time=h.now();if(valid()&&Number.isFinite(time)&&time>=0&&get(key).length<100){commit([...get(key),{name:field.value.trim()||'Markör '+(get(key).length+1),time}]);field.value=''}});
 const offer=(label,items)=>{if(!items.length)return;B(d,label+' ('+items.length+')',()=>{if(!valid())return;if(get(key).length&&!confirm('Ersätta aktuella markörer?'))return;commit(items)})};
 offer('Använd förslag från annan källa',get(other));offer('Importera äldre gemensamma markörer',Array.isArray(s.markers70)?s.markers70:[]);
 B(d,'Rensa aktuell källa',()=>{if(valid()&&confirm('Rensa markörer för aktuell källa?'))commit([])});
 B(d,'Förskjut markörer',()=>{if(!valid())return;const raw=prompt('Förskjutning i sekunder (negativ eller positiv)','0');if(raw===null||!raw.trim())return;const n=Number(raw.replace(',','.'));if(Number.isFinite(n))commit(get(key).map(m=>({...m,time:Math.max(0,m.time+n)})))});
 B(d,'Ångra senaste ändring',()=>{if(valid()&&undo){s.markers706=undo;undo=null;h.persist();draw()}});draw();
 }
 function clear(){h.prefetch?.()?.clear()}
 function cached(){return null}
 function preload(){
  const d=dialog('Förbered nästa låt');if(!d)return;
  const engine=h.prefetch?.();
  E('p','Valfri förbuffring av nästa ljudlåt i spelkön på datorn. Ljud hämtas annars direkt när låten öppnas. Endast aktuell session, inget sparas på disk.',d);
  if(!engine||h.mobile?.()){E('p','Förbuffring är inte tillgänglig i denna vy. Ordinarie ljudladdning används.',d);return}
  const label=E('label',null,d),toggle=E('input',null,label);toggle.type='checkbox';toggle.checked=engine.status().enabled;label.append(' Förbuffra nästa låt automatiskt');
  const status=E('p',null,d);status.setAttribute('role','status');
  const update=()=>{const a=engine.status();status.textContent=a.state+(a.label?' · '+a.label:'')+(a.bytes?' · '+(a.bytes/1048576).toFixed(1)+' MiB':'')};
  toggle.onchange=()=>{engine.setEnabled(toggle.checked);update();engine.tick().catch(()=>{})};
  B(d,'Rensa och stäng av',()=>{engine.clear();toggle.checked=false;update()});
  const timer=setInterval(update,500);d.addEventListener('close',()=>clearInterval(timer),{once:true});update();
 }
 function playerTools(){const d=dialog('Låtverktyg');if(!d)return;const choose=fn=>{d.close();fn()};B(d,'Låtmarkörer',()=>choose(markers));B(d,'Transponera ackord',()=>choose(transpose));if(!h.mobile?.())B(d,'Förbered nästa låt',()=>choose(preload));B(d,document.body.classList.contains('bs70stage')?'Avsluta fokuserat scenläge':'Fokuserat scenläge',()=>{document.body.classList.toggle('bs70stage');d.close()});}
 return {shift,transposeChord,transpose,markers,preload,cached,clear,playerTools}
}
root.BandstudioExtras70={create}
})(globalThis);
