import assert from 'node:assert/strict'
import {test} from 'node:test'
import {RepeatWrapping,Texture,TextureLoader} from 'three'
import {createServer} from 'vite'

test('First ground approach retires the 1×1 GPU storage when soil maps finish loading',async t=>{
 const vite=await createServer({
  configFile:false,optimizeDeps:{noDiscovery:true},server:{middlewareMode:true,hmr:false,ws:false,watch:null},appType:'custom'
 })
 t.after(()=>vite.close())
 for(const [key,value] of Object.entries({matchMedia:()=>({matches:false}),innerWidth:390,innerHeight:844})){
  const old=Object.getOwnPropertyDescriptor(globalThis,key)
  Object.defineProperty(globalThis,key,{configurable:true,value})
  t.after(()=>{if(old)Object.defineProperty(globalThis,key,old);else Reflect.deleteProperty(globalThis,key)})
 }
 const {Surface}=await vite.ssrLoadModule('/src/view/surface.ts') as typeof import('../src/view/surface')
 const noise=new Texture(),ground=new Surface(noise)
 const disposed:Texture[]=[]
 noise.addEventListener('dispose',()=>disposed.push(noise))
 type SoilImage={width:number,height:number}
 const requests:{id:string,texture:Texture<SoilImage>,resolve:()=>void}[]=[]
 t.mock.method(TextureLoader.prototype,'load',(path:string,ready:(texture:Texture)=>void)=>{
  const texture=new Texture<SoilImage>()
  texture.addEventListener('dispose',()=>disposed.push(texture))
  requests.push({id:path.split('/').pop()!,texture,resolve(){
   // Mirror TextureLoader's ordering. On a slow network the terrain has
   // already rendered once with a neutral map by this point.
   texture.image={width:1536,height:1536}
   texture.needsUpdate=true
   ready(texture)
  }})
  return texture
 })
 Object.defineProperty(globalThis,'document',{configurable:true,value:{
  createElement:()=>({getContext:()=>({fillRect(){}})})
 }})
 t.after(()=>{Reflect.deleteProperty(globalThis,'document')})
 const done=ground.preload()
 assert.equal(ground.preload(),done)
 assert.deepEqual(requests.map(r=>r.id),['lunar.webp','stone.webp'])
 for(const {texture} of requests){
  assert.deepEqual([texture.image.width,texture.image.height],[1,1])
  assert.equal(texture.wrapS,RepeatWrapping)
  texture.anisotropy=4
 }
 assert.equal(disposed.length,0)
 requests[1].resolve()
 assert.equal(disposed.length,1)
 assert.equal(disposed[0],requests[1].texture)
 requests[0].resolve()
 await done
 assert.equal(disposed.length,2)
 assert.equal(disposed[1],requests[0].texture)
 for(const {texture} of requests){
  assert.deepEqual([texture.image.width,texture.image.height],[1536,1536])
  assert.equal(texture.anisotropy,4)
  assert.ok(texture.version>=2)
 }
})
