import '../scripts/terrain'
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Flight} from '../src/sim/flight'
import {forecast} from '../src/sim/forecast'
import {vehicleIds} from '../src/sim/vehicles'
import {v} from '../src/sim/math'
import {beginRescue} from '../src/expedition/fleet/rescue'
import {setAssist,relativePort,startStation,endApproach} from '../src/expedition/fleet/orbit'
import {recoveryHeight} from '../src/expedition/fleet/earth-return'

function fly(f:Flight,h=.143){
 assert.ok(f.ap,f.events[0]?.text)
 for(let n=0;n<6000&&f.ap;n++)f.advance(h)
 assert.equal(f.s.destroyed,'')
 assert.ok(!f.ap&&f.events[0].kind!=='warn',f.guidance?.label||f.events[0].text)
}

test('loaded Eagle brakes early on low-gravity moons, Ceres and rotating Eros',()=>{
 for(const id of ['enceladus','mimas','miranda','ceres','rhea','eros'] as const){
  const f=new Flight(id,'eagle')
  f.navigate('land',id);fly(f)
  assert.ok(f.s.onGround&&f.s.prop>0&&f.lastContact<1.6,id)
  const spot=f.s.p.clone()
  f.navigate('launch',id);fly(f)
  assert.ok(!f.s.onGround&&f.s.prop>0&&f.d.alt>1000,id)
  assert.deepEqual(f.s.descent?.p,spot.toArray())
  assert.ok(!f.s.gearDown)
  assert.match(f.navigate('land',id),/no landing gear/i)
 }
})

test('Kestrel targets powered lunar injection and a high Earth capture, without refueling or entry',()=>{
 const f=new Flight('earth','nuclear')
 const initial=f.s.prop,dv=f.s.deltaV
 const expected=forecast({seed:f.snapshot(),course:{mode:'transfer',target:'moon',km:100},trajectory:false})
 assert.equal(expected.error,'')
 assert.equal(expected.advisory,'')
 f.navigate('transfer','moon')
 const t=f.guidance?.transfer
 assert.ok(t&&t.burn.length()>3400&&t.burn.length()<4000)
 fly(f)
 assert.ok(f.s.primary==='moon'&&Math.abs(f.d.alt-100000)<200)
 assert.ok(Math.abs(f.s.deltaV-expected.remaining)<1)
 assert.ok(f.s.prop<initial&&dv-f.s.deltaV>4500)
 const fuel=f.s.prop
 f.navigate('return','earth')
 assert.equal(f.guidance!.altitude,recoveryHeight)
 fly(f)
 assert.equal(f.s.primary,'earth')
 assert.ok(Math.abs(f.d.alt-recoveryHeight)<200)
 assert.ok(f.s.deltaV>1900&&f.s.prop<fuel&&!f.s.offloaded&&!f.s.ablation)
 assert.match(f.navigate('entry','earth'),/orbital operations/)
})

test('fuel floors protect both Kestrel legs and manual input interrupts a long burn',()=>{
 for(const id of ['earth','moon'] as const){
  const f=new Flight(id,'nuclear')
  f.s.prop=500
  const before=f.snapshot()
  const msg=id==='earth'?f.navigate('transfer','moon'):f.navigate('return','earth')
  assert.match(msg,/Δv|propellant/)
  assert.deepEqual(f.snapshot(),before)
  assert.ok(!f.ap)
 }
 const f=new Flight('earth','nuclear')
 f.navigate('transfer','moon')
 for(let n=0;n<400&&f.s.burn<.1;n++)f.advance(.14)
 assert.ok(f.s.burn>.1)
 const fuel=f.s.prop,p=f.s.p.clone()
 f.translation.z=1;f.advance(.05)
 assert.ok(!f.ap&&f.s.prop<fuel&&f.s.throttle===0)
 assert.ok(f.s.p.distanceTo(p)>50&&f.s.p.distanceTo(p)<500)
})

test('manual handoff, reacquisition and out-of-fuel exit remain available during approach',()=>{
 for(const id of ['dragon','shuttle','nuclear'] as const){
  const f=new Flight()
  startStation(f,'iss',id)
  const {s}=f,t=s.station!
  setAssist(f,true);f.setRate(5);f.advance(.2)
  f.translation.x=.4;f.advance(.1)
  assert.ok(!t.assist&&f.actualRate===1)
  f.translation.setScalar(0)
  setAssist(f,true);f.setRate(5)
  for(let n=0;n<490&&!t.docked;n++)f.advance(.17)
  assert.ok(t.docked&&relativePort(s,t).range<1e-6,id)
  endApproach(f)
  assert.equal(s.station,t)
  startStation(f,'iss',id)
  f.s.prop=.001
  setAssist(f,true);f.advance(.1)
  assert.equal(f.s.prop,0)
  assert.ok(!f.s.station!.assist)
  assert.match(f.events[0].text,/propellant exhausted/)
  const u=f.s.u.clone(),p=f.s.p.clone(),mass=f.s.mass
  endApproach(f)
  assert.equal(f.s.station,undefined)
  assert.ok(u.equals(f.s.u)&&p.equals(f.s.p)&&mass===f.s.mass)
  beginRescue(f)
  assert.ok(f.s.rescue)
 }
})

test('all hulls change orbit and reach another planet without a tank reset',()=>{
 for(const id of vehicleIds){
  const f=new Flight('earth',id)
  f.navigate('orbit','earth',470)
  fly(f,.2)
  assert.ok(Math.abs(f.d.alt-470000)<900,id)
  const mass=f.s.mass,prop=f.s.prop
  f.navigate('warp','mars')
  fly(f,.2)
  assert.ok(f.s.primary==='mars'&&f.s.vehicle===id)
  assert.equal(f.s.prop,prop)
  assert.equal(f.s.mass,mass)
  const start=f.s.u.clone()
  f.translation.copy(v(1));f.advance(.125)
  assert.ok(f.s.prop<prop&&f.s.u.distanceTo(start)>.05)
 }
})
