// The production build replaces this marker with a list of public files
// and their integrity values. A source tree can never install this worker.
const release=/*PERILUNE_PACKAGE*/null
if(!release||self.registration.scope!==new URL(release.scope,self.location.href).href)throw Error('Missing flight package')

const root=self.registration.scope,scope=new URL(root).pathname
const prefix='perilune:'+scope+':'
const name=prefix+release.id
const files=new Map(release.files)

// Only these credential-free, verified static responses enter storage.
// Do not write live requests, cookies, navigation queries or API responses.
async function prepare(){
 const cache=await caches.open(name)
 const queue=files.entries()
 let failed=false
 async function load(){
  while(!failed){
   const next=queue.next()
   if(next.done)return
   const [file,integrity]=next.value
   const url=root+file
   try{
    const res=await fetch(url,{credentials:'omit',mode:'same-origin',redirect:'error',cache:'no-cache',integrity})
    if(res.status!==200||res.redirected||res.url!==url||
       /private|no-store/i.test(res.headers.get('Cache-Control')||'')||
       /authorization|cookie|\*/i.test(res.headers.get('Vary')||''))throw Error('Non-public response')
    await cache.put(url,res)
   }catch{failed=true}
  }
 }
 await Promise.all(Array.from({length:4},load))
 if(failed){
  await caches.delete(name)
  throw Error('Could not prepare a complete flight package')
 }
}
self.addEventListener('install',event=>event.waitUntil(prepare()))

// Normal activation lets existing tabs finish with the worker that
// started their flight. Never force a reload or take over a running page.
self.addEventListener('activate',event=>event.waitUntil((async()=>{
 for(const key of await caches.keys())if(key!==name&&key.startsWith(prefix))await caches.delete(key)
})()))

self.addEventListener('message',event=>{
 if(event.data!=='perilune:check'||!event.ports[0])return
 event.waitUntil((async()=>{
  try{
   const cache=await caches.open(name)
   const keys=new Set((await cache.keys()).map(key=>key.url))
   event.ports[0].postMessage([...files.keys()].every(file=>keys.has(root+file)))
  }catch{event.ports[0].postMessage(false)}
 })())
})

const saved=file=>caches.match(root+file,{cacheName:name}).catch(()=>undefined)
// Keep online artwork at full resolution. Only a failed request for
// a public image can use these small, verified offline portraits.
let portraits
async function readPortraits(){
 const response=await saved('maps/portraits.bin')
 if(!response)return new Map()
 const bytes=new Uint8Array(await response.arrayBuffer())
 const end=4+new DataView(bytes.buffer).getUint32(0,true)
 const entries=JSON.parse(new TextDecoder().decode(bytes.subarray(4,end)))
 const index=new Map()
 let start=end
 for(const [file,size] of entries){
  index.set(file,bytes.subarray(start,start+size))
  start+=size
 }
 return index
}
async function targetImage(request,file){
 let response
 try{
  response=await fetch(request)
  if(response.status<500)return response
 }catch{}
 portraits??=readPortraits().catch(()=>new Map())
 const image=(await portraits).get(file)
 return image?new Response(image,{headers:{'Content-Type':'image/webp'}}):response||Response.error()
}

async function current(request,file){
 let response
 try{
  response=await fetch(request)
  if(response.status<500)return response
 }catch{}
 return await saved(file)||response||Response.error()
}
self.addEventListener('fetch',event=>{
 const request=event.request
 if(!request.url.startsWith(root)||request.method!=='GET'||request.cache==='no-store'||request.headers.has('range')||
    request.headers.has('authorization')||request.headers.has('proxy-authorization'))return
 const url=new URL(request.url)
 const file=url.pathname.slice(scope.length)
 if(request.mode==='navigate'){
  if(file!==''&&file!=='index.html')return
  for(const key of url.searchParams.keys())if(/auth|session|secret|token|key|password|login|code/i.test(key))return
  event.respondWith(current(request,'index.html'))
  return
 }
 if(url.search)return
 if(request.destination==='image'&&/^thumbs\/[a-z0-9-]+\.webp$/.test(file)&&files.has('maps/portraits.bin')){
  event.respondWith(targetImage(request,file))
  return
 }
 if(!files.has(file)||file==='index.html')return
 // Only Vite's immutable content-addressed paths are cache-first.
 // New HTML can request a new build even while its worker is waiting.
 if(file.startsWith('assets/'))event.respondWith(saved(file).then(hit=>hit||fetch(request)))
 else event.respondWith(current(request,file))
})
