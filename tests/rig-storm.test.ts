import test from 'node:test'
import assert from 'node:assert/strict'
import {Flight,soundings} from '../src/sim/flight'
import {giantType} from '../src/sim/giants'
import {RAD,TAU,forward} from '../src/sim/math'
import {Rig} from '../src/view/rig'
import {stormLight,ThunderClock} from '../src/view/weather-clock'

function bearing(f:Flight,rig:Rig){
 const look=forward(rig.camera.quaternion)
 return Math.atan2(look.dot(f.d.north),look.dot(f.d.east))
}
function phone(){
 const rig=new Rig()
 rig.camera.aspect=360/800
 return rig
}

test('Storm bearings survive the first physics tick and keep a discharge in portrait',()=>{
 for(const id of soundings){
  const f=new Flight(`${id}-storm`),start=phone()
  start.update(f,1)
  const expected=bearing(f,start)
  // The recorder can draw before the first tick. Live flight advances
  // before drawing, sometimes after a slow first frame on a phone.
  for(const dt of [1/60,.25]){
   f.advance(dt)
   const live=phone()
   live.update(f,dt)
   assert.ok(Math.abs(bearing(f,live)-expected)<RAD,id)
  }
  const rig=phone()
  rig.update(f,1/60)
  for(let i=0;i<11;i++){f.advance(.235);rig.update(f,.235)}
  assert.ok(stormLight(f.clock,f.d.air.pressure)>.5,id)
  // First active sector in jovian.frag, including the full ±.095 rad
  // random displacement of its center. No graphics context is required.
  const kind=giantType(id),step=TAU/5
  const phase=f.d.b.pole.y>.9999?(kind===5?.146:.057):(kind===1||kind===2?.59:.467)
  const az=bearing(f,rig)+phase
  const offset=az-step*Math.round(az/step)
  const halfField=Math.atan(rig.camera.aspect*Math.tan(.5*rig.camera.fov*RAD))
  assert.ok(offset<0&&Math.abs(offset)+.095<halfField,id+' first cell is outside the portrait view')
  rig.camera.aspect=16/9
  rig.update(f,1/60)
  assert.ok(Math.abs(bearing(f,rig)-expected)<RAD,id+' turned after rotation')
 }
})

test('Early cutaway keeps the storm bearing, and a reset clears it',()=>{
 const f=new Flight('saturn-storm'),rig=phone()
 rig.update(f,1)
 const original=bearing(f,rig)
 f.s.releaseChutes()
 rig.update(f,1)
 assert.ok(Math.abs(original-bearing(f,rig))<1e-6)
 f.reset('uranus-storm')
 const fresh=phone()
 for(const view of [rig,fresh])view.update(f,1/60)
 assert.ok(rig.camera.quaternion.angleTo(fresh.camera.quaternion)<1e-6)
 assert.ok(rig.camera.position.distanceTo(fresh.camera.position)<1e-6)
})

test('A delayed crack and its roll stay at the original cell after a camera turn',()=>{
 const f=new Flight('jupiter-storm'),rig=phone(),thunder=new ThunderClock()
 rig.update(f,1/60)
 const listener={d:f.d,rotation:rig.camera.quaternion}
 const sample=(t:number,paused=false)=>thunder.sample(f.d.id,f.startCount,t,f.d.air.pressure,1000,paused,listener)
 const center=bearing(f,rig)
 assert.equal(sample(2.7).snap,0)
 const first=thunder.direction?.clone()
 assert.ok(first&&Math.abs(first.length()-1)<1e-8)
 const offset=Math.atan2(first.y,first.x)-center
 assert.ok(Math.abs(Math.atan2(Math.sin(offset),Math.cos(offset)))<.25)
 rig.camera.rotateY(Math.PI)
 assert.deepEqual(sample(3.69,true),{snap:0,roll:0})
 assert.ok(sample(3.69).snap>.5)
 assert.deepEqual(thunder.direction,first)
 rig.camera.rotateY(-Math.PI)
 sample(7)
 assert.ok(sample(8.25).snap>.5)
 assert.ok(thunder.direction&&thunder.direction.angleTo(first)>.25)
 assert.ok(sample(19.17).roll>.1)
 assert.deepEqual(thunder.direction,first)
 f.reset('jupiter-storm')
 sample(0)
 assert.equal(thunder.direction,undefined)
})

test('Cutaway pan is bounded, freezes on pause and preserves manual camera input',()=>{
 const f=new Flight('cancrid-storm'),rig=phone(),cam=rig.camera
 rig.update(f,1)
 const initial=bearing(f,rig)
 // Exercise an entire pressure transition in a single render interval.
 f.s.releaseChutes()
 f.d.air.pressure=25e5
 for(let i=0;i<20;i++){
  const before=cam.quaternion.clone()
  rig.update(f,1/30)
  assert.ok(before.angleTo(cam.quaternion)<2*RAD)
 }
 const partial=Math.abs(initial-bearing(f,rig))
 assert.ok(partial>5*RAD&&partial<25*RAD)
 f.paused=true
 const held=cam.clone()
 for(const dt of [1/60,.35,1]){
  rig.update(f,dt)
  assert.ok(cam.position.distanceTo(held.position)<1e-7)
  assert.ok(cam.quaternion.angleTo(held.quaternion)<1e-7)
 }
 rig.drag(45,-18)
 rig.zoomBy(.8)
 rig.update(f,1/60)
 assert.ok(cam.quaternion.angleTo(held.quaternion)>.1)
 assert.ok(cam.position.length()<held.position.length())
 rig.change('chase')
 rig.update(f,1/60)
 assert.ok(cam.quaternion.angleTo(held.quaternion)<1e-6)
 f.paused=false
 for(let i=0;i<90;i++)rig.update(f,1/30)
 assert.ok(Math.abs(initial-bearing(f,rig))>38*RAD)
})

test('Reduced motion removes storm shake and the automatic deep turn',()=>{
 const previous=Object.getOwnPropertyDescriptor(globalThis,'matchMedia')
 try{
  const preference={matches:true}
  const query=(media:string)=>media==='(prefers-reduced-motion: reduce)'?preference:{matches:false}
  Object.defineProperty(globalThis,'matchMedia',{configurable:true,value:query})
  const f=new Flight('hr8799e-storm'),rig=phone()
  rig.update(f,1)
  const held=rig.camera.quaternion.clone(),initial=bearing(f,rig)
  f.s.load=20
  f.clock=.11
  rig.update(f,1/30)
  assert.ok(rig.camera.quaternion.angleTo(held)<1e-7)
  f.s.releaseChutes()
  f.d.air.pressure=140e5
  for(let i=0;i<90;i++){f.clock+=1/30;rig.update(f,1/30)}
  assert.ok(Math.abs(initial-bearing(f,rig))<1e-6)
  // Enabling the preference after a turn must not start a reverse pan.
  f.s.load=1
  preference.matches=false
  for(let i=0;i<120;i++)rig.update(f,1/30)
  const turned=bearing(f,rig)
  assert.ok(Math.abs(initial-turned)>38*RAD)
  preference.matches=true
  for(let i=0;i<60;i++)rig.update(f,1/30)
  assert.ok(Math.abs(turned-bearing(f,rig))<1e-6)
 }finally{
  if(previous)Object.defineProperty(globalThis,'matchMedia',previous)
  else Reflect.deleteProperty(globalThis,'matchMedia')
 }
})
