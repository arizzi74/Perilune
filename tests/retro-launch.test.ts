import test from 'node:test'
import assert from 'node:assert/strict'
import {Flight} from '../src/sim/flight'
import {B,limits} from '../src/sim/world'
import {instruments} from '../src/sim/telemetry'
import {slot} from '../src/sim/warp'
import {placeSurface} from '../src/expedition/sites'

function fly(f:Flight,dt=.143){
 assert.ok(f.ap,f.events[0]?.text)
 for(let i=0;i<5100&&f.ap;i++)f.advance(dt)
 assert.equal(f.s.destroyed,'')
 assert.ok(!f.ap&&f.events[0]?.kind!=='warn',f.guidance?.label||f.events[0]?.text)
}

// Sample the same time-dependent forces and collision surface without
// waiting for the low-altitude 1× cap on a multi-hour Dimorphos coast.
function clearance(f:Flight,periods:number){
 const {e,s}=f,id=s.primary,dt=f.orbitPeriod/600
 let min=Infinity
 for(let i=0;i<600*periods;i++){
  s.u.addScaledVector(e.gravity(id,s.p,s.u),dt*.5)
  s.p.addScaledVector(s.u,dt)
  e.at(e.time+dt)
  s.u.addScaledVector(e.gravity(id,s.p,s.u),dt*.5)
  s.rebase(e)
  assert.equal(s.primary,id,id+' escaped after '+i+' samples')
  min=Math.min(min,instruments(s,e).height)
 }
 return min
}

test('Phobos and Amalthea stay in orbit after powered relaunch with no station keeping',()=>{
 for(const id of ['phobos','amalthea'] as const){
  const f=new Flight(id)
  f.navigate('land',id);fly(f)
  assert.ok(f.s.onGround&&f.lastContact<1)
  const before=f.s.prop
  f.navigate('launch',id);fly(f,id==='phobos'?.083:.25)
  assert.ok(!f.s.onGround&&!f.s.gearDown&&f.s.prop<before)
  assert.ok(f.d.pro.dot(f.d.east)<-.99)
  assert.ok(Math.abs(f.d.alt/B[id].orbit-1)<.002)
  assert.ok(Math.abs(f.d.tangential/f.d.ve-(id==='phobos'?1.096:1.072))<.002)
  const fuel=f.s.prop,end=f.time+3*f.orbitPeriod
  f.setRate(2000)
  for(let i=0;i<10000&&f.time<end;i++){
   f.advance(.35)
   assert.ok(f.d.height>0&&!f.s.destroyed&&f.d.id===id&&!f.ap,id)
  }
  assert.ok(f.time>=end)
  assert.equal(f.s.prop,fuel)
  f.navigate('land',id);fly(f)
  assert.ok(f.s.onGround&&f.lastContact<1)
 }
})

test('Automatic retrograde launches handle polar sites and selected heights',()=>{
 for(const [id,km,factor] of [['deimos',1,1.022],['mimas',26,1.022],['proteus',35,1.022],['phobos',3.8,.831]] as const){
  const f=new Flight()
  assert.ok(placeSurface(f,id,-90,105))
  f.navigate('orbit',id,km);fly(f)
  assert.ok(Math.abs(f.d.alt/(km*1000)-1)<.002,id)
  assert.ok(Math.abs(f.d.tangential/f.d.ve-factor)<.002,id)
  assert.ok(f.d.pro.dot(f.d.east)<-.99,id)
  assert.ok(clearance(f,3)>0,id)
 }
})

test('Explicit inclination retains the pilot’s chosen prograde launch',()=>{
 const f=new Flight()
 assert.ok(placeSurface(f,'phobos',0,0))
 f.navigate('launch','phobos',1.8,0);fly(f)
 assert.ok(f.d.pro.dot(f.d.east)>.999)
 assert.ok(Math.abs(f.d.tangential/f.d.ve-1)<.003)
})

test('Dimorphos leaves clearance for both PL-01 and the longer Starship',()=>{
 for(const vehicle of ['pl01','starship'] as const){
  const f=new Flight('dimorphos',vehicle)
  f.navigate('land','dimorphos');fly(f)
  f.navigate('launch','dimorphos');fly(f)
  assert.ok(f.d.pro.dot(f.d.east)<-.99)
  assert.ok(clearance(f,6)>0,vehicle)
 }
})

test('Galactica clears Phobos where Auto insertion changes from the Mars line to quadrature',()=>{
 for(const h of [2500,2670,2671,2900]){
  const f=new Flight('phobos','galactica')
  f.e.at(Math.PI/B.phobos.spin)
  const a=slot('phobos',h,f.e,f.time)
  f.s.place('phobos',a.p,a.u,a.q)
  f.d=instruments(f.s,f.e)
  assert.ok(clearance(f,10)>0,String(h))
 }
})

test('Galactica has time to reverse thrust and settle during a local Phobos retarget',()=>{
 const f=new Flight('phobos','galactica')
 const fuel=f.s.prop
 f.navigate('orbit','phobos',2.67);fly(f)
 assert.ok(f.s.prop<fuel&&f.time>72)
 assert.ok(Math.abs(f.d.alt-2670)<3)
 assert.ok(Math.abs(f.d.tangential/f.d.ve-1.106)<.002)
 assert.ok(clearance(f,6)>0)
})

test('Dragon rejects a fuel-starved local retarget before leaving its Mimas parking orbit',()=>{
 const f=new Flight('mimas','dragon')
 f.setRate(2000)
 const end=f.time+.15*f.orbitPeriod
 for(let i=0;f.time<end&&i<1000;i++)f.advance(.35)
 assert.ok(f.time>=end)
 const before=f.snapshot()
 assert.match(f.navigate('orbit','mimas',limits('mimas').max),/propellant/i)
 assert.ok(!f.ap&&!f.jump)
 assert.deepEqual(f.snapshot(),before)
})
