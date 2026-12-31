import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {test} from 'node:test'
import {runInNewContext} from 'node:vm'
import {versionedWorker} from '../scripts/pwa-build.mjs'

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
