(function(root){
'use strict';
// Optional, session-only prefetch. Never required for foreground audio loading.
function create(h,{maxBytes=48*1024*1024,maxFiles=12,ttl=180000,clock=Date.now}={}){
 let enabled=false,owner=null,target=null,stamp=0,bytes=0,cache=new Map(),attempted=new Set(),revision=0,inflight=false,state='Av',label='';
 const validPath=p=>typeof p==='string'&&p.trim()&&p.length<2048;
 function reset(){revision++;target=null;stamp=0;bytes=0;cache.clear();attempted.clear();label='';state=enabled?'Väntar':'Av'}
 function expire(){if(target&&clock()-stamp>=ttl)reset()}
 function clear(){enabled=false;reset();owner=null}
 function setEnabled(v){enabled=!!v;reset();owner=h.owner()||null}
 function take(who,song,path){
  expire();
  if(!enabled||!who||who!==owner||!song||song!==target||clock()-stamp>=ttl||!validPath(path))return null;
  const data=cache.get(path);if(!data)return null;
  // Consume on use; a foreground failure always falls back to Storage.
  cache.delete(path);bytes-=data.size;return data;
 }
 async function tick(){
  const who=h.owner()||null;
  if(who!==owner){clear();owner=who;return}
  expire();
  if(!enabled||!who||h.blocked()||inflight)return;
  const next=h.next();
  if(!next?.id||!next.paths?.length){if(target)reset();state='Ingen nästa ljudlåt';return}
  const paths=[...new Set(next.paths.filter(validPath))].slice(0,maxFiles);
  if(target!==next.id||clock()-stamp>=ttl){reset();target=next.id;stamp=clock();label=String(next.label||'Nästa låt')}
  const path=paths.find(p=>!attempted.has(p));
  if(!path||bytes>=maxBytes){state=cache.size?'Förberedd ('+cache.size+' filer)':'Ingen fil förberedd';return}
  attempted.add(path);const token=revision;state='Förbereder';inflight=true;
  try{
   const result=await h.download(path);
   expire();
   if(token!==revision||!enabled||h.owner()!==who||h.next()?.id!==next.id)return;
   const data=result?.data;
   if(!result.error&&data&&typeof data.arrayBuffer==='function'&&Number.isFinite(data.size)&&data.size>0&&data.size<=maxBytes-bytes){cache.set(path,data);bytes+=data.size}
  }catch{}finally{inflight=false;if(token===revision)state=cache.size?'Förberedd ('+cache.size+' filer)':'Väntar'}
 }
 function status(){expire();return {enabled,state,label,files:cache.size,bytes}}
 return {take,tick,clear,setEnabled,status};
}
root.BandstudioPrefetch704={create};
if(typeof module!=='undefined')module.exports={create};
})(globalThis);
