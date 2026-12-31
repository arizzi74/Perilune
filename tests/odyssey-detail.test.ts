import assert from 'node:assert/strict'
import {test} from 'node:test'
import {Group,PerspectiveCamera,Vector3 as V} from 'three'
import {Flight} from '../src/sim/flight'
import {B} from '../src/sim/world'
import {transmit} from '../src/odyssey/contact'
import {detailFrame} from '../src/odyssey/detail'
import {LunarPrism} from '../src/odyssey/lunar-prism'
import {LUNAR_ECLIPSE} from '../src/odyssey/lunar-site'
import {stageMoon,stageSwarm} from '../src/odyssey/stage'
import {ENCLOSURE,SECOND_SUN} from '../src/odyssey/state'
import type {Surface} from '../src/view/surface'

const aspects=[.18,.41,.72,1,16/9,3.8]
const pose=(c:PerspectiveCamera)=>[c.near,c.far,c.fov,...c.position,...c.quaternion,...c.matrixWorld.elements,...c.projectionMatrix.elements]
function valid(c:PerspectiveCamera){
 assert.ok(pose(c).every(Number.isFinite))
 assert.ok(c.near>0&&c.far>c.near&&c.fov>0&&c.fov<120)
 assert.ok(Math.abs(c.quaternion.length()-1)<1e-10)
 const center=c.getWorldDirection(new V()).multiplyScalar(15).add(c.position).project(c)
 assert.ok(Math.abs(center.x)+Math.abs(center.y)<1e-7&&Math.abs(center.z)<1)
}

// Keep real armillary animation and nontrivial scene transforms. Only the
// terrain mesh is replaced by a sloping height function.
function lunar(){
 const f=new Flight(),group=new Group(),monument=new Group(),prism=new LunarPrism()
 assert.ok(stageMoon(f))
 for(let i=0;i<80;i++)f.advance(.25)
 assert.ok(transmit(f))
 group.rotation.set(.46,-1.7,.98);group.position.set(-11,-17,1)
 monument.rotation.y=.78;monument.position.set(45,4,-66)
 group.add(monument);monument.add(prism.group)
 const signal=prism.signal.group
 const surfaceHeight=(x:number,z:number)=>4+.16*(x-45)-.21*(z+66)
 const ground={group,monolith:{group:monument,signal},surfaceHeight} as unknown as Surface
 function set(age:number,quiet=false){
  f.odyssey!.since=f.time-age
  prism.signal.update(age,quiet)
 }
 return {f,ground,group,monument,signal,surfaceHeight,set}
}

test('the lunar close-up frames the actual signal through both local transforms without steering the lander',()=>{
 const {f,ground,group,monument,signal,surfaceHeight,set}=lunar()
 set(7)
 assert.ok(signal.visible)
 const transform=()=>[group,monument,signal].flatMap(o=>[...o.position,...o.quaternion,...o.scale])
 const initial=transform(),saved=JSON.stringify(f.snapshot())
 for(const aspect of aspects){
  const c=new PerspectiveCamera(60,aspect)
  assert.ok(detailFrame(c,f,ground))
  const center=signal.localToWorld(new V()).project(c)
  assert.ok(Math.abs(center.x)+Math.abs(center.y)<1e-9&&Math.abs(center.z)<1)
  if(aspect>=.4)for(const x of [-7.17,7.17]){
   const rim=signal.localToWorld(new V(x,0,0)).project(c)
   assert.ok(Math.abs(rim.x)<1&&Math.abs(rim.y)<1)
  }
  for(const yaw of [-4,0,4])for(const pitch of [-1.34,.3,1.34])for(const zoom of [.49,1,3.35]){
   assert.ok(detailFrame(c,f,ground,yaw,pitch,zoom))
   valid(c)
   const eye=group.worldToLocal(c.position.clone())
   assert.ok(eye.y>=surfaceHeight(eye.x,eye.z)+2.25-1e-8)
   assert.ok(monument.worldToLocal(c.position.clone()).z>=10-1e-8)
  }
 }
 assert.deepEqual(transform(),initial)
 assert.equal(JSON.stringify(f.snapshot()),saved)
})

