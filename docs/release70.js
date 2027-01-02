(function(root){
'use strict';
function create(h){
 const p=h.root;const E=(tag,t,par=p)=>{let e=document.createElement(tag);if(t!=null)e.textContent=t;par.append(e);return e};
 const B=(t,fn,par=p)=>{let e=E('button',t,par);e.type='button';e.onclick=fn;return e};
 E('p','Stable och Beta publiceras separat. Ladda upp ett granskat versionspaket och välj därefter Publicera. Åtgärderna kräver serverbehörighet.');
 const info=E('p','');info.setAttribute('role','status');const area=E('div','');area.className='bs70panel';const row=E('div',null,area);row.className='bs70row';
 const channel=E('select',null,row);channel.setAttribute('aria-label','Kanal');channel.append(new Option('Stabil','stable'),new Option('Beta','beta'));
 const version=E('input',null,row);version.type='text';version.autocomplete='off';version.spellcheck=false;version.value=h.version;version.placeholder=h.version;version.setAttribute('aria-label','Version');
 const file=E('input',null,area);file.type='file';file.accept='.zip,application/zip';file.setAttribute('aria-label','Versionspaket ZIP');
 const controls=E('div',null,area);controls.className='bs70row';
 let pending=false,unlocked=false;
 const list=E('div','');const history=E('div','');
 const valid=()=>channel.value==='beta'?/^\d+\.\d+\.\d+-beta\.\d+$/.test(version.value):/^\d+\.\d+\.\d+$/.test(version.value);
 function state(){area.hidden=!unlocked;for(const el of area.querySelectorAll('button,input,select'))el.disabled=pending}
 async function invoke(action,extra={}){if(!h.admin())throw Error('Aktivera adminläge igen.');let form=new FormData();form.append('action',action);for(const [k,v] of Object.entries(extra))form.append(k,v);let r=await h.db().functions.invoke('bandstudio-release70',{body:form});if(r.error)throw Error(r.error.message+' – kontrollera behörighet och Edge Function.');if(r.data?.error)throw Error(r.data.error);return r.data}
 async function work(fn){if(pending)return;pending=true;state();try{await fn()}catch(e){info.textContent=e.message}finally{pending=false;state()}}
 async function refresh(){if(!h.admin())return;try{let r=await h.db().rpc('jump_release_access70');if(r.error)throw Error(r.error.message);unlocked=!!r.data;state();info.textContent=unlocked?'Publicering upplåst.':'Lås upp publicering för att läsa katalogen.';if(unlocked)await catalog()}catch(e){unlocked=false;state();info.textContent='Installera SQL 7.0 och kontrollera serverkonfiguration. '+e.message}}
 const unlock=B('Lås upp publicering · 10 min',()=>work(async()=>{if(!h.admin())return;let r=await h.db().rpc('jump_release_unlock70',{turn_on:true});if(r.error)throw Error(r.error.message);await refresh()}));
 B('Lås publicering',()=>work(async()=>{const r=await h.db().rpc('jump_release_unlock70',{turn_on:false});if(r.error)throw Error(r.error.message);unlocked=false;state();list.replaceChildren();history.replaceChildren();info.textContent='Publicering låst.'}));
 channel.onchange=()=>{version.value=channel.value==='beta'?(h.version.includes('-beta.')?h.version:h.version+'-beta.1'):h.version.split('-')[0]};
 B('Ladda upp paket',()=>work(async()=>{if(!valid())throw Error('Kontrollera versionsnumret för vald kanal.');if(!file.files[0])throw Error('Välj ett ZIP-paket.');info.textContent='Laddar upp paket…';await invoke('stage',{channel:channel.value,version:version.value,package:file.files[0]});info.textContent='Paket uppladdat. Inte publicerat ännu.';file.value='';await catalog()}),controls);
 B('Publicera vald version',()=>work(async()=>{if(!valid())throw Error('Kontrollera versionen.');if(!confirm('Starta publicering av '+version.value+' i '+channel.options[channel.selectedIndex].text+'?'))return;await invoke('publish',{channel:channel.value,version:version.value});info.textContent='Publiceringsjobb begärt. Kontrollera status innan du använder versionen.';await catalog()}),controls);
 B('Uppdatera status',()=>work(catalog),controls);
 async function catalog(){const data=await invoke('catalog');list.replaceChildren();E('h4','Tillgängliga paket',list);for(const item of data.releases||[]){const r=E('div',null,list);r.className='bs70row';E('span',item.channel+' · '+item.version,r);B('Välj',()=>{channel.value=item.channel;version.value=item.version},r)}history.replaceChildren();E('h4','Senaste publiceringsjobb',history);for(const job of data.jobs||[]){const a=E('a',job.name+' · '+job.status+(job.conclusion?' / '+job.conclusion:''),history);a.href=job.url;a.target='_blank';a.rel='noopener noreferrer';E('div',null,history)}}
 state();return {refresh,lock(){unlocked=false;state();list.replaceChildren();history.replaceChildren()}}
}
root.BandstudioRelease70={create}
})(globalThis);
