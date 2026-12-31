import '../scripts/terrain'
import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import {MeshBVH} from 'three-mesh-bvh'
import {stagePort} from '../src/imperium/approach'
import {Flight} from '../src/sim/flight'
import {TAU,v} from '../src/sim/math'
import {kiteBench,KiteCrank,kiteMotion} from '../src/sim/kite-flight'
import {ImperialVessel} from '../src/view/imperium/vessel'
import {Penumbra} from '../src/view/imperium/penumbra'
import {Rig} from '../src/view/rig'
import {CockpitDisplays,wingReadout} from '../src/view/cabin-displays'
import {ImperialBridge} from '../src/view/imperium/bridge'

function airborne(){
 const f=new Flight('earth','ornithopter')
 stagePort(f,'arrakis','ornithopter')
 f.s.burn=.52;f.s.load=1.3
 return f
}

test('Kite wings respond to aerodynamic load, glide, flare and propulsion limits',()=>{
 const f=airborne()
 const hover=kiteMotion(f)
 assert.ok(hover.hz>14&&hover.amplitude>.7)
 f.d.mach=.66;f.d.pressure=21000
 const fast=kiteMotion(f)
 assert.ok(fast.amplitude<hover.amplitude)
 const tip=TAU*fast.hz*fast.amplitude*.207*13.81
 assert.ok(Math.hypot(f.d.mach,tip/f.d.air.sound)<=.841)
 f.s.burn=f.s.load=0
 const glide=kiteMotion(f)
 assert.ok(glide.hz<fast.hz&&glide.amplitude<fast.amplitude*.2)
 f.d.height=11;f.d.mach=.041;f.d.vr=-7
 const flare=kiteMotion(f)
 assert.ok(flare.flare>.7&&flare.hz>glide.hz)
 f.d.height=.35
 assert.ok(kiteMotion(f).fold>.99&&kiteMotion(f).amplitude===0)
 f.d.height=20000;f.d.mach=1.12;f.s.burn=1
 assert.equal(kiteMotion(f).amplitude,0)
 assert.equal(kiteMotion(f).fold,1)
 f.reset('moon','ornithopter')
 f.s.burn=1
 assert.equal(kiteMotion(f).amplitude,0)
 assert.ok(kiteBench(.49).amplitude>.99)
 assert.equal(kiteBench(.49,1).amplitude,0)
 assert.equal(kiteBench(0).amplitude,0)
})

test('The crank integrates rate changes and widens its shutter below the sampling limit',()=>{
 let prior=0
 for(const fps of [120,60,30,24,12]){
  const c=new KiteCrank(),owner={}
  c.advance(owner,0,13)
  let at=c.advance(owner,0,13)
  for(let i=1;i<=fps;i++)at=c.advance(owner,i/fps,13+3*i/fps)
  assert.ok(Math.abs(at.phase-Math.PI)<1e-8,'integrated 14½ cycles')
  assert.ok(at.exposure>prior&&at.exposure<=TAU)
  if(fps<=24)assert.ok(at.exposure>.94*TAU)
  prior=at.exposure
  assert.deepEqual(c.advance(owner,1,16),at,'paused frame')
  assert.ok(c.advance({},0,14).phase===0)
 }
})

test('Kite shoulders drive mirrored and opposed pairs. A paused frame keeps the same flex and blur',()=>{
 const f=airborne(),s=new ImperialVessel('ornithopter')
 const blade=(i:number,side='starboard')=>s.group.getObjectByName('Kite · wing '+side+' '+i)!
 const foil=blade(1).children[0].children[0] as T.Mesh
 const p=foil.geometry.getAttribute('position') as T.BufferAttribute
 const shutter=s.group.getObjectByName('Kite · shutter') as T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>
 s.update(f,0,'test')
 const first=p.array.slice()
 f.clock=.25/kiteMotion(f).hz;s.update(f)
 assert.ok(blade(1).rotation.z>.22&&blade(2).rotation.z<-.035)
 for(let i=1;i<=4;i++)assert.equal(blade(i).rotation.z,-blade(i,'port').rotation.z)
 assert.notDeepEqual(first,p.array)
 assert.ok(shutter.visible&&shutter.material.transparent&&!shutter.material.depthWrite)
 const motion=shutter.geometry.getAttribute('position') as T.BufferAttribute
 assert.ok(motion.array.every(Number.isFinite))
 const version=motion.version
 f.paused=true;f.advance(.25);s.update(f)
 assert.equal(motion.version,version)
 f.s.onGround=true;s.update(f)
 assert.ok(!shutter.visible&&foil.castShadow)
})

// Use the deformed vertices of each blade. A single rigid rest-shape
// collision proxy misses the bending tip and changing feather angle.
function flexibleShape(blade:T.Object3D){
 const panels=blade.children[0].children.map(m=>(m as T.Mesh).geometry.attributes.position)
 const points=new T.BufferAttribute(new Float32Array(panels.reduce((total,p)=>total+p.count*3,0)),3)
 const geometry=new T.BufferGeometry().setAttribute('position',points)
 const update=()=>{
  let offset=0
  for(const p of panels){points.array.set(p.array,offset);offset+=p.count*3}
 }
 update()
 const bvh=new MeshBVH(geometry)
 return {geometry,bvh,update(){update();bvh.refit();geometry.computeBoundingBox()}}
}

