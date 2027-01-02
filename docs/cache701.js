(function(root){
'use strict';
/* Session-only, bounded LRU. Each result is bound to account + song revision + path. */
function create(limit=96*1048576){
 let owner='', epoch=0, entries=new Map(), bytes=0, running=false;
 const key=(signature,path)=>JSON.stringify([signature,path]);
 function clear(){epoch++;entries.clear();bytes=0;owner=''}
 function use(account){if(owner!==account){clear();owner=account}}
 function get(account,signature,path){if(!account||owner!==account)return null;const k=key(signature,path),v=entries.get(k);if(v){entries.delete(k);entries.set(k,v)}return v||null}
 function forget(account,signature,path){if(owner!==account)return;const k=key(signature,path),v=entries.get(k);if(v){bytes-=v.bytes;entries.delete(k)}}
 function count(account,signature,paths){return paths.filter(p=>get(account,signature,p)).length}
 async function prepare({account,signature,paths,download,decode,allowed=()=>true,budget=limit}){
  if(!account||!allowed()||running)return 'Väntar';
  use(account);const token=epoch;running=true;
  const valid=()=>token===epoch&&owner===account&&allowed();
  const cap=Math.min(limit,budget);
  try{
   for(const path of paths){
    if(!valid())return 'Väntar';
    if(get(account,signature,path))continue;
    const r=await download(path);if(!valid())return 'Väntar';
    if(r.error||!r.data?.size)continue;
    const data=r.data;if(data.size>cap)continue;
    let buf=null,size=data.size;
    if(decode&&data.size<cap/4){try{const b=await decode(data);if(!valid())return 'Väntar';const n=b.length*b.numberOfChannels*4;if(Number.isFinite(n)&&n+size<=cap/2){buf=b;size+=n}}catch{}}
    if(!valid())return 'Väntar';
    while(bytes+size>cap&&entries.size){const oldest=entries.keys().next().value;bytes-=entries.get(oldest).bytes;entries.delete(oldest)}
    if(bytes+size<=cap){entries.set(key(signature,path),{data,buf,bytes:size});bytes+=size}
   }
   const n=count(account,signature,paths);
   return n===paths.length?'Förberedd':n?'Delvis förberedd':'Laddas vid behov';
  }catch{return 'Laddas vid behov'}finally{running=false}
 }
 return {get,forget,count,prepare,clear,stats:()=>({files:entries.size,bytes,running})};
}
root.BandstudioCache701={create};if(typeof module!=='undefined')module.exports={create};
})(globalThis);
