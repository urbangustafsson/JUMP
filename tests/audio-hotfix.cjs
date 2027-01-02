const assert=require('node:assert/strict');let calls=0;let response;const bucket=()=>({download:async()=>{calls++;return response}});const ctx={decodeAudioData:async b=>({length:b.byteLength})};
async function readAudio697(local,path){
 let data=local;
 if(!data){if(typeof path!=='string'||!path.trim())throw new Error('Ljudfilens referens saknas.');const result=await bucket().download(path);if(result.error)throw new Error('Storage: '+(result.error.message||'hämtning misslyckades'));data=result.data;}
 if(!data||typeof data.arrayBuffer!=='function'||!data.size)throw new Error('Ljudfilen är tom eller saknas.');
 try{return {data,buf:await ctx.decodeAudioData(await data.arrayBuffer())}}catch(e){throw new Error('Ljudavkodning: '+(e.message||'okänt fel'))}
}

(async()=>{let blob=new Blob(['abc']);response={data:blob};assert.equal((await readAudio697(null,'x')).buf.length,3);assert.equal(calls,1);await readAudio697(blob,'x');assert.equal(calls,1);await assert.rejects(readAudio697(null,''),/referens/);response={error:{message:'denied'}};await assert.rejects(readAudio697(null,'x'),/denied/);response={data:new Blob([])};await assert.rejects(readAudio697(null,'x'),/tom/);ctx.decodeAudioData=async()=>{throw Error('bad')};await assert.rejects(readAudio697(blob,'x'),/avkodning/);console.log('6 audio helper assertions passed')})().catch(e=>{console.error(e);process.exit(1)})