test('Flexing wings clear their neighbours during each stroke through the fold',()=>{
 const f=airborne(),model=new ImperialVessel('ornithopter')
 const frames=model.group.children.filter(child=>child.name.startsWith('Kite · wing starboard'))
 const shapes=frames.map(flexibleShape),transform=new T.Matrix4()
 const period=1/kiteBench(.5).hz
 f.s.burn=.5
 for(const fold of [0,.08,.17,.27,.39,.45,.7,.85,1]){
  for(let step=0;step<18;step++){
   f.clock+=period/18
   model.update(f,fold,'test')
   model.group.updateMatrixWorld(true)
   for(const shape of shapes)shape.update()
   for(let i=1;i<frames.length;i++){
    transform.copy(frames[i-1].children[0].matrixWorld).invert().multiply(frames[i].children[0].matrixWorld)
    assert.ok(!shapes[i-1].bvh.intersectsGeometry(shapes[i].geometry,transform),'blade '+i+' at '+fold+' and '+step)
   }
  }
 }
})

test('Terrain shadows bound during a fast stroke recover the entire parked silhouette',()=>{
 const f=airborne(),model=new ImperialVessel('ornithopter'),p=f.port!
 const shadow=new Penumbra(true),still=new Penumbra(true)
 const cast=(target:Penumbra)=>{
  p.write(f.s,f.e);p.measure(f);model.update(f)
  target.update(f,model.group,v(.45,.82,.16).normalize(),p.frame,p.p,0)
  return (target.texture.image.data as Uint8Array).slice()
 }
 p.p.set(0,21,0)
 const active=cast(shadow)
 p.landed=true;p.p.y=f.s.spec.gearHeight;f.clock+=1
 const parked=cast(shadow)
 assert.notDeepEqual(parked,active)
 assert.deepEqual(parked,cast(still))
 shadow.dispose();still.dispose()
})

test('The pilot sees the actual foils through both side windows as the engine turns over',()=>{
 const f=airborne(),model=new ImperialVessel('ornithopter'),rig=new Rig()
 rig.camera.aspect=16/9
 rig.update(f,1)
 rig.change('cockpit')
 model.update(f,0,undefined,true)
 model.group.updateMatrixWorld(true)
 const visible=new Set<T.Object3D>()
 model.group.traverseVisible(node=>visible.add(node))
 for(const aspect of [16/9,390/814])for(const sign of [-1,1]){
  rig.camera.aspect=aspect
  rig.yaw=rig.pitch=0
  rig.drag(sign*350,-36)
  rig.update(f,1)
  rig.camera.updateMatrixWorld(true)
  const side=sign<0?'port':'starboard'
  const wing=model.group.getObjectByName('Kite · wing '+side+' 1')!
  const tip=wing.children[0].localToWorld(v(sign*13,0,.2)).project(rig.camera)
  assert.ok(visible.has(wing)&&tip.toArray().every(n=>Math.abs(n)<1),side+' '+tip.toArray())
 }
 assert.match(wingReadout(f),/^1[0-9]\.\d Hz$/)
 f.s.prop=0
 assert.equal(wingReadout(f),'LOCKED')
 f.reset('arrakis','ornithopter')
 assert.equal(wingReadout(f),'LOCKED')
})

test('Arrakis landing stows the foils before touchdown and a powered departure opens them again',()=>{
 const f=airborne(),p=f.port!
 p.guide()
 let flare=false,stowed=false
 for(let i=0;i<200&&!p.landed;i++){
  f.advance(.25)
  const m=kiteMotion(f)
  if(m.flare>.025)flare=true
  if(!p.landed&&m.fold>.96&&m.amplitude===0)stowed=true
 }
 assert.ok(flare&&stowed&&p.landed)
 assert.equal(wingReadout(f),'STOWED')
 p.liftoff()
 for(let i=0;i<16;i++)f.advance(.25)
 const m=kiteMotion(f)
 assert.ok(!p.landed&&m.fold===0&&m.amplitude>.7&&m.hz>14)
})

test('Side gaze below the Kite windows stays inside the pressure shell, including portrait',()=>{
 const bridge=new ImperialBridge('ornithopter',new CockpitDisplays()),f=airborne()
 const ray=new T.Raycaster(v(),v(0,-1),.1,4)
 for(const aspect of [390/814,16/9]){
  bridge.update(f,v(),aspect)
  bridge.group.updateMatrixWorld(true)
  for(let i=0;i<36;i++){
   const azimuth=TAU*i/36
   ray.ray.direction.set(Math.sin(azimuth),-.87,Math.cos(azimuth)).normalize().applyQuaternion(bridge.group.quaternion)
   assert.ok(ray.intersectObject(bridge.group).length,'aspect '+aspect+', bearing '+i*10)
  }
 }
})
