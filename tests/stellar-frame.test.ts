import test from 'node:test'
import assert from 'node:assert/strict'
import {Flight} from '../src/sim/flight'
import {driveLimits,fieldLimit,fieldRadius,fieldStep,sustainedFieldPower} from '../src/sim/drive'
import {instruments} from '../src/sim/telemetry'
import {AU,B,LIGHT_YEAR,farVector,regionOf,systems} from '../src/sim/world'
import {orient,v} from '../src/sim/math'
import {readFlightFile,writeFlightFile} from '../src/expedition/flight-file'
import {systemAt} from '../src/expedition/galaxy/model'
import {toInertial} from '../src/expedition/galaxy/spatial'

test('Long warp steps converge on the same thermally regulated speed used by the forecast',()=>{
 const f=new Flight('earth','enterprise'),{s,e}=f,ray=v(0,1,0)
 s.place('sun',ray.clone().multiplyScalar(15*AU),v(),orient(ray,v(1)))
 for(const level of [1,2,3,4,8]){
  f.setDrive(level);f.setThrottle(1);s.driveHeat=0
  const expected=sustainedFieldPower(s,level)
  for(let i=0;i<8;i++){
   const step=fieldStep(s,e,60,ray)
   assert.ok(step<=driveLimits[level]*60*1.0000001)
   if(i>=6)assert.ok(Math.abs(step/(driveLimits[level]*60)-expected)<1e-5)
  }
 }
})

test('Manual field flight reaches Proxima at the chart distance, keeps target lock and slows above the star',()=>{
 const f=new Flight('earth','enterprise'),{s,e}=f
 const target='proxima'
 const aim=systems.proxima.offset.clone().normalize()
 s.place('sun',aim.clone().multiplyScalar(8*AU),v(),orient(aim,v(0,1)))
 f.d=instruments(s,e)
 f.select(target)
 f.setAttitude('target');f.setDrive(8);f.setThrottle(1)
 const range=f.distance,start=f.time
 const nominal=driveLimits[8]
 assert.ok(range>4.24*LIGHT_YEAR&&range<4.25*LIGHT_YEAR)
 assert.equal(fieldLimit(s,e,.03,s.forward,51000),51000)
 f.advance(.14)
 const coast=s.p.clone()
 f.paused=true;f.advance(.14)
 assert.ok(coast.equals(s.p))
 f.paused=false
 for(let n=0;n<2000&&s.primary==='sun';n++)f.advance(.14)
 assert.equal(s.primary,target)
 assert.equal(s.control,'target')
 assert.ok(!f.jump&&!f.ap&&f.distance<140*AU)
 assert.ok(f.time-start>=f.fieldDistance/nominal)
 assert.ok(Math.abs(range-f.fieldDistance-f.distance)<1000)
 const radius=fieldRadius(s,target)
 for(let n=0;n<80&&f.distance>radius*1.03;n++){
  f.advance(.09)
  assert.ok(f.distance>=radius-1,'avoid passing through the star')
 }
 assert.ok(f.distance<radius*1.03&&s.fieldSpeed<nominal*.001)
 assert.equal(s.destroyed,'')
})

test('Sweeping an unvisited generated system installs only the crossed frame and preserves inertial momentum',()=>{
 const f=new Flight('earth','asterion'),{s,e}=f
 const system=systemAt(39285246318),origin='sun',ray=v(.026,.99,.1).normalize()
 const location=toInertial(system.pos)
 const old=location.clone().sub(e.get(origin).p).addScaledVector(ray,-LIGHT_YEAR*.25)
 s.place(origin,old,v(180,-710,250),orient(ray,v(1)))
 s.control='hold'
 f.d=instruments(s,e)
 const velocity=s.u.clone().add(e.get(origin).v)
 f.setDrive(8);f.setThrottle(1)
 assert.equal(systems[system.region],undefined)
 const dt=12
 const shift=fieldStep(s,e,dt,ray)
 assert.ok(shift>.23*LIGHT_YEAR&&shift<.25*LIGHT_YEAR,'stop before reaching the central star')
 assert.equal(systems[system.region],undefined)
 s.p.addScaledVector(ray,shift)
 const original=s.p.clone()
 s.rebase(e)
 assert.equal(regionOf(s.primary),system.region)
 assert.ok(s.absolute(e).length()<800*AU)
 assert.ok(s.u.clone().add(e.get(s.primary).v).distanceTo(velocity)<1e-8)
 assert.ok(s.absolute(e).sub(e.get(origin).p).add(location).distanceTo(original)<1e6)
 f.setThrottle(0)
 f.d=instruments(s,e)
 const file=readFlightFile(writeFlightFile({state:f.snapshot()}))
 assert.ok(file)
 const g=new Flight()
 assert.ok(g.resumeSnapshot(file.state))
 assert.equal(g.s.primary,s.primary)
 assert.ok(g.s.p.equals(s.p)&&g.s.u.equals(s.u)&&g.paused)
})

test('Near another chart, the barycentric translation cancels before local position and velocity terms',()=>{
 const f=new Flight('caladan','enterprise'),{s,e}=f
 const to='ix',from=s.primary
 s.p.copy(farVector(to,from)).add(v(1.7e13,1.9e13,-2.61e13))
 const displacement=farVector(to,from).sub(s.p)
 const state=e.predict(to,e.time+75)
 const expected=state.p.clone().sub(e.get(from).p).add(displacement)
 assert.ok(s.relative(e,to,e.time+75).distanceTo(expected)<.1)
 assert.ok(s.relativeVelocity(e,to,e.time+75).distanceTo(state.v.sub(e.get(from).v).sub(s.u))<1e-7)
 const before=s.relative(e,to),speed=s.relativeVelocity(e,to),axes=s.q.clone()
 s.p.add(before).add(v(1e9))
 const close=s.relative(e,to)
 s.rebase(e)
 assert.equal(regionOf(s.primary),regionOf(to))
 assert.ok(s.relative(e,to).distanceTo(close)<.02)
 assert.ok(s.relativeVelocity(e,to).distanceTo(speed)<1e-6&&s.q.equals(axes))
 assert.ok(B[s.primary])
})
