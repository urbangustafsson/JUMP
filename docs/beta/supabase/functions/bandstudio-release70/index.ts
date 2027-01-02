// Server-only GitHub token. The frontend receives neither the token nor arbitrary API access.
import {createClient} from 'npm:@supabase/supabase-js@2';
const env=(k:string)=>Deno.env.get(k)||'';
const origin=env('BANDSTUDIO_ORIGIN')||'https://urbangustafsson.github.io';
const cors={'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Headers':'authorization, apikey, x-client-info, content-type','Access-Control-Allow-Methods':'POST, OPTIONS','Vary':'Origin','Cache-Control':'no-store'};
const reply=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers:{...cors,'Content-Type':'application/json'}});
const maxSize=18*1024*1024;
const prefix='bandstudio-';
function valid(channel:string,version:string){return channel==='beta'?/^\d{1,4}\.\d{1,4}\.\d{1,4}-beta\.\d{1,4}$/.test(version):channel==='stable'&&/^\d{1,4}\.\d{1,4}\.\d{1,4}$/.test(version)}
function releaseTag(channel:string,version:string){return prefix+channel+'-'+version}
Deno.serve(async(req)=>{
 if(req.headers.get('origin')!==origin)return reply({error:'Origin not allowed'},403);
 if(req.method==='OPTIONS')return new Response(null,{status:204,headers:cors});
 if(req.method!=='POST')return reply({error:'Method not allowed'},405);
 let actor='',channel='',version='',logClient:any;
 try{
  const supabase=env('SUPABASE_URL'),anon=env('SUPABASE_ANON_KEY')||env('SUPABASE_PUBLISHABLE_KEY'),service=env('SUPABASE_SERVICE_ROLE_KEY');
  const repo=env('BANDSTUDIO_GITHUB_REPO'),token=env('BANDSTUDIO_GITHUB_TOKEN'),ref=env('BANDSTUDIO_GITHUB_REF')||'main';
  if(!supabase||!anon||!service||!token||!/^[-\w.]+\/[-\w.]+$/.test(repo)||!/^[-\w./]+$/.test(ref))return reply({error:'Versionsservern är inte konfigurerad.'},503);
  const auth=req.headers.get('authorization')||'';if(!auth.startsWith('Bearer '))return reply({error:'Logga in.'},401);
  const user=createClient(supabase,anon,{global:{headers:{Authorization:auth}},auth:{persistSession:false}});
  const u=await user.auth.getUser();if(u.error||!u.data.user)return reply({error:'Ogiltig session.'},401);
  actor=u.data.user.id;
  const allowed=await user.rpc('jump_release_access70');if(allowed.error||allowed.data!==true)return reply({error:'Aktivt upplåst adminläge krävs.'},403);
  logClient=createClient(supabase,service,{auth:{persistSession:false}});
  if(Number(req.headers.get('content-length')||0)>maxSize+2*1024*1024)return reply({error:'Versionspaketet är för stort.'},413);
  const form=await req.formData(),action=String(form.get('action')||'');
  channel=String(form.get('channel')||'');version=String(form.get('version')||'');
  const releaseBase='https://api.github.com/repos/'+repo;
  const headers={'Authorization':'Bearer '+token,'Accept':'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28'};
  async function github(path:string,method='GET',body?:unknown){
   const response=await fetch(releaseBase+path,{method,headers:{...headers,...(body===undefined?{}:{'Content-Type':'application/json'})},body:body===undefined?undefined:JSON.stringify(body),redirect:'error',signal:AbortSignal.timeout(35000)});
   if(!response.ok)throw Error('GitHub svarade HTTP '+response.status+'. Kontrollera konfigurationen och att versionspaketet finns.');
   return response.status===204?null:await response.json();
  }
  async function audit(stage:string,detail:string){
   const r=await logClient.from('jump_release_log70').insert({actor,stage,channel,version,detail:detail.slice(0,200)});if(r.error)console.error('Release audit write failed',r.error.code);
  }
  if(action==='catalog'){
   const releases=await github('/releases?per_page=100');
   const jobs=await github('/actions/workflows/bandstudio-release70.yml/runs?per_page=10');
   return reply({releases:releases.flatMap((r:any)=>{const m=String(r.tag_name).match(/^bandstudio-(beta|stable)-(.+)$/);return m&&valid(m[1],m[2])&&r.assets?.some((a:any)=>a.name==='bandstudio-package.zip')?[{channel:m[1],version:m[2]}]:[]}),jobs:jobs.workflow_runs.map((r:any)=>({name:r.display_title||r.name,status:r.status,conclusion:r.conclusion,url:r.html_url}))});
  }
  if(!valid(channel,version))return reply({error:'Ogiltigt versionsnummer eller kanal.'},400);
  const tag=releaseTag(channel,version);
  if(action==='stage'){
   const file=form.get('package');if(!(file instanceof File)||file.size<22||file.size>maxSize||!file.name.toLowerCase().endsWith('.zip'))return reply({error:'Välj ZIP-paket, max 18 MiB.'},400);
   const payload=await file.arrayBuffer();const b=new Uint8Array(payload);if(b[0]!==80||b[1]!==75||b[2]!==3||b[3]!==4)return reply({error:'Inte en ZIP-fil.'},400);
   const sha=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',payload)),x=>x.toString(16).padStart(2,'0')).join('');
   // Never replace a released asset: a corrected build needs a new version.
   const r=await github('/releases','POST',{tag_name:tag,target_commitish:ref,name:'Bandstudio '+version+' ('+channel+')',body:'Versionspaket. SHA-256: '+sha+'\nPublicering sker separat via godkänd workflow.',prerelease:channel==='beta',draft:false});
   const upload='https://uploads.github.com/repos/'+repo+'/releases/'+Number(r.id)+'/assets?name=bandstudio-package.zip';
   const result=await fetch(upload,{method:'POST',headers:{...headers,'Content-Type':'application/zip'},body:payload,redirect:'error',signal:AbortSignal.timeout(60000)});
   if(!result.ok){await audit('failed','Asset upload HTTP '+result.status);return reply({error:'Paketuppladdningen misslyckades. Ta bort tom release i GitHub eller använd nytt versionsnummer.'},502)}
   await audit('staged',sha);return reply({ok:true,sha});
  }
  if(action==='publish'){
   const release=await github('/releases/tags/'+encodeURIComponent(tag));
   if(!release.assets?.some((a:any)=>a.name==='bandstudio-package.zip'&&a.size<=maxSize))return reply({error:'Uppladdat versionspaket saknas.'},400);
   const again=await user.rpc('jump_release_access70');if(again.error||again.data!==true)return reply({error:'Behörigheten har gått ut.'},403);
   await github('/actions/workflows/bandstudio-release70.yml/dispatches','POST',{ref,inputs:{channel,version}});
   await audit('dispatched',tag);return reply({ok:true,message:'Publiceringsjobb begärt.'});
  }
  return reply({error:'Okänd åtgärd.'},400);
 }catch(e){if(logClient&&actor&&valid(channel,version)){try{await logClient.from('jump_release_log70').insert({actor,stage:'failed',channel,version,detail:'Serveråtgärd misslyckades'})}catch{}}
  console.error('release70 operation failed',e instanceof Error?e.message:'Unknown error');return reply({error:e instanceof Error&&e.message.startsWith('GitHub svarade')?e.message:'Versionsservern kunde inte slutföra åtgärden.'},502)}
});
