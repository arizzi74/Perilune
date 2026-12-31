import test from 'node:test'
import assert from 'node:assert/strict'
import {PerspectiveCamera,Scene} from 'three'
import {Flight} from '../src/sim/flight'
import type {FlightFrame} from '../src/webgpu/abi'
import {WakeClock,wakeAllowed,wakeCapacity,wakeLifetime,wakeSource} from '../src/webgpu/wake-state'

function advance(flight:Flight,seconds:number){
 flight.clock+=seconds
 flight.e.at(flight.time+seconds)
}

test('Native wake time is frozen for paused and pinned frames and bounded across stalls',()=>{
 const flight=new Flight('earth'),camera=new PerspectiveCamera()
 const clock=new WakeClock()
 assert.deepEqual(clock.step(flight,camera,1/60),{seconds:0,reset:true})
 advance(flight,1/30)
 assert.deepEqual(clock.step(flight,camera,1/60),{seconds:1/60,reset:false})
 assert.deepEqual(clock.step(flight,camera,1/60),{seconds:0,reset:false})
 advance(flight,1/60)
 assert.deepEqual(clock.step(flight,camera,0),{seconds:0,reset:false})
 flight.paused=true
 assert.deepEqual(clock.step(flight,camera,1/60),{seconds:0,reset:false})
 flight.paused=false
 advance(flight,.22)
 assert.deepEqual(clock.step(flight,camera,.22),{seconds:.075,reset:false})
 advance(flight,2)
 assert.deepEqual(clock.step(flight,camera,1/60),{seconds:0,reset:true})
})

test('Camera cuts, new flights, and inertial position jumps discard old wake parcels',()=>{
 const flight=new Flight('earth'),camera=new PerspectiveCamera()
 const clock=new WakeClock()
 clock.step(flight,camera,0)
 camera.position.x+=110
 assert.deepEqual(clock.step(flight,camera,0),{seconds:0,reset:true})
 flight.s.p.z+=1e5
 assert.deepEqual(clock.step(flight,camera,0),{seconds:0,reset:true})
 flight.reset('earth','starship')
 assert.deepEqual(clock.step(flight,camera,0),{seconds:0,reset:true})
 clock.clear()
 assert.deepEqual(clock.step(flight,camera,0),{seconds:0,reset:true})
})

test('Wake emission follows atmospheric heating or throttle and stays out of separate scenes',()=>{
 const flight=new Flight('earth'),camera=new PerspectiveCamera()
 const frame={flight,camera,scene:new Scene()}
 assert.ok(wakeAllowed(frame))
 assert.equal(wakeSource(flight).strength,0)
 flight.s.burn=.9
 assert.equal(wakeSource(flight).entry,false)
 assert.ok(wakeSource(flight).strength>.5)
 flight.s.burn=0
 flight.s.heat=1.6e6
 flight.d.airspeed=7350
 flight.d.air={...flight.d.air,density:.00024,pressure:38}
 const entry=wakeSource(flight)
 assert.ok(entry.entry&&entry.strength>.6)
 assert.ok(entry.rate*wakeLifetime<=wakeCapacity)
 assert.equal(wakeAllowed({...frame,studio:true}),false)
 assert.equal(wakeAllowed({...frame,scene:undefined}),false)
 assert.equal(wakeAllowed({...frame,foreground:{scene:new Scene(),camera}}),false)
 assert.equal(wakeAllowed({...frame,gallery:{} as FlightFrame['gallery']}),false)
 flight.actualRate=50
 assert.equal(wakeAllowed(frame),false)
})
