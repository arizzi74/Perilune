import '../scripts/terrain'
import test from 'node:test'
import assert from 'node:assert/strict'
import {Flight} from '../src/sim/flight'
import {G0,right,v} from '../src/sim/math'
import {Craft,DRY,PROPELLANT,EXHAUST,THRUST} from '../src/sim/ship'
import {vehicleIds,vehicles} from '../src/sim/vehicles'
import {B} from '../src/sim/world'
import {compactReadings} from '../src/sim/telemetry'
import {pointJump,validMapJump} from '../src/sim/map-jump'
import {JUNCTION} from '../src/sim/warp'
import {podOffset} from '../src/sim/carrier'

test('Each hull budgets thrust, propellant and angular control independently',()=>{
 const original=new Craft()
 assert.equal(original.vehicle,'pl01')
 assert.equal(original.mass,DRY+PROPELLANT)
 assert.equal(original.available,THRUST/original.mass)
 assert.equal(original.deltaV,Math.log(original.mass/DRY)*EXHAUST)
 let previous=Infinity
 for(const vehicle of vehicleIds){
  const s=new Craft(vehicle),spec=vehicles[vehicle]
  assert.equal(s.spec,spec)
  const m=spec.dry+spec.propellant,dv=s.deltaV
  assert.equal(s.mass,m)
  assert.equal(dv,Math.log(m/spec.dry)*s.exhaust)
  const delivered=s.impulseFor(s.available,1.25)
  assert.ok(Math.abs((m-s.mass)-spec.thrust*1.25/(spec.isp*G0))<1e-5)
  assert.ok(Math.abs(delivered+s.deltaV-dv)<1e-8)
  const remaining=s.prop
  s.control='free'
  s.orient(.05,v(1))
  assert.ok(s.omega.x>0&&s.omega.x<previous)
  assert.ok(s.prop<remaining)
  previous=s.omega.x
 }
})

test('Vehicle selection persists on restart, forecasts and navigation courses',()=>{
 const f=new Flight('earth','starship')
 f.reset('moon')
 assert.equal(f.s.vehicle,'starship')
 assert.equal(f.d.contact,29)
 f.s.impulseFor(3,10)
 const state=structuredClone(f.snapshot()),copy=Flight.branch(state)
 assert.deepEqual(copy.snapshot(),state)
 copy.s.impulseFor(1,1)
 assert.ok(f.s.prop>copy.s.prop)
 let route=''
 f.course=course=>{route=course.vehicle!}
 f.navigate('warp','mars')
 assert.equal(route,'starship')
 f.reset('earth','galactica')
 assert.equal(f.s.vehicle,'galactica')
 assert.match(f.navigate('land','moon'),/PL-01/)
 assert.match(f.navigate('entry','earth'),/PL-01/)
 assert.ok(!f.ap)
 f.reset('earth-entry')
 assert.equal(f.s.vehicle,'pl01')
 assert.match(f.events[0].text,/PL-01/)
 f.reset('saturn-storm','starship')
 assert.equal(f.s.vehicle,'pl01')
 assert.equal(f.s.chuteStage,2)
 f.reset('jupiter','starship')
 assert.match(f.navigate('entry','jupiter'),/PL-01/)
 assert.match(f.setParachutes(true),/no parachute/)
 assert.ok(!f.ap&&!f.s.chuteStage)
})

test('Carrier undocking, coasting and recovery preserve time, both budgets and the lander’s condition',()=>{
 const f=new Flight('earth','galactica'),mother=f.s
 f.advance(.143)
 const initialTime=f.time,initialMass=mother.mass
 assert.ok(f.canDeployLander,f.landerUnavailable)
 const point=mother.p.clone().addScaledVector(right(mother.q),podOffset)
 f.deployLander()
 assert.equal(f.time,initialTime)
 assert.equal(f.carrier,mother)
 assert.equal(f.s.vehicle,'pl01')
 assert.ok(f.s.p.distanceTo(point)<1e-6)
 assert.ok(Math.abs(f.carrierSpeed-.2)<1e-8)
 assert.ok(mother.mass+f.s.mass<initialMass)
 const fuel=f.s.prop
 f.s.ablation=.1
 const original=structuredClone(f.snapshot()),copy=Flight.branch(original)
 assert.deepEqual(copy.snapshot(),original)
 copy.setRate(100);copy.advance(.2)
 assert.ok(mother.p.distanceTo(copy.carrier!.p)>100000)
 assert.deepEqual(f.snapshot(),original)
 f.setRate(100);f.advance(.2)
 const time=f.time,mass=f.s.mass+mother.mass
 assert.ok(f.canRecoverLander,f.recoveryUnavailable)
 f.recoverLander()
 assert.equal(f.time,time)
 assert.equal(f.s,mother)
 assert.equal(f.carrier,undefined)
 assert.ok(Math.abs(f.s.mass-mass)<1e-5)
 assert.equal(f.s.prop,vehicles.galactica.propellant)
 const second=Flight.branch(structuredClone(f.snapshot()))
 second.deployLander()
 assert.ok(second.s.prop<fuel&&second.s.ablation===.1)
})