test('the close-up never jumps when the armillary appears or vanishes, and reduced motion holds the shot',()=>{
 const {f,ground,monument,signal,set}=lunar()
 const c=new PerspectiveCamera(60,.43)
 for(const quiet of [false,true]){
  let previous:V|undefined,still:number[]|undefined,changes=0,visible=false
  for(let i=0;i<=1200;i++){
   set(i/60,quiet)
   assert.ok(detailFrame(c,f,ground,0,0,1,quiet))
   if(signal.visible!==visible){visible=signal.visible;changes++}
   if(previous)assert.ok(c.position.distanceTo(previous)<.5,'camera jump at '+i/60)
   previous=c.position.clone()
   if(quiet){
    still??=pose(c)
    assert.deepEqual(pose(c),still)
   }
  }
  assert.equal(changes,2)
  const {x,y,z}=LUNAR_ECLIPSE
  const aim=monument.localToWorld(quiet?new V(x,y,z):new V(0,20,1)).project(c)
  assert.ok(Math.abs(aim.x)+Math.abs(aim.y)<1e-9)
 }
})

test('the orbital telescope stays ahead of the hull and keeps the disc in view even from the pole',()=>{
 const f=new Flight(),ground={} as Surface
 stageSwarm(f,'starship')
 const pole=B.jupiter.pole.clone()
 for(const n of [f.s.p.clone().normalize(),pole,pole.clone().negate()]){
  for(const r of [1.550001,4.12,26,740,1e7]){
   f.s.p.copy(n).multiplyScalar(r*B.jupiter.r)
   f.rebaseOrbit()
   const start=f.s.p.clone(),axis=f.s.q.clone()
   for(const aspect of aspects){
    const c=new PerspectiveCamera(60,aspect)
    let still:number[]|undefined
    for(const age of [0,3,17,32,38,53,ENCLOSURE-.01,ENCLOSURE,ENCLOSURE+5,SECOND_SUN-.01]){
     f.odyssey!.since=f.time-age
     for(const quiet of [false,true]){
      assert.ok(detailFrame(c,f,ground,0,0,1,quiet))
      valid(c)
      const ray=c.getWorldDirection(new V()),center=f.s.p.clone().negate().normalize()
      assert.ok(ray.dot(center)>0&&ray.clone().cross(center).length()<1/r)
      assert.ok(ray.dot(c.position)>Math.max(f.s.spec.length,f.s.spec.beam))
      if(quiet){
       still??=pose(c)
       assert.deepEqual(pose(c),still)
      }
     }
    }
    for(const yaw of [-8,1])for(const pitch of [-1.34,1.34])for(const zoom of [.49,3.35]){
     assert.ok(detailFrame(c,f,ground,yaw,pitch,zoom))
     valid(c)
    }
   }
   assert.ok(start.equals(f.s.p)&&axis.equals(f.s.q)&&B.jupiter.pole.equals(pole))
  }
 }
})

test('close-up leaves the active camera untouched on departure, unsafe approaches, manual flight and dawn',()=>{
 const {f,ground,monument}=lunar()
 const c=new PerspectiveCamera(42,.56,1,3e6)
 c.position.set(120,-80,40);c.lookAt(12,1,0);c.updateMatrixWorld()
 const unchanged=()=>{
  const initial=pose(c)
  assert.equal(detailFrame(c,f,ground),false)
  assert.deepEqual(pose(c),initial)
 }
 monument.visible=false;unchanged()
 monument.visible=true;f.s.onGround=false;unchanged()
 stageMoon(f);unchanged()
 stageSwarm(f,'pl01',SECOND_SUN);unchanged()
 f.odyssey!.since-=1;unchanged()
 stageSwarm(f)
 f.odyssey!.guided=false;unchanged()
 f.odyssey!.guided=true
 f.s.throttle=.01;unchanged();f.s.throttle=0
 f.s.burn=.011;unchanged();f.s.burn=0
 f.s.destroyed='impact';unchanged();f.s.destroyed=''
 f.jump={} as NonNullable<typeof f.jump>;unchanged();f.jump=undefined
 f.guidance={} as NonNullable<typeof f.guidance>;unchanged();f.guidance=undefined
 f.s.p.set(B.jupiter.r*1.55-1,0,0);f.rebaseOrbit();unchanged()
 f.s.p.x+=1;f.rebaseOrbit()
 assert.ok(detailFrame(c,f,ground))
 valid(c)
})
