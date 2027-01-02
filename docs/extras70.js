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
 function markers(){const s=h.song();if(!s||h.locked())return;const d=dialog('Låtmarkörer');if(!d)return;E('p','Markera exempelvis intro, vers eller solo. Markörerna sparas med låten.',d);let field=E('input',null,d);field.placeholder='Namn på markör';field.maxLength=80;field.setAttribute('aria-label','Namn på markör');let row=E('div',null,d);row.className='bs70row';let status=E('p','',d),list=E('div',null,d);
 const draw=()=>{list.replaceChildren();let ms=Array.isArray(s.markers70)?s.markers70:[];for(const m of ms.filter(x=>x&&Number.isFinite(x.time)).sort((a,b)=>a.time-b.time)){const r=E('div',null,list);r.className='bs70row';B(r,Math.floor(m.time/60)+':'+String(Math.floor(m.time)%60).padStart(2,'0')+' · '+m.name,()=>{if(s===h.song()){h.seek(m.time);d.close()}});B(r,'Ta bort',()=>{if(s!==h.song()||h.locked())return;s.markers70=ms.filter(x=>x!==m);h.persist();draw()})}};
 B(row,'Markera aktuell position',()=>{if(s!==h.song()||h.locked())return;const t=Math.max(0,h.now());if(!Number.isFinite(t))return;let a=Array.isArray(s.markers70)?s.markers70:[];if(a.length>=100){status.textContent='Max 100 markörer per låt.';return}s.markers70=[...a,{name:field.value.trim()||'Markör '+(a.length+1),time:t}];h.persist();field.value='';draw()});draw()}
 function clear(){h.clearCache()}
 function cached(){return null}
 async function preload(){
  let d=dialog('Förbered spelkö');if(!d)return;
  E('p','Samma tillfälliga ljudcache används automatiskt och manuellt. Dator: 96 MiB; mobil: 24 MiB. Förberedelsen kan bli delvis klar. Internet behövs fortfarande.',d);
  let status=E('p','',d);status.setAttribute('role','status');
  const show=()=>{const x=h.cacheStats();status.textContent=x.files+' filer · '+(x.bytes/1048576).toFixed(1)+' MiB i minnet'};
  let token=0;B(d,'Rensa förladdning',()=>{token++;clear();show()});let start=B(d,'Förbered kön',async()=>{if(start.disabled)return;let account=h.uid(),t=++token;start.disabled=true;try{for(const v of h.queue()){if(token!==t||account!==h.uid()||!d.open)break;const state=await h.prepare(v,()=>token===t&&account===h.uid()&&d.open);status.textContent=(v.title||'Låt')+' · '+state;if(state==='Väntar')break}if(token===t)show()}finally{start.disabled=false}});show();
 }
 function playerTools(){const d=dialog('Låtverktyg');if(!d)return;const choose=fn=>{d.close();fn()};B(d,'Låtmarkörer',()=>choose(markers));B(d,'Transponera ackord',()=>choose(transpose));B(d,'Förbered spelkö',()=>choose(preload));B(d,document.body.classList.contains('bs70stage')?'Avsluta fokuserat scenläge':'Fokuserat scenläge',()=>{document.body.classList.toggle('bs70stage');d.close()});}
 return {shift,transposeChord,transpose,markers,preload,cached,clear,playerTools}
}
root.BandstudioExtras70={create}
})(globalThis);
