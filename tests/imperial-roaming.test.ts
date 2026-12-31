import '../scripts/terrain'
import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import {Flight} from '../src/sim/flight'
import {v} from '../src/sim/math'
import {duneVehicles,type DuneVehicle} from '../src/sim/vehicles'
import {canEngageLocal,engageLocal,leavePort,siteFrame,stagePort} from '../src/imperium/approach'
import {outerChart} from '../src/imperium/field'
import {patchSampler} from '../src/view/ground-profile'
import type {ImperiumId} from '../src/imperium/worlds'
import {portSurface,registerPortSurface} from '../src/expedition/surface/port-terrain'
import {PortTerrain} from '../src/view/imperium/terrain-grid'
import {writeFlightFile,readFlightFile} from '../src/expedition/flight-file'
import {instruments} from '../src/sim/telemetry'

function setup(id:ImperiumId,craft:DuneVehicle='ornithopter',x=0,z=477){
 const f=new Flight('earth',craft)
 stagePort(f,id,craft)
 const p=f.port!
 p.p.set(x,40,z)
 p.write(f.s,f.e);p.measure(f)
 return {f,p}
}

test('Field touchdown and lift use the actual terrain and survive a flight-file round trip',()=>{
 for(const [i,id] of (['arrakis','ix','arvon'] as const).entries()){
  const {f,p}=setup(id,duneVehicles[i])
  const terrain=new PortTerrain(p.world,true,new T.ShaderMaterial())
  try{
   registerPortSurface(p,terrain)
   p.heightAt=()=>-Infinity
   const y=portSurface(p,0,p.p.z)
   if(i===0)f.axes.x=-1
   else assert.ok(p.landHere())
   for(let j=0;j<90&&!p.landed;j++)f.advance(.25)
   assert.ok(p.landed&&p.offPad&&!p.remote&&f.s.onGround,id+' '+p.status)
   assert.ok(p.touchdown<1&&Math.abs(f.d.height)<.001)
   assert.ok(p.p.y>=y+f.s.spec.gearHeight-.02)
   assert.ok(!p.useLift()&&!p.startThumper())
   const record=readFlightFile(writeFlightFile({state:f.snapshot()}))
   const g=new Flight()
   assert.ok(record&&g.resumeSnapshot(record.state)&&g.port?.offPad,id)
   assert.ok(g.s.p.distanceTo(f.s.p)<1e-5)
   g.paused=false;g.port.liftoff()
   for(let j=0;j<15;j++)g.advance(.25)
   assert.ok(!g.s.onGround&&!g.port.offPad&&g.d.height>46)
  }finally{terrain.dispose();terrain.material.dispose()}
 }
})

test('Surface clearance protects the coast, delta, Imperial basin, pad lip and occupied ground',()=>{
 for(const [id,x,z,expected] of [
  ['caladan',0,950,'Over water'],['poritrin',0,-451,'Over water'],
  ['arrakis',-6530,-1050,'Over water'],['arrakis',0,114,'Pad edge'],
  ['arrakis',0,477,'Obstructed']
 ] as const){
  const {f,p}=setup(id,'ornithopter',x,z)
  if(expected==='Obstructed')p.heightAt=()=>12
  assert.ok(p.landHere())
  for(let i=0;i<42;i++)f.advance(.25)
  assert.ok(!p.landed&&!f.s.destroyed&&f.d.height>2,id)
  assert.equal(p.status,expected)
  f.axes.y=.2;f.advance(.07)
  assert.ok(!p.settling&&!p.auto)
 }
})

test('Inertial handoff can be re-engaged in place without forcing a guided landing',()=>{
 for(const ship of duneVehicles){
  const {f,p}=setup('arrakis',ship)
  p.p.set(-3100,1900,3800);p.u.set(48,-11,-63);p.yaw=.724
  p.write(f.s,f.e);p.measure(f)
  const position=f.s.p.clone(),velocity=f.s.u.clone(),fuel=f.s.prop,time=f.time
  leavePort(f)
  assert.ok(canEngageLocal(f)&&engageLocal(f))
  assert.ok(!f.ap&&!f.s.onGround&&f.s.p.distanceTo(position)<1e-5&&f.s.u.distanceTo(velocity)<1e-7)
  assert.ok(Math.abs(f.port!.yaw-p.yaw)<1e-8)
  assert.equal(f.time,time);assert.equal(f.s.prop,fuel)
  assert.ok(!canEngageLocal(f))
  f.port!.p.y=12601
  f.advance(.02)
  assert.ok(!f.port&&!canEngageLocal(f))
  f.reset('arrakis',ship)
  assert.ok(!engageLocal(f))
 }
})

test('Non-polar, polar and far-side acquisition preserve inertial state through multiple chart changes',()=>{
 for(const id of ['arvon','ix','arrakis'] as const){
  const {f,p}=setup(id)
  leavePort(f)
  for(const n of [v(1,.2,-.8).normalize(),v(0,-1),v(0,0,1)]){
   const frame=siteFrame(f.e,id)
   f.s.p.copy(n).multiplyScalar(p.r+2100).applyQuaternion(frame)
   f.s.u.setScalar(0)
   f.d=instruments(f.s,f.e)
   f.s.u.copy(f.d.spin).add(v(68,17,5).applyQuaternion(frame))
   f.d=instruments(f.s,f.e)
   const pos=f.s.p.clone(),vel=f.s.u.clone()
   assert.ok(engageLocal(f))
   const q=f.port!
   assert.ok(q.remote&&q.range>p.r)
   assert.ok(pos.distanceTo(f.s.p)<1e-6&&vel.distanceTo(f.s.u)<1e-6)
   for(let i=0;i<9;i++){
    q.p.set(8300,2240,-6241);q.u.set(140.3,-4.75,-119)
    q.write(f.s,f.e);q.measure(f)
    const old=f.s.p.clone(),velocity=f.s.u.clone()
    const above=q.ground(q.p.x,q.p.z)
    assert.ok(Math.abs(above-f.d.ground)<1e-4,id+' ground')
    q.yaw=q.field.recenter(q.p,q.u,q.yaw)
    q.write(f.s,f.e);q.measure(f)
    assert.ok(old.distanceTo(f.s.p)<1e-5&&velocity.distanceTo(f.s.u)<1e-6)
   }
   leavePort(f)
  }
 }
})

