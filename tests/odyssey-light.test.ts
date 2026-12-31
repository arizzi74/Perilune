import assert from 'node:assert/strict'
import {test} from 'node:test'
import * as T from 'three'
import {createServer} from 'vite'

// Exercise the live sky, the cached WebGL probe and the native uniform
// packer together. Only the texture I/O and the actual draw are stubbed.
test('Jovian illumination and hull reflections follow the same flight',async t=>{
 const vite=await createServer({
  configFile:false,optimizeDeps:{noDiscovery:true},server:{middlewareMode:true,hmr:false,ws:false,watch:null},appType:'custom'
 })
 t.after(()=>vite.close())
 Object.assign(globalThis,{matchMedia:()=>({matches:false}),innerWidth:1280,innerHeight:720})
 t.after(()=>{for(const key of ['matchMedia','innerWidth','innerHeight'])Reflect.deleteProperty(globalThis,key)})
 t.mock.method(globalThis,'fetch',async()=>new Response(new ArrayBuffer(16)))
 t.mock.method(T.TextureLoader.prototype,'load',()=>new T.Texture())
 const {Flight}=await vite.ssrLoadModule('/src/sim/flight.ts') as typeof import('../src/sim/flight')
 const {B}=await vite.ssrLoadModule('/src/sim/world.ts') as typeof import('../src/sim/world')
 const {Celestial}=await vite.ssrLoadModule('/src/view/celestial.ts') as typeof import('../src/view/celestial')
 const {Textures}=await vite.ssrLoadModule('/src/view/assets.ts') as typeof import('../src/view/assets')
 const {Reflections}=await vite.ssrLoadModule('/src/expedition/optics/reflection.ts') as typeof import('../src/expedition/optics/reflection')
 const {packSceneUniforms,SCENE_UNIFORM_SIZE}=await vite.ssrLoadModule('/src/webgpu/materials.ts') as typeof import('../src/webgpu/materials')
 const maps=new Textures({capabilities:{maxTextureSize:2048,getMaxAnisotropy:()=>1}})
 maps.resolveBasins=async()=>{}
 maps.prepareClouds=async()=>{}
 const f=new Flight('jupiter'),sky=new Celestial(maps),camera=new T.PerspectiveCamera(60,1.67,.1,230000)
 const probe=new Reflections(),packed=new Float32Array(SCENE_UNIFORM_SIZE/4)
 let time=0,draws=0,phase=0,radius=0,second=0
 t.mock.method(performance,'now',()=>time)
 const renderer={
  getRenderTarget(){return null},setRenderTarget(){},
  render(scene:T.Scene){
   draws++
   const mesh=scene.children[0] as T.Mesh<T.BufferGeometry,T.ShaderMaterial>
   const u=mesh.material.uniforms
   phase=u.jovian.value.x;radius=u.jovian.value.y;second=u.second.value
  }
 } as unknown as T.WebGLRenderer
 function sample(age:number|null,elapsed=300){
  time+=elapsed
  f.odyssey=age==null?undefined:{chapter:'jupiter',since:f.time-age,guided:false}
  camera.lookAt(f.s.p.clone().negate());camera.updateMatrixWorld()
  sky.update(f,camera,1,true,1,false,true)
  packSceneUniforms(packed,sky.scene,camera,{flight:f,sky})
  probe.update(renderer,f,sky,new T.Color(0xffffff),0)
  assert.ok(Math.abs(phase-packed[70])<1e-6&&Math.abs(radius-packed[71])<1e-6)
  assert.ok(Math.abs(second-packed[67])<1e-6)
  assert.ok(f.d.id!=='sun')
  return sky.planets.get(f.d.id)!
 }
 await t.test('a stationary probe dims, ignites, settles and resets without waiting for motion',()=>{
  assert.ok(sample(null).visible)
  assert.equal(phase,0)
  const normal=packed.slice(48,72)
  const baseline=draws
  sample(1)
  assert.equal(draws,baseline)
  sample(25)
  assert.ok(phase>0&&phase<1)
  sample(56)
  assert.equal(phase,1)
  assert.equal(second,0)
  sample(58,70)
  assert.ok(phase>1&&phase<2&&second>0)
  sample(60,70)
  const burst=second
  assert.equal(sample(61,0).visible,false)
  assert.equal(phase,2)
  sample(96)
  assert.ok(second>0&&second<burst)
  assert.equal(radius,0)
  const settled=draws
  sample(96)
  assert.equal(draws,settled)
  assert.ok(sample(null,0).visible)
  assert.deepEqual(packed.slice(48,72),normal)
 })
 await t.test('moon surfaces receive dawn while the moon itself eclipses the hull on the far side',()=>{
  for(const id of ['europa','io','ganymede','callisto','amalthea','himalia'] as const){
   f.reset(id,'pl01',146000)
   f.s.p.copy(f.e.get('jupiter').p).sub(f.e.get(id).p).setLength(B[id].r+15000)
   f.rebaseOrbit()
   const moon=sample(96)
   assert.ok(moon.visible&&moon.material.uniforms.dawnColor.value.r>0,id)
   assert.ok(second>0,id)
   assert.equal(phase,0)
   assert.ok(Math.abs(radius-B.jupiter.r/f.s.relative(f.e,'jupiter').length())<1e-7,id)
   f.s.p.negate();f.rebaseOrbit()
   sample(96,0)
   assert.equal(second,0,id)
   sample(null,0)
   assert.equal(radius,0,id)
   assert.equal(moon.material.uniforms.dawnColor.value.r,0,id)
  }
 })
 await t.test('a binary system retains its own companion and ordinary probe',()=>{
  f.reset('kepler16b','pl01',146000)
  sample(null)
  assert.ok(second>0)
  const normal=packed.slice(48,72)
  sample(96)
  assert.deepEqual(packed.slice(48,72),normal)
 })
})
