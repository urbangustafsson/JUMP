/* Bandstudio 7.0 - standard-MIDI codec and deterministic built-in instruments.
 * User-authored events only. No bundled songs or third-party samples. */
(function(root,factory){const v=factory();if(typeof module==='object'&&module.exports)module.exports=v;else root.BS70=v})(globalThis,()=>{
'use strict';
const PPQ=480,MAX_TRACKS=24,MAX_NOTES=18000,MAX_SECONDS=600,MAX_BYTES=4*1024*1024,SR=24000;
const DRUMS=[['Kick',36],['Snare',38],['Clap',39],['Hi-hat stängd',42],['Hi-hat öppen',46],['Ride',51],['Crash',49],['Tom låg',45],['Tom hög',50],['Cowbell',56]];
const INSTRUMENTS=['piano','bass','guitar','synth','organ','strings','drums','external'];
const clamp=(v,l,h,d=l)=>Number.isFinite(+v)?Math.min(h,Math.max(l,+v)):d;
const integer=(v,l,h,d=l)=>Math.round(clamp(v,l,h,d));
const id=()=>globalThis.crypto?.randomUUID?.()||'m'+Date.now().toString(36)+Math.random().toString(36).slice(2);
const blank=(bpm=120,beats=4,den=4)=>({v:1,ppq:PPQ,tempo:[{tick:0,bpm:clamp(bpm,20,400,120)}],meter:[{tick:0,beats:integer(beats,1,16,4),den:[1,2,4,8,16,32].includes(den)?den:4}],tracks:[]});
function newTrack(type='piano',label='MIDI'){const type2=INSTRUMENTS.includes(type)?type:'piano';return {id:id(),name:String(label).slice(0,100),kind:type2,channel:type2==='drums'?9:0,notes:[],events:[],length:PPQ*4,color:'auto',plugin:'',patterns:[]}}
function normalize(p){
 if(!p||typeof p!=='object'||!Array.isArray(p.tracks))throw Error('Ogiltigt MIDI-projekt.');
 if(p.tracks.length>MAX_TRACKS)throw Error('Högst '+MAX_TRACKS+' MIDI-spår per låt.');
 const srcPPQ=integer(p.ppq,1,32767,PPQ),tick=x=>integer(Number(x)*PPQ/srcPPQ,0,PPQ*4000,0);
 const fixMaps=(a,map,base)=>{let b=(Array.isArray(a)?a:[]).slice(0,256).map(map).sort((a,b)=>a.tick-b.tick);if(!b.length||b[0].tick!==0)b.unshift(base);return [...new Map(b.map(x=>[x.tick,x])).values()]};
 let tempo=fixMaps(p.tempo,x=>({tick:tick(x?.tick),bpm:clamp(x?.bpm,20,400,120)}),{tick:0,bpm:120});
 let meter=fixMaps(p.meter,x=>({tick:tick(x?.tick),beats:integer(x?.beats,1,16,4),den:[1,2,4,8,16,32].includes(+x?.den)?+x.den:4}),{tick:0,beats:4,den:4});
 let count=0,seen=new Set();
 const tracks=p.tracks.map(t=>{
   let tr=newTrack(t?.kind,t?.name||'MIDI');if(typeof t?.id==='string'&&/^[a-zA-Z0-9_-]{1,80}$/.test(t.id)&&!seen.has(t.id))tr.id=t.id;seen.add(tr.id);
   tr.channel=integer(t?.channel,0,15,tr.channel);tr.length=tick(t?.length||PPQ*4);
   tr.color=/^#[0-9a-f]{6}$/i.test(t?.color||'')?t.color:'auto';tr.plugin=String(t?.plugin||'').slice(0,100);
   const notes=Array.isArray(t?.notes)?t.notes:[];count+=notes.length;if(count>MAX_NOTES)throw Error('För många MIDI-noter (max '+MAX_NOTES+').');
   tr.notes=notes.filter(n=>n&&typeof n==='object').map(n=>({id:typeof n.id==='string'&&/^[a-zA-Z0-9_-]{1,80}$/.test(n.id)?n.id:id(),tick:tick(n.tick),dur:Math.max(1,tick(n.dur)),pitch:integer(n.pitch,0,127,60),vel:integer(n.vel,1,127,96),ch:integer(n.ch,0,15,tr.channel)})).sort((a,b)=>a.tick-b.tick||a.pitch-b.pitch);
   const noteIds=new Set();for(const n of tr.notes){if(noteIds.has(n.id))n.id=id();noteIds.add(n.id)}
   const evs=Array.isArray(t?.events)?t.events:[];count+=evs.length;if(count>MAX_NOTES)throw Error('För många MIDI-händelser.');
   tr.events=evs.filter(e=>e&&Array.isArray(e.data)&&e.data.length>=2&&e.data.length<=3&&[0xa0,0xb0,0xc0,0xd0,0xe0].includes(e.data[0]&0xf0)).map(e=>({tick:tick(e.tick),data:[integer(e.data[0],160,239,176),integer(e.data[1],0,127,0),...((e.data[0]&0xf0)===0xc0||(e.data[0]&0xf0)===0xd0?[]:[integer(e.data[2],0,127,0)])]})).sort((a,b)=>a.tick-b.tick);
   if(Array.isArray(t?.patterns))tr.patterns=t.patterns.slice(0,64).map(x=>({name:String(x?.name||'Mönster').slice(0,60),steps:integer(x?.steps,8,32,16),start:tick(x?.start)}));
   return tr
 });
 const result={v:1,ppq:PPQ,tempo,meter,tracks};
 if(secondsAt(result,projectEnd(result))>MAX_SECONDS)throw Error('MIDI-projekt får vara högst 10 minuter.');
 return result
}
function trackEnd(t){let n=t.length||PPQ*4;for(const e of t.notes||[])n=Math.max(n,e.tick+e.dur);for(const e of t.events||[])n=Math.max(n,e.tick);return n}
function projectEnd(p){return Math.max(PPQ,...p.tracks.map(trackEnd))}
function secondsAt(p,t){let s=0,last=0,bpm=p.tempo[0]?.bpm||120;for(const e of p.tempo){if(e.tick>t)break;s+=(e.tick-last)*60/(bpm*PPQ);last=e.tick;bpm=e.bpm}return s+(t-last)*60/(bpm*PPQ)}
function tickAt(p,s){let prev=0,last=0,bpm=p.tempo[0]?.bpm||120;for(const e of p.tempo){const d=(e.tick-last)*60/(bpm*PPQ);if(prev+d>s)return Math.round(last+(s-prev)*bpm*PPQ/60);prev+=d;last=e.tick;bpm=e.bpm}return Math.round(last+(Math.max(0,s)-prev)*bpm*PPQ/60)}
function parseSMF(input){
 const b=input instanceof Uint8Array?input:new Uint8Array(input);if(b.length>MAX_BYTES)throw Error('MIDI-filen är för stor (max 4 MiB).');
 let i=0,end=b.length;function need(n){if(i+n>end)throw Error('Ofullständig MIDI-fil.')}
 const u8=()=>{need(1);return b[i++]};const u16=()=>u8()*256+u8();const u32=()=>u16()*65536+u16();
 const chunk=()=>String.fromCharCode(u8(),u8(),u8(),u8());
 function vlq(){let n=0;for(let j=0;j<4;j++){let v=u8();n=n*128+(v&127);if(!(v&128))return n}throw Error('Ogiltig MIDI-delta.')}
 if(chunk()!=='MThd')throw Error('Välj en standard-MIDI-fil.');const h=u32();if(h<6||h>4096)throw Error('Ogiltig MIDI-header.');const f=u16(),num=u16(),ppq=u16();if(f>1||!num||num>MAX_TRACKS+1||!ppq||ppq&32768||f===0&&num!==1)throw Error('Endast SMF typ 0/1 med PPQ stöds.');need(h-6);i+=h-6;
 let p=blank();p.ppq=ppq;p.tempo=[];p.meter=[];let total=0;
 for(let j=0;j<num;j++){if(chunk()!=='MTrk')throw Error('MIDI-spår saknas.');const len=u32();need(len);const stop=i+len;end=stop;
 let t=newTrack('piano','MIDI '+(j+1));t.length=0;let time=0,running=0,open=new Map(),chs=new Set(),trackName='';
 while(i<end){time+=vlq();if(time>ppq*4000)throw Error('MIDI-tidsgräns överskriden.');let st=u8();if(st<128){if(!running)throw Error('Ogiltig running status.');i--;st=running}
 if(st===255){running=0;const k=u8(),n=vlq();need(n);if(k===0x51&&n===3){let us=b[i]*65536+b[i+1]*256+b[i+2];if(us)p.tempo.push({tick:time,bpm:60e6/us})}else if(k===0x58&&n>=2)p.meter.push({tick:time,beats:b[i],den:2**b[i+1]});else if(k===3&&n<1000)trackName=new TextDecoder().decode(b.subarray(i,i+n)).replace(/[\x00-\x1f]/g,'').trim();i+=n;if(k===47)break;continue}
 if(st===240||st===247){running=0;let n=vlq();need(n);i+=n;continue}
 if(st<128||st>=240)throw Error('MIDI-systemmeddelande stöds inte.');
 running=st;let k=st&240,ch=st&15,a=u8(),d=(k===192||k===208)?0:u8();if(a>127||d>127)throw Error('Ogiltigt MIDI-datavärde.');
 if(++total>MAX_NOTES*3)throw Error('MIDI-filen innehåller för många händelser.');
 chs.add(ch);let key=ch+'-'+a;
 if(k===144&&d){let list=open.get(key)||[];list.push({tick:time,pitch:a,vel:d,ch});open.set(key,list)}
 else if(k===128||(k===144&&!d)){let list=open.get(key);if(list?.length){let n=list.shift();t.notes.push({...n,id:id(),dur:Math.max(1,time-n.tick)})}}
 else if([160,176,192,208,224].includes(k))t.events.push({tick:time,data:[st,a,...(k===192||k===208?[]:[d])]});
 }
 for(const ns of open.values())for(const n of ns)t.notes.push({...n,id:id(),dur:Math.max(1,time-n.tick)});
 t.length=Math.max(time,ppq);if(trackName)t.name=trackName.slice(0,100);t.channel=chs.values().next().value??0;if(chs.size===1){if(t.channel===9)t.kind='drums';else{const first=t.notes.length?Math.min(...t.notes.map(n=>n.tick)):0;const pr=t.events.filter(e=>(e.data[0]&240)===192&&e.tick<=first).at(-1)?.data[1];if(pr>=24&&pr<=31)t.kind='guitar';else if(pr>=32&&pr<=39)t.kind='bass';else if(pr>=16&&pr<=23)t.kind='organ';else if(pr>=40&&pr<=51)t.kind='strings';else if(pr>=80&&pr<=103)t.kind='synth'}}
 if(t.notes.length||t.events.length)p.tracks.push(t);end=b.length;i=stop
 }
 if(!p.tracks.length)throw Error('MIDI-filen innehåller inga kanalhändelser.');
 return normalize(p)
}
const bytes4=n=>[(n>>>24)&255,(n>>>16)&255,(n>>>8)&255,n&255],bytes2=n=>[(n>>>8)&255,n&255];
function encodeVLQ(n){n=Math.max(0,Math.floor(n));let out=[n&127];while(n>>>=7)out.unshift((n&127)|128);return out}
function channelEvents(t){let a=[];for(let n of t.notes){const ch=n.ch??t.channel;a.push({tick:n.tick,priority:2,data:[144|ch,n.pitch,n.vel]},{tick:n.tick+n.dur,priority:0,data:[128|ch,n.pitch,0]})}for(let e of t.events)a.push({tick:e.tick,priority:1,data:e.data});return a.sort((a,b)=>a.tick-b.tick||a.priority-b.priority)}
function encodeSMF(p,only=null,format=1){
 p=normalize(p);let tracks=only?p.tracks.filter(t=>t.id===only):p.tracks;if(!tracks.length)throw Error('Inga MIDI-spår att exportera.');
 let meta=[];for(let t of p.tempo){let v=Math.round(60e6/t.bpm);meta.push({tick:t.tick,priority:-3,data:[255,81,3,(v>>16)&255,(v>>8)&255,v&255]})}
 for(let m of p.meter)meta.push({tick:m.tick,priority:-2,data:[255,88,4,m.beats,Math.log2(m.den),24,8]});
 function trk(es,finish){es.sort((a,b)=>a.tick-b.tick||a.priority-b.priority);let arr=[],t=0;for(let e of es){arr.push(...encodeVLQ(e.tick-t),...e.data);t=e.tick}arr.push(...encodeVLQ(Math.max(0,finish-t)),255,47,0);return [77,84,114,107,...bytes4(arr.length),...arr]}
 const exportEvents=t=>{const es=channelEvents(t);const program={bass:33,guitar:24,organ:16,strings:48,synth:80}[t.kind];if(program!==undefined&&!t.events.some(e=>(e.data[0]&240)===192&&(e.data[0]&15)===t.channel)){es.push({tick:0,priority:1,data:[192|t.channel,program]})}return es};
 let body=[];
 if(format===0){body.push(trk([...meta,...tracks.flatMap(exportEvents)],Math.max(...tracks.map(trackEnd))))}
 else{body.push(trk(meta,0));for(let t of tracks){let name=Array.from(new TextEncoder().encode(t.name));body.push(trk([{tick:0,priority:-1,data:[255,3,...encodeVLQ(name.length),...name]},...exportEvents(t)],trackEnd(t)))}}
 const size=14+body.reduce((n,x)=>n+x.length,0);if(size>MAX_BYTES)throw Error('Exporten överstiger 4 MiB.');let b=new Uint8Array(size),offset=14;b.set([77,84,104,100,0,0,0,6,...bytes2(format===0?0:1),...bytes2(body.length),...bytes2(PPQ)]);for(let t of body){b.set(t,offset);offset+=t.length}return b
}
function durationNote(p,t,n){let end=n.tick+n.dur;let cc=t.events.filter(e=>(e.data[0]&0xf0)===176&&(e.data[0]&15)===(n.ch??t.channel)&&e.data[1]===64);let held=false;for(let e of cc){if(e.tick>end)break;held=e.data[2]>=64}if(held){let off=cc.find(e=>e.tick>end&&e.data[2]<64);end=off?off.tick:trackEnd(t)}return Math.max(.02,secondsAt(p,end)-secondsAt(p,n.tick))}
const renderTail=t=>(t.kind==='drums'||t.notes.some(n=>n.ch===9)) ? .70 : .25;
// Fractional-delay plucked string. The excitation models a pick/finger stroke;
// a damped delay line models string vibration, with a resonant body filter.
function plucked(freq,sr,bass,noise){
 const period=Math.max(2.2,sr/Math.min(sr*.44,freq)-.5),size=Math.ceil(period)+2,ring=new Float32Array(size);
 let z=0;for(let i=0;i<size;i++){z=(bass?.75:.30)*z+(bass?.25:.70)*noise();ring[i]=z}
 let pos=0,prev=0,body=0,dc=0;
 const loss=Math.pow(.06,1/(Math.max(.15,bass?2.8:1.75)*freq));
 return ()=>{let j=pos-period;while(j<0)j+=size;let a=Math.floor(j),f=j-a,y=ring[a]*(1-f)+ring[(a+1)%size]*f;let next=(y+prev)*.5*loss;prev=y;ring[pos]=next;pos=(pos+1)%size;body+=(y-body)*(bass?.17:.32);dc+=(body-dc)*.003;return (bass?1.8:1.5)*(body-dc)+(bass?.1:.45)*y};
}
function renderTrack(p,t,sr=SR){
 const end=secondsAt(p,trackEnd(t));const len=Math.max(1,Math.ceil(Math.min(MAX_SECONDS,end+renderTail(t))*sr));
 if(t.kind==='external')return new Float32Array(Math.max(1,len));
 const out=new Float32Array(len);let work=0;let seed=123456789;const noise=()=>{seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5;return (seed>>>0)/2147483648-1};
 // Time-bounded MIDI synthesis. Controller volume at onset and sustain are supported;
 // raw pitch bend/CC events remain in SMF/export and native hardware routing.
 for(const n of t.notes){
  const at=Math.round(secondsAt(p,n.tick)*sr),isDrum=t.kind==='drums'||n.ch===9;
  let dur=isDrum?([36,38,39,42,45,50,56].includes(n.pitch)?.42:.85):Math.min(30,durationNote(p,t,n));
  const rel=isDrum?0:.12,steps=Math.min(len-at,Math.ceil((dur+rel)*sr));if(steps<=0)continue;work+=steps;if(work>sr*1200)throw Error('För många överlappande noter för intern rendering. Dela upp spåret eller använd en extern MIDI-utgång.');
  let volume=127,expression=127;for(const e of t.events){if(e.tick>n.tick)break;if((e.data[0]&240)===176&&(e.data[0]&15)===n.ch){if(e.data[1]===7)volume=e.data[2];if(e.data[1]===11)expression=e.data[2]}}
  const gain=(n.vel/127)**1.4*.18*volume/127*expression/127,w=2*Math.PI*440*2**((n.pitch-69)/12);let previous=0,noiseLow=0;const pluck=(!isDrum&&(t.kind==='guitar'||t.kind==='bass'))?plucked(440*2**((n.pitch-69)/12),sr,t.kind==='bass',noise):null;
  for(let i=0;i<steps;i++){
   const x=i/sr;let y=0,env=1;
   if(isDrum){
    const z=noise(),hi=z-previous;previous=z;noiseLow+=.18*(z-noiseLow);const band=z-noiseLow;
    switch(n.pitch){
     case 36: // Beater click and falling drumhead resonance.
      y=.94*Math.sin(2*Math.PI*(47*x+2.6*(1-Math.exp(-x*58))))*Math.exp(-x*10.8)+.22*hi*Math.exp(-x*125);break;
     case 38: // Two drumhead modes plus snare-wire rattle.
      y=(.30*Math.sin(2*Math.PI*181*x)+.13*Math.sin(2*Math.PI*327*x))*Math.exp(-x*17)+.62*band*Math.exp(-x*20)+.12*hi*Math.exp(-x*77);break;
     case 39:{const burst=Math.exp(-x*170)+(x>.012?.68*Math.exp(-(x-.012)*140):0)+(x>.025?.6*Math.exp(-(x-.025)*85):0);y=.48*band*burst+.35*band*Math.exp(-x*24);break}
     case 42:case 46:case 49:case 51:{
      const decay=n.pitch===42?37:n.pitch===46?8.5:n.pitch===49?4.8:6.7;
      const metallic=(Math.sin(2*Math.PI*2123*x)+.75*Math.sin(2*Math.PI*3567*x)+.54*Math.sin(2*Math.PI*5381*x)+.36*Math.sin(2*Math.PI*6977*x))/2.65;
      const ring=n.pitch===51?.24*Math.sin(2*Math.PI*2413*x)*Math.exp(-x*5):0;
      y=(.48*hi+.25*metallic)*Math.exp(-x*decay)+ring+.12*hi*Math.exp(-x*90);break}
     case 56:y=(.55*Math.sin(2*Math.PI*542*x)+.38*Math.sin(2*Math.PI*845*x)+.17*hi*Math.exp(-x*75))*Math.exp(-x*12);break;
     default:{const f=n.pitch===45?108:168;y=(.82*Math.sin(2*Math.PI*(f*x+.48*(1-Math.exp(-x*37))))+.18*Math.sin(2*Math.PI*f*1.52*x))*Math.exp(-x*11)+.16*band*Math.exp(-x*60)}
    }
    env=Math.min(1,x*850)
   }else{
    env=Math.min(1,x/(t.kind==='strings'?.045:pluck?.003:.008))*Math.min(1,Math.max(0,(dur+rel-x)/rel));
    if(pluck){const z=pluck();const bass=t.kind==='bass';y=(bass?.86:.75)*z+(bass?.24:.12)*Math.sin(w*x)*Math.exp(-x*(bass?2.4:5))+(bass?.018:.075)*noise()*Math.exp(-x*75)}
    else if(t.kind==='synth')y=Math.tanh(1.7*(Math.sin(w*x)+.44*Math.sin(w*x*2)+.18*Math.sin(w*x*3)))*.8;
    else if(t.kind==='organ')y=(Math.sin(w*x)+.5*Math.sin(2*w*x)+.25*Math.sin(3*w*x))/1.75;
    else if(t.kind==='strings')y=(Math.sin(w*x)+Math.sin(w*x*1.004)+.25*Math.sin(2*w*x))/2.25;
    else y=(Math.sin(w*x)+.38*Math.sin(2*w*x)*Math.exp(-x*3)+.15*Math.sin(3*w*x)*Math.exp(-x*8))*.72*Math.exp(-x*.9)
   }
   out[at+i]+=y*env*gain
  }
 }
 for(let i=0;i<out.length;i++)out[i]=Math.max(-1,Math.min(1,out[i]));
 return out
}
function renderProject(p,sr=SR){
 p=normalize(p);let bytes=p.tracks.reduce((n,t)=>n+(Math.ceil((secondsAt(p,trackEnd(t))+renderTail(t))*sr)*4),0);
 if(bytes>112*1024*1024)throw Error('Projektets virtuella ljud överstiger 112 MiB. Dela upp spåren eller frys till WAV.');
 return p.tracks.map(t=>({id:t.id,data:renderTrack(p,t,sr),sr}))
}
function drumToggle(t,at,pitch,step=PPQ/4,vel=96){let i=t.notes.findIndex(n=>n.tick===at&&n.pitch===pitch);if(i>=0)t.notes.splice(i,1);else t.notes.push({id:id(),tick:at,dur:Math.min(step,PPQ/4),pitch,vel,ch:9});t.length=Math.max(t.length,at+step)}
function quantize(t,step,strength=1){for(let n of t.notes)n.tick=Math.max(0,Math.round(n.tick+(Math.round(n.tick/step)*step-n.tick)*strength));return t}
return {PPQ,MAX_TRACKS,MAX_NOTES,MAX_BYTES,MAX_SECONDS,SR,DRUMS,INSTRUMENTS,id,blank,newTrack,normalize,trackEnd,projectEnd,secondsAt,tickAt,parseSMF,encodeSMF,channelEvents,renderTrack,renderProject,drumToggle,quantize};
});