test('A direct flight retains thrust through the old range limit and comes home under guidance',()=>{
 const {f,p}=setup('arrakis')
 p.p.set(0,1890,outerChart-13);p.u.set(0,0,171);p.yaw=Math.PI;p.power(.77)
 p.write(f.s,f.e);p.measure(f)
 const start=f.startCount,ship=f.s,prop=ship.prop
 f.advance(.2)
 assert.equal(f.port,p)
 assert.ok(p.remote&&p.range>outerChart&&f.s.throttle===.77&&!f.ap)
 assert.ok(Math.hypot(p.u.x,p.u.z)>170)
 p.guide()
 for(let i=0;i<480&&!p.landed;i++)f.advance(.5)
 assert.ok(p.landed&&!p.remote&&!p.offPad&&!ship.destroyed,p.status+' '+p.range)
 assert.ok(prop>ship.prop&&ship.prop>0&&ship===f.s&&f.startCount===start)
})

test('Across the antipode, the pilot can complete a great circle and recover the original landing chart',()=>{
 const {p}=setup('arvon')
 const r=p.r,span=8200
 const steps=Math.ceil(2*Math.PI/Math.atan(span/r))
 p.p.set(0,1700,0)
 let far=0,last=v(0,1)
 for(let i=0;i<steps;i++){
  p.p.z-=span
  // The gnomonic chart rate is not the physical tangential speed.
  // Request the latter at the sample point, then change coordinates.
  p.u.set(0,0,-200*(1+(p.p.z/r)**2))
  p.yaw=p.field.recenter(p.p,p.u,p.yaw)
  const up=v(p.p.x,r,p.p.z).normalize().applyQuaternion(p.field.rotation)
  assert.ok(last.angleTo(up)*r<=span+.01)
  assert.ok(Math.abs(p.yaw)<1e-8&&Number.isFinite(p.course))
  assert.ok(Math.abs(p.u.z/(1+(p.p.z/r)**2)+200)<1e-8)
  far=Math.max(far,p.range);last=up
 }
 assert.ok(far>Math.PI*r-span&&!p.remote&&p.range<span)
})

test('All three ships can recover an alternate Arrakis district from the far side of the port horizon',()=>{
 for(const [i,craft] of duneVehicles.entries()){
  const {p,f}=setup('arrakis',craft)
  const destination=i%2?'palace':'ruins'
  p.p.set(3200,1925,outerChart+3200)
  p.yaw=p.field.recenter(p.p,p.u,p.yaw)
  assert.ok(p.remote&&p.transfer(destination))
  p.write(f.s,f.e);p.measure(f)
  for(let i=0;i<480&&!p.landed;i++)f.advance(.5)
  assert.ok(p.landed&&!p.remote&&!p.offPad&&!f.s.destroyed,craft+' '+p.status+' '+p.range)
  assert.equal(p.district.id,destination)
  assert.equal(f.arrakisSite,destination)
  assert.ok(p.range<2)
 }
})

test('A remote landing keeps the far-field landing reference after a saved flight is restored',()=>{
 const {p,f}=setup('arrakis')
 leavePort(f)
 f.s.p.copy(v(.49,1,.11).normalize().applyQuaternion(siteFrame(f.e,'arrakis'))).multiplyScalar(p.r+610)
 f.d=instruments(f.s,f.e)
 f.s.u.copy(f.d.spin)
 f.d=instruments(f.s,f.e)
 assert.ok(engageLocal(f))
 const here=f.port!
 here.yaw=.29
 assert.ok(here.landHere())
 for(let i=0;i<150&&!here.landed;i++)f.advance(.25)
 assert.ok(here.offPad&&here.remote&&here.range>2.8e6)
 const other=new Flight()
 assert.ok(other.resumeSnapshot(f.snapshot())&&other.port?.offPad&&other.port.remote)
 assert.ok(other.s.p.distanceTo(f.s.p)<1e-5&&other.d.height===0)
 other.port.liftoff();other.paused=false
 for(let i=0;i<20;i++)other.advance(.25)
 assert.ok(!other.s.onGround&&other.d.height>46)
 other.port.guide()
 assert.ok(other.port.auto&&!other.port.settling)
})

test('Moving terrain and ship radar agree across the transition to the rolling horizon',()=>{
 for(const id of ['arrakis','ix','arvon'] as const){
  const {f,p}=setup(id)
  const terrain=new PortTerrain(p.world,true,new T.ShaderMaterial())
  try{
   registerPortSurface(p,terrain)
   for(const radius of [12900,15100,15600,16400,18900,20600,outerChart-1]){
    p.p.set(.8*radius,1850,.6*radius)
    p.write(f.s,f.e);p.measure(f)
    const basis=f.e.axes(id)
    const local=(u:T.Vector3)=>v(u.dot(basis.x),u.dot(basis.y),u.dot(basis.z))
    const sample=patchSampler(id,{x:local(f.d.east),y:local(f.d.n),z:local(f.d.north).negate()},p)
    assert.ok(Math.abs(sample(0,0).height-f.d.ground)<1e-4,id+' '+radius)
   }
  }finally{terrain.dispose();terrain.material.dispose()}
 }
})
