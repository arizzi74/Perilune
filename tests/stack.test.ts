import {test} from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {v} from '../src/sim/math'
import {LaunchStack,stackViews} from '../src/expedition/ascent/stack'
import {LaunchPhysics} from '../src/expedition/ascent/physics'
import {ports} from '../src/expedition/ascent/stack-hardware'
import {engineBanks} from '../src/expedition/ascent/stack-plume'
import {Flight} from '../src/sim/flight'
import {recovery} from '../src/expedition/ascent/relaunch'
import type {StackFrame} from '../src/expedition/ascent/contract'

const camera=new T.PerspectiveCamera(),sun=v(.3,.4,-.86).normalize()
function frame(f:LaunchPhysics):StackFrame{
 return {time:f.time,alt:f.alt,throttle:f.throttle,dt:.05,boosterAlt:f.booster.alt,
  boosterThrottle:f.booster.throttle,hotAt:f.hotAt,separationTime:f.separatedAt,separated:f.separated,
  camera,sun,mach:f.mach,dynamicPressure:f.dynamicPressure}
}
test('Six upper and 33 lower nozzles have positive clearance inside the skirt',()=>{
 for(const upper of [false,true]){
  const bells=ports(upper)
  assert.equal(bells.length,upper?6:33)
  for(const [i,b] of bells.entries()){
   assert.ok(Math.hypot(b.p[0],b.p[1])+b.r<=4.49)
   assert.ok(b.p[2]<=(upper?26:35.5))
   for(const a of bells.slice(0,i)){
    assert.ok(Math.hypot(b.p[0]-a.p[0],b.p[1]-a.p[1])>b.r+a.r)
   }
  }
 }
})

test('Cargo doors clear the release path and close on replay',()=>{
 const f=new Flight()
 f.s.onGround=true
 const a=new LaunchPhysics(f.time,recovery(f)),stack=new LaunchStack(true,true)
 try{
  const doors=stack.ship.children.filter(o=>o.name==='Payload door')
  assert.equal(doors.length,2)
  stack.update(frame(a))
  assert.ok(doors.every(door=>!door.rotation.x))
  a.advance(700)
  assert.equal(a.stage,'orbit')
  stack.update({...frame(a),openBay:true})
  const [lo,hi]=doors.map(door=>new T.Box3().setFromObject(door))
  assert.ok(lo.max.y<-4&&hi.min.y>4)
  stack.update({...frame(a),openBay:false})
  assert.ok(doors.every(door=>!door.rotation.x))
 }finally{stack.dispose()}
})
test('Stage geometry, bank firing and exhaust follow the live launch clock',()=>{
 const f=new LaunchPhysics(),stack=new LaunchStack(true),banks=v()
 const {booster,ship}=stack
 try{
  const a=new T.Box3().setFromObject(booster),b=new T.Box3().setFromObject(ship)
  assert.deepEqual([a.min.z,a.max.z,b.min.z,b.max.z],[-35.5,35.5,-26,26])
  assert.equal(61.5+a.min.z,b.max.z)
  const core=booster.getObjectByName('Chamber jets') as T.InstancedMesh
  const upper=ship.getObjectByName('Chamber jets') as T.InstancedMesh
  const cold=booster.getObjectByName('Propellant conditioning')!
  const ring=booster.getObjectByName('Hot staging • shield deflection')!
  const points:T.PointLight[]=[]
  ship.traverse(obj=>{if(obj instanceof T.PointLight)points.push(obj)})
  assert.equal(points.length,1)
  let staging=false,centre=false,released=false
  for(let i=0;i<875;i++){
   const h=frame(f)
   const pos=f.p.clone(),q=f.q.clone()
   booster.position.subVectors(f.booster.p,f.p)
   booster.quaternion.copy(f.booster.q);ship.quaternion.copy(q)
   stack.update(h)
   assert.deepEqual(f.p,pos);assert.deepEqual(f.q,q)
   assert.equal(cold.visible,f.time<5.7)
   assert.equal(core.visible,f.booster.throttle>.00005)
   assert.equal(upper.visible,f.throttle>.00005)
   assert.equal(core.count,core.visible?33:0)
   assert.equal(upper.count,upper.visible?6:0)
   assert.ok(points[0].visible&&Number.isFinite(points[0].intensity))
   engineBanks(banks,h,false)
   assert.ok(Math.abs((banks.x*3+banks.y*10+banks.z*20)/33-h.boosterThrottle)<1e-10)
   if(f.stage==='hot'&&f.time>f.hotAt+1&&f.time<f.hotAt+1.6){
    assert.ok(core.visible&&upper.visible&&ring.visible)
    assert.ok(banks.x>.99&&banks.y<1e-12&&banks.z<1e-12)
    centre=true
   }
   if(f.stage==='hot')staging=true
   if(f.separated&&f.time>f.separatedAt+4){
    assert.ok(!ring.visible&&!core.visible&&upper.visible)
    released=true
    break
   }
   f.advance(.2)
  }
  assert.ok(staging&&centre&&released)
  // Restart without constructing a new mesh or leaving an active plume.
  stack.update(frame(new LaunchPhysics()))
  assert.ok(!upper.visible&&!core.visible&&!ring.visible&&cold.visible)
  assert.equal(points[0].intensity,0)
 }finally{stack.dispose()}
})
test('The booster camera sees the departing upper stage clear of the hot ring',()=>{
 const f=new LaunchPhysics(),m=stackViews.interstage
 while(!f.separated&&f.time<170)f.advance(.25)
 assert.ok(f.separated)
 const cam=new T.PerspectiveCamera(m.fov,9/16,.04,45000)
 cam.position.copy(m.eye);cam.up.copy(m.up);cam.lookAt(m.target);cam.updateMatrixWorld()
 for(let t=2.8;t<9.5;t+=.25){
  f.advance(t+f.separatedAt-f.time)
  const centre=f.p.clone().sub(f.booster.p).applyQuaternion(f.booster.q.clone().invert())
  const p=centre.clone().project(cam)
  assert.ok(Math.abs(p.x)<.75&&Math.abs(p.y)<.75)
  const cross=m.eye.clone().lerp(centre,(-35.5-m.eye.z)/(centre.z-m.eye.z))
  assert.ok(Math.hypot(cross.x,cross.y)>4.55)
 }
})
