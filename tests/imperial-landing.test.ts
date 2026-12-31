import test from 'node:test'
import assert from 'node:assert/strict'
import {DataTexture,PerspectiveCamera,Vector3} from 'three'
import {createServer} from 'vite'
import {Flight} from '../src/sim/flight'
import {stageVernii} from '../src/imperium/approach'

test('Ix hides the surface only behind closed doors and blends the fill light in both directions',async t=>{
 const vite=await createServer({optimizeDeps:{noDiscovery:true},server:{middlewareMode:true,hmr:false,watch:null},appType:'custom'})
 t.after(()=>vite.close())
 Object.assign(globalThis,{matchMedia:()=>({matches:false})})
 t.after(()=>{Reflect.deleteProperty(globalThis,'matchMedia')})
 const {ImperialLanding}=await vite.ssrLoadModule('/src/view/imperial-landing.ts') as typeof import('../src/view/imperial-landing')
 const f=new Flight(),camera=new PerspectiveCamera(),texture=new DataTexture()
 stageVernii(f)
 const port=f.port!
 // Empty chart and no city construction. Exercise the live lighting and
 // visibility transitions without a renderer or a worker.
 const bytes=new Uint8Array()
 const landing=new ImperialLanding('ix',texture,texture,true,f,{
  id:'ix',sun:new Vector3(0,1,0),low:true,grid:[],textures:[bytes,bytes,bytes,bytes],
  cities:[{parts:{},sunDepth:new Uint8Array(1024**2),roof:new Float32Array()}]
 })
 t.after(()=>{landing.dispose();texture.dispose()})
 t.mock.method(landing.shaft!,'update',()=>{})
 const cull=t.mock.method(landing.ground,'update')
 let depth=0
 t.mock.getter(port,'depth',()=>depth)
 function at(metres:number){
  depth=metres
  const calls=cull.mock.callCount()
  landing.update(f,camera,true)
  assert.equal(landing.occludesSky,depth>=240)
  assert.equal(landing.ground.group.visible,depth<240)
  assert.equal(landing.sites[0].group.visible,depth<240)
  assert.equal(cull.mock.callCount()-calls,Number(depth<240))
  return landing.fill.position.clone()
 }
 const start=at(4),end=new Vector3(45,28,-130)
 assert.ok(at(4.01).distanceTo(start)<.001)
 assert.ok(at(51.5).distanceTo(start.clone().lerp(end,.5))<1e-6)
 for(const d of [239.9,240,960,240,239.9])assert.deepEqual(at(d),end)
 assert.ok(at(4.01).distanceTo(at(4))<.001)
})
