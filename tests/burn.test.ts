import test from 'node:test'
import assert from 'node:assert/strict'
import '../scripts/terrain'
import {Flight} from '../src/sim/flight'
import {burnDelayLimit,startBurn,validateBurn,type BurnOrder} from '../src/sim/burn'
import {elements} from '../src/sim/orbit'
import {cross,v} from '../src/sim/math'
import {instruments} from '../src/sim/telemetry'
import {vehicles,type VehicleId} from '../src/sim/vehicles'
import {configure} from '../src/expedition/survival'
import {startStation} from '../src/expedition/fleet/orbit'
import {startSortie} from '../src/expedition/fleet/sortie'

const order=(along=30,radial=0,normal=0,delay=0):BurnOrder=>({delay,radial,along,normal})
function arm(f:Flight,o=order()){
 assert.equal(startBurn(f,o),'')
 assert.ok(f.ap&&!f.paused&&f.autoTime&&!f.jump)
 return f.guidance!.burnPlan!
}
function fly(f:Flight,dt=.143){
 const plan=f.guidance!.burnPlan!
 for(let i=0;i<6000&&f.ap;i++)f.advance(dt)
 assert.equal(plan.error,'')
 assert.equal(plan.phase,'complete')
 assert.equal(f.s.destroyed,'')
 assert.ok(!f.ap&&!f.s.throttle&&!f.s.burn&&f.actualRate===1)
 assert.equal(f.time,plan.cutoff)
 assert.deepEqual(f.s.p,plan.cutoffP)
 assert.deepEqual(f.s.u,plan.cutoffU)
 assert.ok(plan.ignition>=plan.start+plan.order.delay-1e-6&&plan.cutoff>plan.ignition)
 assert.ok(Math.abs(plan.delivered-plan.total)<1e-7)
 return plan
}
test('Burn requests validate in place, preserving the pilot and any active guidance',()=>{
 const f=new Flight(),period=elements(f.d.b,f.s.p,f.s.u).period
 assert.equal(burnDelayLimit(f),period)
 f.paused=true
 const seed=f.snapshot()
 for(const o of [order(NaN),order(1,Infinity),order(0,0,.001),order(1,0,0,-1),order(1,0,0,period+.01),order(f.s.deltaV,1)]){
  const reason=validateBurn(f,o)
  assert.ok(reason)
  assert.equal(startBurn(f,o),reason)
 }
 assert.deepEqual(f.snapshot(),seed)
 assert.ok(f.paused&&!f.ap)
 const o=order(1,0,0,period),plan=arm(f,o)
 o.along=1000
 assert.equal(plan.order.along,1)
 assert.ok(startBurn(f,order()))
 assert.equal(f.guidance!.burnPlan,plan)
 f.reset()
 assert.equal(plan.phase,'cancelled')
 f.s.u.copy(f.d.n).multiplyScalar(2600)
 f.d=instruments(f.s,f.e)
 assert.match(validateBurn(f,order()),/radial/)
 assert.match(validateBurn(new Flight('earth-entry'),order()),/atmosphere/)
 assert.ok(validateBurn(new Flight('gargantua'),order()))
 startStation(f,'iss')
 assert.match(validateBurn(f,order()),/docking/)
 startSortie(f)
 assert.match(validateBurn(f,order()),/separation/)
})
test('Each signed axis follows the RTN frame at ignition after a real slew and continuous burn',()=>{
 for(const o of [order(-30),order(0,10),order(0,-10),order(0,0,22),order(0,0,-22),order(-4,7,3)]){
  const f=new Flight(),mass=f.s.mass,a=f.s.available,e=f.s.exhaust
  f.s.u.addScaledVector(f.d.n,900)
  f.d=instruments(f.s,f.e)
  const before=f.target
  arm(f,o)
  const p=fly(f)
  assert.equal(f.target,before)
  assert.ok(p.ignition>p.start)
  const r=p.ignitionP!.clone().normalize(),n=cross(r,p.ignitionU!).normalize(),t=cross(n,r)
  const expected=r.multiplyScalar(o.radial).addScaledVector(t,o.along).addScaledVector(n,o.normal)
  assert.ok(expected.normalize().dot(f.s.forward)>.99999999)
  assert.ok(Math.abs(p.cutoff-p.ignition+e*Math.expm1(-p.total/e)/a)<1e-7)
  assert.ok(Math.abs(f.s.mass-mass*Math.exp(-p.total/e))<1e-6)
  assert.ok(Math.abs(f.s.impulse-p.total)<1e-7)
  const pos=p.cutoffP!.clone()
  f.advance(.143)
  assert.deepEqual(p.cutoffP,pos)
  assert.ok(f.s.p.distanceTo(pos)>100)
 }
})
test('Live and worker burns agree after a delayed coast under Earth J2 and third-body gravity',()=>{
 const f=new Flight(),g=Flight.branch(f.snapshot())
 const normal=f.d.normal.clone(),delay=burnDelayLimit(f)*.72
 const o=order(120,-15,47,delay)
 arm(f,o);arm(g,o)
 const a=fly(f,1/60),b=fly(g)
 assert.ok(f.d.b.j2>0)
 assert.ok(normal.angleTo(cross(a.ignitionP!,a.ignitionU!))>.0005)
 assert.ok(Math.abs(a.ignition-delay)<1e-6)
 assert.ok(Math.abs(a.cutoff-b.cutoff)<1e-6)
 assert.ok(f.s.p.distanceTo(g.s.p)<15)
 assert.ok(f.s.u.distanceTo(g.s.u)<.02)
 assert.ok(Math.abs(f.s.prop-g.s.prop)<1e-5)
})
test('Escaping a moon under acceleration limits has an exact cutoff, even at 50,000×',()=>{
 const f=new Flight('moon','starship'),g=Flight.branch(f.snapshot())
 const o=order(f.s.deltaV,0,0,233)
 arm(f,o);arm(g,o)
 f.setRate(50000)
 const a=fly(f,.5),b=fly(g)
 assert.ok(Math.abs(a.cutoff-b.cutoff)<1e-6)
 assert.ok(f.s.p.distanceTo(g.s.p)<2)
 assert.ok(f.s.prop<1e-5)
 assert.ok(elements(f.d.b,f.s.p,f.s.u).e>1)
 assert.equal(burnDelayLimit(f),86400)
 assert.ok(!f.jump&&f.d.id==='moon')
})
test('All ten vehicles can turn from prograde to a tiny retrograde pulse without steering deadlock',()=>{
 for(const id of Object.keys(vehicles) as VehicleId[]){
  const f=new Flight('earth',id)
  arm(f,order(-.01))
  f.setRate(50000)
  const p=fly(f,.5)
  assert.ok(p.ignition<=Math.PI/f.s.spec.slew+4)
  assert.ok(p.cutoff-p.ignition<.08)
  assert.ok(f.s.forward.dot(f.d.pro)<-.999)
 }
})
test('A 40 m orbit at Dimorphos can coast to ignition without bypassing the landing guard on descent',()=>{
 const f=new Flight('dimorphos')
 assert.ok(f.d.height<50)
 const delay=burnDelayLimit(f)/8
 arm(f,order(.01,0,0,delay))
 f.advance(.143)
 assert.ok(f.actualRate>100)
 const p=fly(f)
 assert.ok(Math.abs(p.ignition-p.start-delay)<1e-6)
 assert.ok(f.d.height>10)
 f.reset('dimorphos')
 f.s.u.addScaledVector(f.d.n,-5)
 f.d=instruments(f.s,f.e)
 arm(f,order(.01,0,0,60))
 f.advance(.143)
 assert.equal(f.actualRate,1)
})
test('Low-power faults, empty propellant, engine failure and depleted avionics stop a plan safely',()=>{
 const empty=new Flight()
 empty.s.prop=0
 assert.match(startBurn(empty,order()),/propellant/)
 assert.ok(!empty.ap)
 for(const issue of ['battery','avionics','engine','crew','propellant']){
  const f=new Flight(),h=configure(f.s,true)!
  const plan=arm(f,order(180))
  f.advance(.18)
  assert.ok(plan.delivered>0&&f.s.burn>0)
  const dv=f.s.impulse
  if(issue==='battery')h.battery=0
  if(issue==='avionics')h.health[3]=0
  if(issue==='engine')h.health[0]=0
  if(issue==='crew')h.danger=5
  if(issue==='propellant')f.s.prop=0
  f.advance(.18)
  assert.equal(plan.phase,'failed')
  assert.ok(plan.error&&!f.ap&&!f.s.burn&&!f.s.throttle)
  assert.equal(f.s.impulse,dv)
  assert.ok(startBurn(f,order()))
 }
})
test('Manual override, pause and explicit cutoff work while coasting or thrusting',()=>{
 for(const input of ['cancel','throttle','attitude','turn','translate']){
  const f=new Flight(),p=arm(f,order(120,0,0,input==='turn'?60:0))
  f.advance(.12)
  const t=f.time,dv=f.s.impulse
  f.paused=true;f.advance(.5)
  assert.equal(f.time,t)
  f.paused=false
  if(input==='cancel')f.cancel()
  if(input==='throttle')f.setThrottle(.2)
  if(input==='attitude')f.setAttitude('nadir')
  if(input==='turn')f.axes.x=.25
  if(input==='translate')f.translation.y=1
  f.advance(.01)
  assert.equal(p.phase,'cancelled')
  assert.ok(!f.ap&&f.actualRate===1)
  if(input==='throttle')assert.ok(f.s.impulse>dv&&f.s.throttle===.2)
  else assert.equal(f.s.impulse,dv)
 }
})
test('A coast crossing the lunar sphere of influence never fires in a different frame',()=>{
 const f=new Flight('moon')
 const away=f.e.get('moon').p.clone().sub(f.e.get('earth').p).normalize()
 const side=v().crossVectors(away,f.d.b.pole).normalize()
 f.s.p.copy(away).multiplyScalar(f.d.b.soi-10)
 f.s.u.copy(away).multiplyScalar(100).addScaledVector(side,400)
 f.d=instruments(f.s,f.e)
 const p=arm(f,order(20,0,0,100))
 f.pending={mode:'entry',target:'earth',km:420,vehicle:'pl01'}
 f.advance(.5)
 assert.equal(f.d.id,'earth')
 assert.equal(p.phase,'failed')
 assert.match(p.error,/sphere of influence/)
 assert.ok(!f.ap&&!f.jump&&!f.pending&&!f.s.impulse&&Number.isNaN(p.ignition))
})
test('An optional PL-01 entry starts at cutoff only after a successful local deorbit',()=>{
 for(const action of ['entry','cancel','fault','other body','other vehicle','jump']){
  const f=new Flight(),p=arm(f,order(-135,0,0,60))
  f.pending={mode:action==='jump'?'warp':'entry',target:action==='other body'?'mars':'earth',
   km:f.d.b.orbit/1000,vehicle:action==='other vehicle'?'starship':'pl01'}
  f.advance(.143)
  if(action==='cancel')f.cancel()
  if(action==='fault')f.s.prop=0
  for(let i=0;i<500&&f.guidance?.burnPlan===p;i++)f.advance(.143)
  assert.ok(!f.pending&&!f.jump&&f.s.primary==='earth')
  if(action==='entry'){
   assert.equal(p.phase,'complete')
   assert.equal(f.time,p.cutoff)
   assert.equal(f.guidance?.mode,'entry')
   assert.equal(f.guidance?.target,'earth')
   assert.ok(elements(f.d.b,f.s.p,f.s.u).pe<f.d.b.atmos)
   f.advance(.143)
   assert.ok(f.s.shieldOpen&&!f.s.burn&&!f.jump)
  }else{
   assert.equal(p.phase,action==='cancel'?'cancelled':action==='fault'?'failed':'complete')
   assert.ok(!f.ap)
  }
 }
})
test('Only explicitly armed entry guidance adds a trim burn after a grazing maneuver',()=>{
 for(const enabled of [false,true]){
  const f=new Flight(),p=arm(f,order(-100,0,0,60))
  if(enabled)f.pending={mode:'entry',target:'earth',km:420,vehicle:'pl01'}
  for(let i=0;i<500&&f.guidance?.burnPlan===p;i++)f.advance(.143)
  assert.equal(p.phase,'complete')
  assert.equal(f.time,p.cutoff)
  assert.ok(Math.abs(f.s.impulse-100)<1e-7)
  const peri=elements(f.d.b,f.s.p,f.s.u).pe
  assert.ok(peri>80000&&peri<f.d.b.atmos)
  for(let i=0;i<20;i++)f.advance(.143)
  assert.ok(!f.jump&&f.s.primary==='earth')
  if(enabled){
   assert.equal(f.guidance?.stage,'interface')
   assert.ok(f.s.impulse>120&&f.s.shieldOpen)
  }else{
   assert.ok(!f.ap&&!f.s.burn&&!f.s.shieldOpen)
   assert.equal(f.s.impulse,p.delivered)
  }
 }
})
