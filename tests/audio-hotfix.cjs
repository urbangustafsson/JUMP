const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const src=fs.readFileSync(path.join(__dirname,'../docs/index.html'),'utf8');
const read=src.slice(src.indexOf('async function readAudio697('),src.indexOf('async function load(parts,cached)'));
const load=src.slice(src.indexOf('async function load(parts,cached)'),src.indexOf("$('play').onclick",src.indexOf('async function load(parts,cached)')));
assert.ok(!/BandstudioCache701|audioCache701|warmNext696|cached696/.test(read+load));
assert.ok(!src.includes('src="cache701.js"'));
assert.ok(!src.includes('BandstudioCache701'));
let downloads=[],decodes=[],errors=[],response=new Map();
const mk=()=>({children:[{setAttribute(){}},{setAttribute(){}},{setAttribute(){}},{setAttribute(){}}],setAttribute(){},replaceChildren(){},append(){},hidden:false});
const els=new Map();
const stub={
 Blob,URL,console:{error(...args){errors.push(args)}},previews:new WeakMap(),names:{Mix:'Mix',vocals:'Sång',bass:'Bas'},urls:[],serial:0,pos:0,tracks:[],loading:false,showParts:false,errorSerial64:null,onstage:false,mic:null,nativeAudio:null,addon70:null,
 $:id=>{if(!els.has(id))els.set(id,mk());return els.get(id)},document:{createElement:mk},
 invalidate543(){},audioStatus(){},stop(){},redraw(){},pendingFor:()=>[],progress556(){},connectTrack(){},addTake(t,buf,data){stub.tracks.push({id:t.id,buf,data})},settings:()=>({}),lengthSec:()=>1,logRoom(){},notice(){},updateMixer(){},eligible543:()=>false,display63:x=>x.title,
 bucket:()=>({download:async p=>{downloads.push(p);return response.get(p)||{error:{message:'not found'}}}}),
 ctx:{decodeAudioData:async bytes=>{decodes.push(bytes.byteLength);if(bytes.byteLength<4)throw Error('invalid PCM');return {length:bytes.byteLength}},createGain:()=>({connect(){}}),destination:{}}
};
vm.createContext(stub);vm.runInContext(read+load,stub);
const blob=new Blob([new Uint8Array(44)],{type:'audio/wav'});
async function run(song,parts,cached){stub.s=song;downloads=[];decodes=[];await stub.load(parts,cached);}
(async()=>{
 response.set('mix',{data:blob});response.set('vocals',{data:blob});response.set('bass',{data:blob});response.set('take',{data:blob});
 await run({title:'Original',key:'mix'});assert.deepEqual(downloads,['mix']);assert.equal(stub.tracks.length,1);assert.equal(stub.loading,false);assert.equal(els.get('deck').hidden,false);
 await run({title:'Stämmor',key:'mix',parts:{vocals:'vocals',bass:'bass'},takes:[{id:'take-id',path:'take'}]});assert.deepEqual(downloads,['vocals','bass','take']);assert.equal(stub.tracks.length,3);assert.equal(decodes.length,3);
 await run({title:'Stämmor',key:'mix',parts:{vocals:'vocals',bass:'bass'}},false);assert.deepEqual(downloads,['mix']);
 const local={title:'Local'};stub.previews.set(local,{Mix:blob});await run(local,false);assert.deepEqual(downloads,[]);assert.equal(stub.tracks.length,1);
 await run({title:'Local take',takes:[{id:'draft',blob}]});assert.deepEqual(downloads,[]);assert.equal(stub.tracks.length,1);
 await run({title:'Shared',key:'mix'});assert.deepEqual(downloads,['mix']);
 await run({title:'Missing file',key:'missing'});assert.match(els.get('msg').textContent,/Storage: not found/);assert.equal(stub.loading,false);assert.equal(stub.tracks.length,0);
 response.set('empty',{data:new Blob([])});await run({title:'Empty',key:'empty'});assert.match(els.get('msg').textContent,/tom eller saknas/);
 response.set('bad',{data:new Blob(['!'])});await run({title:'Bad',key:'bad'});assert.match(els.get('msg').textContent,/Ljudavkodning/);
 await run({title:'Retry',key:'mix'});assert.equal(stub.tracks.length,1);assert.equal(stub.loading,false);
 await assert.rejects(stub.readAudio697(null,''),/referens/);
 console.log('PASS actual readAudio697 + load: mix, stems, takes, local preview, shared path, storage/empty/decode failures, retry, no cache globals');
})().catch(err=>{console.error(err);process.exit(1)});
