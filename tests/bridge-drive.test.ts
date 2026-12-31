import '../scripts/terrain'
import assert from 'node:assert/strict'
import test from 'node:test'
import {Flight} from '../src/sim/flight'
import {orient} from '../src/sim/math'
import {bridgeDrive,fieldSpeedReadout} from '../src/view/cabin-displays'
import {deepPreset} from '../src/expedition/deep/model'
import {startDeep} from '../src/expedition/deep/flight'

test('Bridge field instruments distinguish commanded and actual speed during a limited burn',()=>{
 assert.equal(bridgeDrive(new Flight('earth','pl01')),undefined)
 for(const id of ['asterion','enterprise'] as const){
  const flight=new Flight('earth',id)
  const name=id==='asterion'?'ALCUBIERRE':'WARP'
  // Aim down to exercise approach limiting, since the tangential
  // departure now clears this speed bracket in a single frame.
  flight.s.control='hold'
  flight.s.q.copy(orient(flight.d.n.clone().negate(),flight.s.u))
  flight.setDrive(4)
  assert.deepEqual(bridgeDrive(flight),{label:name,status:'SET',value:'10 c',readout:'SET 10 c',heat:'0%'})
  flight.setThrottle(1);flight.advance(.05)
  const live=bridgeDrive(flight)!
  assert.equal(live.status,'FIELD')
  assert.match(live.value,/km\/s$/)
  assert.ok(flight.s.fieldSpeed>1e5&&flight.s.fieldSpeed<1e6)
  assert.equal(live.value,(flight.s.fieldSpeed/1e3).toFixed(1)+' km/s')
  flight.setThrottle(0)
  assert.equal(bridgeDrive(flight)?.status,'SET')
  flight.setDrive(0);flight.setThrottle(.5);flight.advance(.2)
  assert.equal(bridgeDrive(flight)?.label,id==='asterion'?'TRIM':'IMPULSE')
  assert.equal(bridgeDrive(flight)?.status,'POWER')
  assert.ok(parseFloat(bridgeDrive(flight)!.value)>0)
  flight.navigate('warp','moon')
  assert.equal(bridgeDrive(flight)?.label,'JUMP')
  assert.equal(bridgeDrive(flight)?.status,'TRANSIT')
 }
})
test('Bridge speed uses a fraction of c at unrestricted cruise',()=>{
 const f=new Flight('earth','asterion')
 assert.ok(startDeep(f,deepPreset('andromeda')!))
 f.setDrive(3);f.setThrottle(.824);f.advance(.12)
 assert.equal(bridgeDrive(f)?.value,'0.824 c')
})

test('High-range bridge speed stays compact and telemetry keeps the full number',()=>{
 for(const id of ['asterion','enterprise'] as const){
  const f=new Flight('earth',id)
  assert.ok(startDeep(f,deepPreset('andromeda')!))
  f.setDrive(8)
  assert.equal(bridgeDrive(f)?.readout,'SET 1,000,000 c')
  f.setThrottle(.9325);f.advance(.12)
  assert.equal(bridgeDrive(f)?.status,'FIELD')
  assert.equal(bridgeDrive(f)?.value,'932.5K c')
  assert.deepEqual(fieldSpeedReadout(f.s.fieldSpeed,false),['932,500','c'])
  f.setThrottle(1);f.advance(.12)
  assert.equal(bridgeDrive(f)?.value,'1M c')
 }
})
