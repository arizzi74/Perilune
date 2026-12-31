import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import test from 'node:test'
import {Flight} from '../src/sim/flight'
import {B} from '../src/sim/world'
import {v,cross} from '../src/sim/math'
import {decode} from '../src/expedition/assist/course'
import {approach,coastRate,day,incoming,jovian,observe,orbit,place,RJ,standard} from '../src/expedition/assist/dynamics'
const buffer=readFileSync(new URL('../public/trajectories/jupiter.bin',import.meta.url))
const model=decode(new Uint8Array(buffer).buffer)
test('On a hyperbola, the periapse follows vis-viva and the outgoing ray has the predicted angle and excess speed',()=>{
 for(const rp of [1.50*RJ,2.1*RJ,5*RJ])for(const w of [5000,9700,21000]){
  const arc=orbit(rp,w),asymptote=v(3.2,-4,-1).setLength(w)
  const {state}=incoming(asymptote,rp,v(3,12,-2),.4)
  assert.ok(Math.abs(state(0).v.length()-arc.peak)<1e-8)
  const a=state(-1e10),b=state(1e10)
  assert.ok(Math.abs(a.v.angleTo(b.v)-arc.turn)<1e-7)
  assert.ok(a.v.angleTo(asymptote)<1e-7)
  for(const time of [-2*day,-4500,0,50,2*day]){
   const {p,v:u}=state(time)
   const energy=u.lengthSq()/2-B.jupiter.mu/p.length()
   assert.ok(Math.abs(energy-.5*w*w)<.00001)
   assert.ok(Math.abs(arc.timeAt(p.length())-Math.abs(time))<.001)
   assert.ok(Math.abs(cross(p,u).length()/(arc.b*w)-1)<1e-12)
  }
 }
})
test('A live flyby with the Jovian moons uses zero fuel and exchanges orbital energy in the intended direction',()=>{
 for(const gain of [false,true]){
  const f=new Flight('jupiter')
  const plan=approach({...standard(),gain},jovian(f.e))
  place(f,plan)
  const start=observe(f),fuel=f.s.prop
  let closest=Infinity,exit=start
  for(let i=0;i<800;i++){
   closest=Math.min(closest,f.d.r)
   f.setRate(coastRate(f.d.r));f.advance(.075);exit=observe(f)
   if(exit.radial>0&&exit.r.length()>plan.limit)break
  }
  assert.ok(exit.r.length()>=plan.limit&&exit.radial>0)
  assert.ok(Math.abs(closest/plan.rp-1)<.01)
  assert.ok(Math.abs(exit.excess-start.excess)<200)
  assert.ok((exit.energy-start.energy)*(gain?1:-1)>100e6)
  assert.ok(plan.boost*(gain?1:-1)>8000)
  assert.equal(f.s.prop,fuel)
  assert.equal(f.jump,undefined)
  assert.equal(f.s.destroyed,'')
 }
})
test('Earth departure uses a continuous finite burn on a single 696-day no-jump trajectory',()=>{
 const f=new Flight('moon','starship')
 model.begin(f)
 assert.equal(f.s.vehicle,'pl01');assert.equal(f.d.id,'earth')
 assert.ok(Math.abs(f.d.r-(B.earth.r+420000))<.002)
 assert.ok(f.s.burn>.99)
 const initial=f.s.mass
 model.sample(f,model.burn)
 assert.ok(Math.abs(f.s.exhaust*Math.log(initial/f.s.mass)-model.dv)<1e-6)
 assert.equal(f.s.burn,0)
 const fuel=f.s.prop
 assert.ok(fuel>2200&&fuel<2300)
 model.sample(f,model.peak)
 assert.equal(f.d.id,'jupiter')
 assert.equal(f.jump,undefined)
 assert.equal(f.ap,false)
 assert.ok(Math.abs(f.elapsed/day-696)<.01)
 assert.ok(Math.abs(f.d.r-model.rp)<100)
 assert.ok(Math.abs(f.d.speed-model.speed)<.02)
 assert.ok(model.rp/RJ>2.3&&model.rp/RJ<2.32)
 const branch=Flight.branch(f.snapshot())
 assert.ok(branch.s.p.distanceTo(f.s.p)<1e-6)
 branch.advance(.01)
 assert.equal(branch.s.prop,fuel)
 model.sample(f,model.length)
 assert.equal(f.s.prop,fuel)
 assert.ok(observe(f).radial>0&&f.clockLag>0&&f.shipTime>0)
})
test('Course playback preserves a monotone clock and the interpolated velocities describe actual motion',()=>{
 let last=-1
 for(let i=0;i<=2000;i++){
  const t=model.time(i*model.duration/2000)
  assert.ok(t>last);last=t
  const p=model.state(t)
  assert.ok(p.prop>0)
  if(i>0&&i<2000){
   const measured=model.state(t+.06).p.sub(model.state(t-.06).p).divideScalar(.12)
   assert.ok(measured.distanceTo(p.v)<.07,measured.distanceTo(p.v)+' m/s at '+t)
  }
 }
 assert.equal(model.time(0),0);assert.equal(last,model.length)
 assert.throws(()=>decode(new ArrayBuffer(16)))
 const f=new Flight()
 model.begin(f)
 for(const dayNumber of [94,340,691,696,77,2,0]){
  model.sample(f,dayNumber*day)
  assert.equal(f.time,model.start+dayNumber*day)
  assert.ok(f.s.u.length()>0&&Number.isFinite(f.d.alt)&&f.s.p.length()>0)
 }
})
