import assert from 'node:assert/strict'
import {test,type TestContext} from 'node:test'
import * as T from 'three'
import {Textures} from '../src/view/assets'

const maps=(maxTextureSize=8192)=>new Textures({capabilities:{maxTextureSize,getMaxAnisotropy:()=>8}})
const plate=(width:number)=>new T.Texture({width,height:width/2})

function loader(t:TestContext,load:(filename:string)=>T.Texture|Promise<T.Texture>){
 const requests:string[]=[]
 t.mock.method(T.TextureLoader.prototype,'loadAsync',async (path:string)=>{
  const filename=path.slice(path.lastIndexOf('/')+1)
  requests.push(filename)
  return load(filename)
 })
 t.mock.method(console,'warn',()=>{})
 return requests
}

test('Earth uses the highest available upgrade and keeps its boot map for reuse',async t=>{
 const preview=plate(512),detail=plate(4096)
 const requests=loader(t,name=>{
  if(name==='earth512.webp')return preview
  if(name==='earth4096.webp')return detail
  throw Error('Map unavailable')
 })
 const textures=maps()
 await textures.load('earth',512)
 await textures.load('earth',8192,true)
 await textures.load('earth',8192,true)
 assert.deepEqual(requests,['earth512.webp','earth8192.webp','earth4096.webp'])
 assert.equal(textures.values.earth.value,detail)
 let disposed=false
 detail.addEventListener('dispose',()=>{disposed=true})
 await textures.load('earth',512,true)
 assert.equal(textures.values.earth.value,preview)
 assert.equal(textures.low.get('earth'),preview)
 assert.equal(textures.high.has('earth'),false)
 assert.equal(disposed,true)
 assert.equal(requests.length,3)
})

test('Earth keeps a late boot map and a usable plate survives failed requests',async t=>{
 const preview=plate(512)
 let ready=false
 const requests=loader(t,name=>{
  if(ready&&name==='earth512.webp')return preview
  throw Error('Map unavailable')
 })
 const textures=maps()
 await textures.load('earth',512)
 ready=true
 await textures.load('earth',8192,true)
 assert.deepEqual(requests,['earth512.webp','earth8192.webp','earth4096.webp','earth2048.webp','earth512.webp'])
 assert.equal(textures.low.get('earth'),preview)
 assert.equal(textures.values.earth.value,preview)
 ready=false
 await textures.load('earth',4096,true)
 await textures.load('earth',4096,true)
 assert.deepEqual(requests.slice(5),['earth4096.webp','earth2048.webp'])
 assert.equal(textures.values.earth.value,preview)
})

test('clouds and ocean only request shipped widths within the renderer limit',async t=>{
 const previous=Object.getOwnPropertyDescriptor(globalThis,'document')
 Object.defineProperty(globalThis,'document',{configurable:true,value:{createElement:()=>({getContext:()=>null})}})
 t.after(()=>{
  if(previous)Object.defineProperty(globalThis,'document',previous)
  else Reflect.deleteProperty(globalThis,'document')
 })
 const clouds=plate(2048),ocean=plate(2048)
 const requests=loader(t,name=>{
  if(name==='clouds2048.jpg')return clouds
  if(name==='ocean2048.webp')return ocean
  throw Error('Map unavailable')
 })
 const textures=maps(6144)
 await textures.load('clouds',8192,true)
 await textures.load('ocean',8192,true)
 assert.deepEqual(requests,['clouds4096.jpg','clouds2048.jpg','ocean4096.webp','ocean2048.webp'])
 assert.equal(textures.values.clouds.value,clouds)
 assert.equal(textures.values.ocean.value,ocean)
})

test('a late response cannot replace the map after switching away and back to the same URL',async t=>{
 const preview=plate(2048),stale=plate(8192),updated=plate(8192)
 const releases:Array<(texture:T.Texture)=>void>=[]
 const requests=loader(t,name=>{
  if(name==='earth2048.webp')return preview
  return new Promise<T.Texture>(resolve=>releases.push(resolve))
 })
 const textures=maps()
 const first=textures.load('earth',8192,true)
 await textures.load('earth',2048,true)
 const current=textures.load('earth',8192,true)
 let disposed=false
 stale.addEventListener('dispose',()=>{disposed=true})
 releases[0](stale)
 await first
 assert.equal(disposed,true)
 assert.equal(textures.values.earth.value,preview)
 releases[1](updated)
 await current
 assert.equal(textures.values.earth.value,updated)
 assert.deepEqual(requests,['earth8192.webp','earth2048.webp','earth8192.webp'])
})
