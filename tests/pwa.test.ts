import assert from 'node:assert/strict'
import {copyFile,mkdir,mkdtemp,readFile,rm} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {test} from 'node:test'
import {runInNewContext} from 'node:vm'
import {versionedWorker,writePortraits} from '../scripts/pwa-build.mjs'

// No network is available in this worker fixture. Count respondWith calls,
// including cases where the worker might have tried to forward a request.
test('Only public files from this installation can enter the worker response path',async()=>{
 const origin='https://static.example'
 const template=await readFile(new URL('../public/sw.js',import.meta.url),'utf8')
 const files=[['index.html',''],['mark.svg',''],['assets/start-12345678.js','']]
 for(const scope of ['/','/space/','/Perilune/','/perilune-lab/','./']){
  const root=origin+(scope==='./'?'/games/v1/':scope)
  let handler:(request:object)=>void=()=>assert.fail('Missing fetch handler')
  let activate:(event:object)=>void=()=>assert.fail('Missing activation handler')
  const self={location:{origin,href:root+'sw.js'},registration:{scope:root},
   addEventListener(name:string,listener:typeof handler){
    if(name==='fetch')handler=listener
    if(name==='activate')activate=listener
   }}
  const stale='perilune:'+new URL(root).pathname+':previous'
  const removed:string[]=[]
  const caches={match:async()=>true,keys:async()=>[stale,'perilune:/sibling/:v1','other-app'],
   delete:async(key:string)=>removed.push(key)}
  runInNewContext(versionedWorker(template,{files,scope}),{URL,self,caches})
  let upgrade:Promise<void>|undefined
  activate({waitUntil(work:Promise<void>){upgrade=work}})
  await upgrade
  assert.deepEqual(removed,[stale])
  const responds=(path:string,options:object={})=>{
   let handled=false
   handler({request:{url:new URL(path,root).href,method:'GET',headers:new Headers(),...options},
    respondWith(){handled=true}})
   return handled
  }
  assert.ok(responds('assets/start-12345678.js'))
  for(const path of ['api/session','login','auth','settings.json','../private',
   'https://api.openai.com/v1/responses','https://api.openai.com/v1/audio/speech',
   'https://static.example.invalid/'+scope+'mark.svg','mark.svg?token=fixture']){
   assert.equal(responds(path),false,path)
   assert.equal(responds(path,{method:'POST'}),false,path)
  }
  assert.equal(responds('mark.svg',{headers:new Headers({authorization:'Bearer fixture'})}),false)
  assert.equal(responds('mark.svg',{cache:'no-store'}),false)
  assert.equal(responds('?api_key=fixture',{mode:'navigate'}),false)
  assert.equal(responds('?code=fixture',{mode:'navigate'}),false)
 }
})

test('Target images prefer the network and recover the original Moon from offline portraits',async t=>{
 const dir=await mkdtemp(join(tmpdir(),'perilune-portraits-'))
 t.after(()=>rm(dir,{recursive:true,force:true}))
 await mkdir(join(dir,'maps'))
 await mkdir(join(dir,'thumbs'))
 const moon='thumbs/moon.webp',pack='maps/portraits.bin'
 // Earth sorts first, so recovering the Moon also checks the byte offset.
 for(const file of ['thumbs/earth.webp',moon])
  await copyFile(new URL('../public/'+file,import.meta.url),join(dir,file))
 await writePortraits(dir)

 const root='https://static.example/perilune/play/'
 let handler:(event:object)=>void=()=>assert.fail('Missing fetch handler')
 const self={location:{href:root+'sw.js'},registration:{scope:root},
  addEventListener(name:string,listener:typeof handler){if(name==='fetch')handler=listener}}
 const live=new Response('online')
 let online=true
 const fetch=async()=>{if(!online)throw new TypeError('Offline');return live}
 const caches={match:async(url:string)=>url===root+pack?new Response(await readFile(join(dir,pack))):undefined}
 const template=await readFile(new URL('../public/sw.js',import.meta.url),'utf8')
 runInNewContext(versionedWorker(template,{files:[[pack,'']],scope:'./'}),{URL,self,caches,fetch,TextDecoder,Response})
 function request(file:string,options:object={}){
  let result:Promise<Response>|undefined
  handler({request:{url:new URL(file,root).href,method:'GET',destination:'image',headers:new Headers(),...options},
   respondWith(work:Promise<Response>){result=work}})
  return result
 }
 assert.equal(await request(moon),live)
 online=false
 const image=await request(moon)
 assert.ok(image)
 assert.equal(image.headers.get('content-type'),'image/webp')
 assert.deepEqual(Buffer.from(await image.arrayBuffer()),await readFile(join(dir,moon)))
 for(const file of ['globes/moon.webp','../'+moon,moon+'?token=fixture'])assert.equal(request(file),undefined)
 assert.equal(request(moon,{destination:''}),undefined)
 assert.equal(request(moon,{headers:new Headers({authorization:'Bearer fixture'})}),undefined)
})

// Keep native event timing faithful without triggering an OS prompt in CI.
test('Home Screen, deferred install and standalone gestures',async()=>{
 const win=new EventTarget()
 const display=Object.assign(new EventTarget(),{matches:false})
 const nav={platform:'MacIntel',userAgent:'Mozilla/5.0',maxTouchPoints:5,standalone:false}
 const restore=new Map<string,PropertyDescriptor|undefined>()
 for(const [name,value] of Object.entries({window:win,navigator:nav,matchMedia:()=>display})){
  restore.set(name,Object.getOwnPropertyDescriptor(globalThis,name))
  Object.defineProperty(globalThis,name,{value,configurable:true})
 }
 try{
  const {pwaStatus,onPwaChange,installApp}=await import('../src/pwa')
  assert.deepEqual(pwaStatus(),{installed:false,ios:true,canInstall:false,ready:false,update:false})
  nav.standalone=true
  assert.ok(pwaStatus().installed)
  nav.standalone=false
  nav.maxTouchPoints=0
  assert.equal(pwaStatus().ios,false)
  display.matches=true
  assert.ok(pwaStatus().installed)
  display.matches=false

  let promptCount=0,updates=0
  const stop=onPwaChange(()=>updates++)
  function offer(outcome:'accepted'|'dismissed',legacy=false){
   const userChoice=Promise.resolve({outcome})
   const event=Object.assign(new Event('beforeinstallprompt',{cancelable:true}),{
    userChoice,prompt(){promptCount++;return legacy?undefined:userChoice}
   })
   assert.equal(win.dispatchEvent(event),false)
  }
  offer('dismissed',true)
  assert.equal(updates,1)
  assert.ok(pwaStatus().canInstall)
  const outcome=installApp()
  assert.equal(promptCount,1,'prompt fires within the original gesture')
  assert.equal(await installApp(),'unavailable')
  assert.equal(await outcome,'dismissed')
  assert.equal(pwaStatus().canInstall,false)

  offer('accepted')
  assert.equal(await installApp(),'accepted')
  win.dispatchEvent(new Event('appinstalled'))
  assert.ok(pwaStatus().installed)
  stop()
  const count=updates
  offer('accepted')
  assert.equal(updates,count)
  assert.equal(pwaStatus().canInstall,false)
  assert.equal(await installApp(),'unavailable')
  assert.equal(promptCount,2)
 }finally{
  for(const [name,descriptor] of restore){
   if(descriptor)Object.defineProperty(globalThis,name,descriptor)
   else Reflect.deleteProperty(globalThis,name)
  }
 }
})