test('Deployment and recovery need a safe coast and a local low-speed rendezvous',()=>{
 const f=new Flight('earth','galactica')
 f.setThrottle(.4)
 assert.match(f.deployLander(),/Coast/)
 f.setThrottle(0)
 f.navigate('warp','mars')
 assert.ok(!f.canDeployLander)
 f.cancel()
 f.deployLander()
 f.s.u.x+=10
 assert.match(f.recoverLander(),/velocity/)
 f.s.u.x-=10;f.s.p.y+=500
 assert.match(f.recoverLander(),/100 m/)
 f.navigate('warp','moon')
 for(let i=0;i<50&&f.ap;i++)f.advance(.1)
 assert.equal(f.s.primary,'moon')
 assert.equal(f.carrier?.primary,'earth')
 assert.ok(f.carrierDistance>300e6&&!f.canRecoverLander)
 assert.ok(f.canRendezvous,f.rendezvousUnavailable)
 f.rendezvousCarrier()
 f.advance(.25)
 f.cancel()
 assert.equal(f.s.primary,'moon')
 assert.ok(!f.canRecoverLander)
 f.rendezvousCarrier()
 for(let i=0;i<50&&f.ap;i++)f.advance(.1)
 assert.equal(f.s.primary,'earth')
 assert.ok(f.canRecoverLander,f.recoveryUnavailable)
 const tiny=new Flight('bennu','galactica')
 assert.ok(tiny.d.height>0&&!tiny.canDeployLander)
 assert.match(tiny.navigate('warp','dimorphos'),/PL-01/)
 assert.equal(new Flight('dimorphos','galactica').s.vehicle,'pl01')
})

test('Tides in orbital flight, map jumps and radial free fall use the full hull length',()=>{
 const b=B.cygnus
 for(const vehicle of vehicleIds){
  const f=new Flight('cygnus',vehicle)
  const tidal=compactReadings(f.d).tideMS2
  assert.equal(tidal,2*b.mu*f.s.spec.length/f.d.r**3)
  const point=pointJump('cygnus',v(b.r+25e6),v(0,1))
  const permitted=2*b.mu*vehicles[vehicle].length/point.p.length()**3<=9*G0
  assert.equal(validMapJump(point,f.e,JUNCTION,vehicle),permitted)
  f.enterHorizon('cygnus')
  const fall=f.plunge!
  if(vehicle==='pl01')assert.equal(fall.startRs,270)
  assert.ok(fall.tideMS2<9*G0)
  assert.equal(fall.span,f.s.spec.length)
  for(let i=0;i<400&&!fall.hullLost;i++)f.advance(.1)
  assert.ok(fall.hullLost&&!fall.crossed)
  assert.ok(Math.abs(fall.tideMS2/compactReadings(f.d).tideMS2-1)<1e-8)
 }
})

test('A lunar sortie returns to a moving carrier through a separate rendezvous and boarding action',()=>{
 const f=new Flight('moon','galactica'),mother=f.s
 const complete=()=>{
  assert.ok(f.ap,f.events[0]?.text)
  for(let i=0;i<1900&&f.ap;i++)f.advance(.143)
  assert.ok(!f.s.destroyed&&!f.ap,f.s.destroyed||f.guidance?.label)
 }
 f.deployLander()
 assert.ok(!f.canRendezvous&&f.canRecoverLander)
 f.navigate('land','moon')
 assert.ok(!f.canRendezvous)
 complete()
 assert.ok(f.s.onGround)
 assert.match(f.rendezvousCarrier(),/Launch/)
 f.navigate('launch','moon')
 complete()
 assert.ok(!f.s.onGround&&f.carrierDistance>1000&&!f.canRecoverLander)
 const time=f.time,p=f.s.prop,m=mother.prop,where=mother.p.clone()
 assert.ok(f.canRendezvous,f.rendezvousUnavailable)
 f.rendezvousCarrier()
 assert.ok(f.jump?.rendezvous&&!f.canRecoverLander)
 complete()
 assert.ok(f.time>time&&mother.p.distanceTo(where)>1000)
 assert.ok(f.s.vehicle==='pl01'&&f.carrier===mother)
 assert.ok(f.canRecoverLander,f.recoveryUnavailable)
 assert.ok(Math.abs(f.carrierPortDistance-30)<1)
 assert.equal(f.s.prop,p)
 assert.equal(mother.prop,m)
 f.recoverLander()
 assert.ok(f.s===mother&&!f.carrier)
 f.deployLander()
 assert.ok(f.s.prop<p&&f.s.prop>p-10)
})
