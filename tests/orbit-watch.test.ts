import assert from 'node:assert/strict'
import {test} from 'node:test'
import {Flight} from '../src/sim/flight'
import {B} from '../src/sim/world'

test('3C 273 starts moving at its physical orbital rate before time-lapse',()=>{
 const f=new Flight('quasar')
 assert.ok(Math.abs(f.d.r/B.quasar.r-38)<1e-10)
 assert.ok(Math.abs(f.d.speed/1000-34388.55)<.1)
 assert.ok(Math.abs(f.orbitPeriod/86400-272.48)<.01)
 assert.ok(f.orbitPhase<1e-6)
 f.advance(.5)
 assert.ok(Math.abs(f.orbitPhase-180/f.orbitPeriod)<1e-9)
 f.watchOrbit()
 assert.equal(f.actualRate,392000)
 assert.ok(Math.abs(f.orbitPeriod/f.lapRate-60)<.1)
 f.advance(.5)
 const phase=f.orbitPhase
 assert.ok(phase>2.99&&phase<3)
 f.paused=true
 f.advance(.5)
 assert.equal(f.orbitPhase,phase)
 f.watchOrbit()
 assert.equal(f.lap,undefined)
 assert.equal(f.actualRate,1)
})

test('One complete time-lapse returns to the same point and restores real time',()=>{
 const f=new Flight('quasar')
 f.navigate('orbit','quasar',9*B.quasar.r/1000)
 while(f.jump)f.advance(.25)
 assert.ok(Math.abs(f.d.r/B.quasar.r-10)<1e-9)
 const p=f.s.p.clone(),u=f.s.u.clone(),start=f.time
 const period=f.orbitPeriod
 f.watchOrbit()
 let seconds=0,last=0
 while(f.lap&&seconds<70){
  f.advance(.25)
  seconds+=.25
  if(f.lap)assert.ok(f.orbitPhase>last)
  last=f.orbitPhase
 }
 assert.equal(f.lap,undefined)
 assert.equal(f.actualRate,1)
 assert.ok(!f.s.destroyed&&Math.abs(seconds-60)<1)
 assert.ok(Math.abs(f.time-start-period)<.25)
 assert.ok(f.s.p.distanceTo(p)/p.length()<1e-6)
 assert.ok(f.s.u.distanceTo(u)/u.length()<1e-6)
 assert.ok(Math.abs(f.d.r-p.length())/p.length()<1e-10)
})

test('Manual input cancels time-lapse and a new flight clears it',()=>{
 for(const mode of ['rotate','translate','thrust','rate','reset','plunge']){
  const f=new Flight('quasar')
  f.watchOrbit()
  assert.ok(f.lap)
  if(mode==='rotate')f.axes.x=1
  if(mode==='translate')f.translation.y=1
  if(mode==='thrust')f.setThrottle(.05)
  if(mode==='rate')f.setRate(10)
  if(mode==='reset')f.reset('earth')
  if(mode==='plunge')f.enterHorizon('quasar')
  f.advance(.01)
  assert.equal(f.lap,undefined,mode)
  assert.ok(f.actualRate<=10,mode)
 }
 const earth=new Flight()
 earth.watchOrbit()
 assert.equal(earth.lap,undefined)
})
