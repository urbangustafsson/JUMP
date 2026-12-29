const root='https://cdn.jsdelivr.net/npm/onnxruntime-web@1.22.0/dist/'
const status=(msg,percent)=>postMessage({msg,percent})
onmessage=async({data:{left,right,extract,gpu}})=>{
 try{
 status('Förbereder MP3…',2)
 importScripts('https://cdn.jsdelivr.net/npm/@breezystack/lamejs@1.2.7/dist/lamejs.iife.js')
 const keys=extract?['Mix']:['Mix','drums','bass','other','vocals','guitar','piano']
 const enc=keys.map(()=>new lamejs.Mp3Encoder(2,44100,192)),chunks=keys.map(()=>[])
 const N=343980,O=44100,H=N-O,L=left.length
 let session,tail
 if(!extract){
 status('Hämtar AI-modellen. Första gången kan det ta några minuter…',4)
 if(gpu && !navigator.gpu)throw Error('WebGPU saknas i bakgrundstråden')
 importScripts(root+(gpu?'ort.all.min.js':'ort.wasm.min.js'))
 ort.env.wasm.numThreads=1;ort.env.wasm.wasmPaths=root
 const url='https://huggingface.co/kramp/htdemucs-6s-webgpu-onnx/resolve/main/htdemucs_6s.onnx'
 let cache,resp,cached
 try{cache=await caches.open('jump-htdemucs-6s-v1');resp=await cache.match(url)}catch{}
 cached=!!resp
 if(!resp)resp=await fetch(url)
 else status('Läser sparad AI-modell…',5)
 if(!resp.ok)throw Error('Modellen kunde inte hämtas ('+resp.status+').')
 
 let bytes=await resp.arrayBuffer()
 status('Startar Demucs…',7)
 try{
 session=await ort.InferenceSession.create(bytes,{executionProviders:gpu?['webgpu']:['wasm']})
 }catch(err){if(cached&&!gpu)await cache.delete(url).catch(()=>{});throw err}
 if(cache&&!cached&&bytes.byteLength){
 try{await cache.put(url,new Response(bytes))}catch{}
 }
 bytes=null
 }
 function encode(k,a,b,len){
 for(let j=0;j<len;j+=1152){
 const n=Math.min(1152,len-j),l=new Int16Array(n),r=new Int16Array(n)
 for(let i=0;i<n;i++){l[i]=Math.max(-32767,Math.min(32767,a[i+j]*32767));r[i]=Math.max(-32767,Math.min(32767,b[i+j]*32767))}
 const data=enc[k].encodeBuffer(l,r);if(data.length)chunks[k].push(data)
 }}
 for(let p=0;p<L;p+=H){
 const last=p+N>=L,len=last?L-p:H
 status((extract?'Extraherar ljud':'Separerar spår')+' · '+Math.floor(p/44100)+' av '+Math.ceil(L/44100)+' s',9+89*p/L)
 encode(0,left.subarray(p),right.subarray(p),len)
 if(!extract){
 const x=new Float32Array(N*2);x.set(left.subarray(p,p+N));x.set(right.subarray(p,p+N),N)
 const input=new ort.Tensor('float32',x,[1,2,N])
 const {stems}=await session.run({mix:input})
 if(gpu){
 const values=stems.data
 if(values.length!==12*N)throw Error('Fel spårformat')
 for(let j=0;j<values.length;j++)if(!Number.isFinite(values[j]))throw Error('Ogiltigt GPU-resultat')
 }
 const tracks=Array.from({length:12},(_,i)=>stems.data.subarray(i*N,i*N+N))
 if(tail)tracks.forEach((v,k)=>{for(let i=0;i<O;i++)v[i]=tail[k][i]*(1-i/O)+v[i]*i/O})
 tail=tracks.map(v=>v.slice(H))
 for(let i=0;i<6;i++)encode(i+1,tracks[i*2],tracks[i*2+1],len)
 stems.dispose();input.dispose()
 }
 if(last)break
 }
 let result={}
 keys.forEach((key,i)=>{chunks[i].push(enc[i].flush());result[key]=new Blob(chunks[i],{type:'audio/mpeg'})})
 postMessage({result})
 }catch(e){postMessage({error:String(e.message||e).slice(0,240)})}
}
