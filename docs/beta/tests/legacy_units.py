from pathlib import Path
import re
p=Path(__file__).parent
lines=(p.parent/'docs/beta/index.html').read_text().splitlines()
names=['norm446','parts56','target542','clock','isPhone503','id42','source42','entry42','prune661','partition43','trackKey41','order503','iconKey69','appearance69','freeColor69','peak68','show68','paths696','signature696','discard696','cached696','warmNext696','engineVideo60','ytSearchUrl601']
def extract(name):
 start=next(i for i,l in enumerate(lines) if re.match(r'(?:async )?function '+name+r'\(',l))
 l=lines[start]
 if l.rstrip().endswith('}') and not l.rstrip().endswith('{'):return l
 return '\n'.join(lines[start:next(i for i in range(start+1,len(lines)) if lines[i]=='}')+1])
const=['default503','palette69','icons69','limit696','meterParts520','count520','beat','round','endOf']
setup='\n'.join(next(l for l in lines if l.startswith('const '+c+'=')) for c in const)
(p/'units.js').write_text(setup+'\n'+'\n'.join(extract(n) for n in names)+'''
const assert=require('node:assert/strict');
let pass=0,fail=0;const checks=[];
async function test(n,f){try{await f();pass++;checks.push({name:n,result:'PASS'});console.log('PASS',n)}catch(e){fail++;checks.push({name:n,result:'FAIL',detail:e.message});console.log('FAIL',n,e.message)}}
let s,tracks=[],uid='u',past42=[],q42=[],current42=null;
let warm696=null,queueOwner42='u',portable=false,navigator={connection:{}},loading=false,busy=false,writing=false,armed=false,start=1,downloaded=[],dbData=new Map(),decodeSize=100;
const ctx={decodeAudioData:async()=>({length:decodeSize,numberOfChannels:2})};
const bucket=()=>({download:async(path)=>{downloaded.push(path);return {data:{size:dbData.get(path)||100,arrayBuffer:async()=>new ArrayBuffer(16)}}}});
let library=[{uid41:'a',key:'mix-a',parts:{vocals:'v-a',bass:'b-a'},takes:[{path:'take-a'},{blob:true,path:'unsaved'}]},{uid41:'b',key:'mix-b'},{uid41:'gone',removed:1}];
const find42=id=>library.find(v=>v.uid41===id42(id)&&!v.removed)
const studio4Color=()=>palette69[0];const buffer68=new Float32Array(4)
let field={meter520:{value:44},countIn:{value:2},bpm:{value:120}}; const $=n=>field[n];
const gauge=()=>({dataset:{},lastChild:{},firstChild:{firstChild:{style:{}}}});
(async()=>{
 await test('Sökning normaliserar versaler, whitespace och Unicode',()=>assert.equal(norm446('  A\\u030A   BC '),'å bc'));
 await test('Låtinfo explicit namn/artist',()=>assert.deepEqual(parts56({name56:'A',artist56:'B'}),['A','B']));
 await test('Låtinfo äldre Artist - Titel',()=>assert.deepEqual(parts56({title:'B - A',legacy56:true}),['A','B']));
 await test('Låtinfo äldre Titel - Artist',()=>assert.deepEqual(parts56({title:'A - B'}),['A','B']));
 await test('Textföljning utan tider uppskattar 50%',()=>assert.deepEqual(target542([{t:null},{t:null}],5,10),{auto:true,f:.5,active:-1}));
 await test('Textföljning markerar rätt tidsatt rad',()=>assert.equal(target542([{t:1},{t:4},{t:8}],4.5,12).active,1));
 await test('Textföljning interpolerar lucka',()=>assert.equal(target542([{t:0},{t:null},{t:10}],5,12).f,.5));
 await test('Klocka 125.8 s',()=>assert.equal(clock(125.8),'2:05'));
 await test('iPhone klassas telefon',()=>assert.equal(isPhone503('iPhone',true),true));
 await test('iPad klassas surfplatta',()=>assert.equal(isPhone503('iPad',false),false));
 await test('Android tablet klassas surfplatta',()=>assert.equal(isPhone503('Android Tablet',false),false));
 await test('Stationär klassas inte telefon',()=>assert.equal(isPhone503('Windows NT',false),false));
 await test('Setlista läser gammalt och nytt ID-format',()=>{assert.equal(id42('a'),'a');assert.equal(id42({id:'b'}),'b')});
 await test('Setlista behåller ordning/dubblett men tar bort avlidna ID',()=>assert.deepEqual(prune661([{songs:['a',{id:'b',source:'file'},'gone','a','unknown']}],library)[0].songs,['a',{id:'b',source:'file'},'a']));
 await test('Kö explicit och automatisk ljudkälla',()=>{assert.equal(source42({source:'file'}),'file');assert.equal(source42({source:'yt'}),'yt');assert.equal(source42('a'),'auto')});
 await test('Kö delar föregående, aktuell och kommande',()=>{partition43(['a','b','c'],'b');assert.deepEqual([past42,current42,q42],[['a'],'b',['c']])});
 await test('Spårordning unika ID och standard',()=>assert.deepEqual(order503({},[{id:'own'},{id:'vocals'}]),[...default503,'own']));
 await test('Spårordning behåller sparad omordning',()=>{let x=order503({studioTrackOrder:['guitar','vocals']},[]);assert.ok(x.indexOf('guitar')<x.indexOf('vocals'))});
 await test('Motorstämmor har instrumentikon',()=>{for(const id of ['vocals','guitar','bass','drums','piano','other'])assert.equal(iconKey69({id,label:id}),id)});
 await test('Egen gitarr igenkänns',()=>assert.equal(iconKey69({id:'t',label:'Gitarr 1'}),'guitar'));
 await test('Förslag: egen synth borde få synthikon automatiskt',()=>assert.equal(iconKey69({id:'t',label:'Synth'}),'synth'));
 await test('Automatisk färg undviker redan använd färg',()=>{tracks=[{color:palette69[0]}];assert.equal(freeColor69(),palette69[1])});
 await test('Peak tar högsta absoluta kanalvärde',()=>assert.equal(peak68([{getFloatTimeDomainData:b=>b.set([0,-.75,.25,0])},{getFloatTimeDomainData:b=>b.set([.5,0,0,0])}]),.75));
 for(const [db,kind] of [[-90,'idle'],[-20,'green'],[-9,'yellow'],[-4,'orange'],[-2,'red'],[0,'clip']])await test('Ljudnivå '+db+' dBFS => '+kind,()=>{let g=gauge();show68(g,10**(db/20));assert.equal(g.dataset.kind,kind)});
 await test('Mute/avstängning återställer nivåindikator',()=>{let g=gauge();show68(g,1);show68(g,0,'Mute');assert.equal(g.dataset.kind,'idle');assert.equal(g.lastChild.textContent,'Mute')});
 await test('Förladdning väljer stämmor och sparade tagningar',()=>assert.deepEqual(paths696(library[0]),['v-a','b-a','take-a']));
 await test('Förladdning väljer Mix om inga stämmor',()=>assert.deepEqual(paths696(library[1]),['mix-b']));
 await test('Förladdning sparar data och träffar rätt låt/konto',async()=>{q42=['a'];s=library[0];warm696=null;await warmNext696();assert.equal(warm696.state,'Förladdad');assert.ok(cached696('v-a'));s=library[1];assert.equal(cached696('v-a'),null);s=library[0];uid='other';assert.equal(cached696('v-a'),null);uid='u'});
 await test('Mobil hoppar över förladdning',async()=>{portable=true;await warmNext696();assert.equal(warm696,null);portable=false});
 await test('YouTube-kö hämtar inte ljud',async()=>{q42=[{id:'a',source:'yt'}];let before=downloaded.length;await warmNext696();assert.equal(downloaded.length,before)});
 await test('Sparad förladdning överskrider inte 96 MiB',async()=>{q42=['b'];dbData.set('mix-b',limit696+1);await warmNext696();assert.equal(warm696.state,'Delvis förladdad');assert.equal(warm696.bytes,0);dbData.clear()});
 await test('YouTube-URL tillåter enskild HTTPS-video',()=>assert.equal(engineVideo60('https://youtu.be/AbCdEf12345'),'AbCdEf12345'));
 for(const u of ['http://youtu.be/AbCdEf12345','https://youtube.com.evil.example/watch?v=AbCdEf12345','https://youtube.com/watch?v=AbCdEf12345&v=AbCdEf12345','https://youtube.com/playlist?list=a'])await test('YouTube-URL nekar '+u,()=>assert.throws(()=>engineVideo60(u)));
 await test('Söklänk kodar & och mellanslag',()=>assert.ok(ytSearchUrl601('A & B').endsWith('A%20%26%20B')));
 await test('Metronom 4/4 120 BPM',()=>{assert.equal(beat(),.5);assert.equal(count520(),8)});
 await test('Metronom 6/8 120 BPM',()=>{field.meter520.value=68;assert.equal(beat(),.25);assert.equal(count520(),12)});
 await test('Klipp slut = position + trimmad längd',()=>assert.equal(endOf({at:5,from:1,to:4}),8));
 console.log('SUMMARY',pass,fail);require('fs').writeFileSync(__dirname+'/js-results.json',JSON.stringify(checks,null,2))
})()
''')
