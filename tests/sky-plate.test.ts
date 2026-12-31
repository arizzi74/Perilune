import {test,type TestContext} from 'node:test'
import assert from 'node:assert/strict'
import {stat} from 'node:fs/promises'
import sharp from 'sharp'
import {Texture,TextureLoader,type WebGLRenderer} from 'three'
import {assets,Textures} from '../src/view/assets'

const compact=assets+'milkyway1536.webp',full=assets+'milkyway.webp'
const renderer={capabilities:{maxTextureSize:8192,getMaxAnisotropy:()=>8}} as unknown as WebGLRenderer
function maps(t:TestContext,touch=true){
 const fake={matchMedia:()=>({matches:touch}),innerWidth:touch?390:1440,navigator:{}}
 for(const [key,value] of Object.entries(fake)){
  const saved=Object.getOwnPropertyDescriptor(globalThis,key)
  Object.defineProperty(globalThis,key,{configurable:true,value})
  t.after(()=>{if(saved)Object.defineProperty(globalThis,key,saved);else Reflect.deleteProperty(globalThis,key)})
 }
 return new Textures(renderer)
}

test('Compact sky uses a quarter of the atlas pixels and less bandwidth',async()=>{
 const folder='public/maps/'
 const small=folder+'milkyway1536.webp',large=folder+'milkyway.webp'
 const a=await sharp(small).metadata(),b=await sharp(large).metadata()
 assert.deepEqual([a.width,a.height,a.channels],[1536,768,3])
 assert.equal(a.width*2,b.width)
 assert.equal(a.height*2,b.height)
 assert.ok((await stat(small)).size<(await stat(large)).size/2)
})

test('Mobile Auto and Low share a compact sky. 4K overrides resizing and High stays full',async t=>{
 const sky=maps(t),requests:string[]=[],disposed:string[]=[]
 t.mock.method(TextureLoader.prototype,'loadAsync',async(path:string)=>{
  requests.push(path)
  const texture=new Texture()
  texture.addEventListener('dispose',()=>disposed.push(path))
  return texture
 })
 await sky.skyPlate('auto')
 await sky.skyPlate('low')
 assert.deepEqual(requests,[compact])
 // 4K selected, render, restore canvas size, return to HD.
 await sky.skyPlate('auto',true)
 await sky.skyPlate('auto')
 await sky.skyPlate('low')
 await sky.skyPlate('low',false)
 assert.deepEqual(requests,[compact,full,compact])
 assert.deepEqual(disposed,[compact,full])
 await sky.skyPlate('high')
 await sky.skyPlate('high',true)
 await sky.skyPlate('high',false)
 assert.deepEqual(requests,[compact,full,compact,full])
 assert.equal(sky.low.size,1)
 assert.equal(sky.high.size,0)
 assert.equal(sky.values.milkyway.value,sky.low.get('milkyway'))
})

test('Closing Director during 4K preload keeps the original texture and discards late results',async t=>{
 const sky=maps(t),resident=new Texture(),late=new Texture()
 const requests:string[]=[]
 let finish!:(v:Texture)=>void
 const waiting=new Promise<Texture>(resolve=>{finish=resolve})
 t.mock.method(TextureLoader.prototype,'loadAsync',async(path:string)=>{
  requests.push(path)
  return path===full?waiting:resident
 })
 const release=t.mock.method(late,'dispose')
 await sky.skyPlate('auto')
 const job=sky.skyPlate('auto',true)
 for(let i=0;i<5;i++)void sky.skyPlate('auto')
 await sky.skyPlate('auto',false)
 finish(late);await job
 assert.equal(release.mock.callCount(),1)
 assert.deepEqual(requests,[compact,full])
 assert.equal(sky.values.milkyway.value,resident)
})

test('Desktop Auto retains the full plate and a failed compact boot has a fallback',async t=>{
 const sky=maps(t,false),requests:string[]=[]
 t.mock.method(TextureLoader.prototype,'loadAsync',async(path:string)=>{
  requests.push(path)
  if(path===compact)throw Error('Missing sidecar')
  return new Texture()
 })
 t.mock.method(console,'warn',()=>{})
 await sky.skyPlate('auto')
 assert.deepEqual(requests,[full])
 const small=new Textures(renderer)
 await small.skyPlate('low')
 assert.deepEqual(requests,[full,compact,full])
 assert.equal(small.low.get('milkyway'),small.values.milkyway.value)
})

const settle=()=>new Promise<void>(resolve=>setImmediate(resolve))
test('Leaving lunar orbit detaches the high slope texture, including after a failed replacement',async t=>{
 const sky=maps(t),neutral=sky.values.relief.value
 const warnings=t.mock.method(console,'warn',()=>{})
 t.mock.method(TextureLoader.prototype,'loadAsync',async(path:string)=>{
  if(path.endsWith('slope2048.webp'))throw Error('Failed to switch detail')
  const plate=new Texture();plate.name=path;return plate
 })
 await sky.load('moon',512)
 await sky.load('earth',512)
 // At Low the Earth ocean and cloud uniforms reuse the boot maps.
 for(const name of ['ocean','clouds']){
  const texture=new Texture()
  texture.image={width:2048}
  sky.low.set(name,texture)
 }
 for(const failed of [false,true]){
  sky.focus('moon','high')
  await settle()
  const slope=sky.values.relief.value
  assert.equal(slope.name,assets+'slope4096.webp')
  const release=t.mock.method(slope,'dispose')
  if(failed){
   sky.focus('moon','low')
   await settle()
   assert.equal(sky.values.relief.value,slope)
  }
  sky.focus('earth','low')
  await settle()
  assert.equal(sky.high.has('relief'),false)
  assert.equal(release.mock.callCount(),1)
  assert.equal(sky.values.relief.value,neutral)
  assert.equal(sky.values.moon.value,sky.low.get('moon'))
 }
 assert.equal(warnings.mock.callCount(),1)
})

test('A fast flyby drops the high plate before its missing preview arrives',async t=>{
 const sky=maps(t),preview=new Texture(),neutral=sky.values.mars.value
 let deliver!:(v:Texture)=>void
 const pending=new Promise<Texture>(resolve=>{deliver=resolve})
 t.mock.method(TextureLoader.prototype,'loadAsync',async(path:string)=>path.endsWith('mars512.webp')?pending:new Texture())
 sky.focus('mars','high')
 await settle()
 const old=sky.values.mars.value
 assert.notEqual(old,neutral)
 const release=t.mock.method(old,'dispose')
 sky.focus('jupiter','low')
 assert.equal(release.mock.callCount(),1)
 assert.equal(sky.values.mars.value,neutral)
 deliver(preview)
 await settle()
 assert.equal(sky.values.mars.value,preview)
 assert.equal(sky.low.get('mars'),preview)
})
