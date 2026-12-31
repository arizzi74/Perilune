import test from 'node:test'
import assert from 'node:assert/strict'
import {AscentRun,launchWindow,pace,phase,stamp,windows} from '../src/expedition/ascent/mission'
import {LaunchPhysics} from '../src/expedition/ascent/physics'
import {elements} from '../src/sim/orbit'
import {B} from '../src/sim/world'

test('Launch windows accept known choices and default invalid choices to day',()=>{
 assert.equal(launchWindow('sunset'),'sunset')
 assert.equal(launchWindow('night'),'night')
 assert.equal(launchWindow('invalid'),'day')
 assert.equal(launchWindow('toString'),'day')

 const run=new AscentRun()
 assert.equal(run.window,'day')
 assert.equal(run.state.e.time,windows.day.hours*3600)
 assert.equal(run.state.time,-10)
})

test('Countdown stamps preserve sign and round across tenths and minute boundaries',()=>{
 assert.equal(stamp(0),'T+00:00.0')
 assert.equal(stamp(-.049),'T+00:00.0')
 assert.equal(stamp(-.05),'T−00:00.1')
 assert.equal(stamp(59.94),'T+00:59.9')
 assert.equal(stamp(59.95),'T+01:00.0')
 assert.equal(stamp(-59.95),'T−01:00.0')
})

test('Countdown does not advance until the run starts',()=>{
 const run=new AscentRun()
 assert.equal(run.running,false)
 assert.deepEqual(phase(run.state,run.started),[0,'Ready on the pad'])
 run.tick(.25)
 assert.equal(run.state.time,-10)

 run.start()
 assert.equal(run.running,true)
 assert.deepEqual(phase(run.state,run.started),[0,'Countdown'])
 run.tick(.25)
 assert.equal(run.state.time,-9.75)
})

test('Manual steering clamps pitch and throttle, and pause freezes the run',()=>{
 const run=new AscentRun()
 run.start()
 run.setManual(true)
 assert.equal(run.state.auto,false)

 run.steer(120,140)
 assert.ok(Math.abs(run.state.requestedPitch-Math.PI/2)<1e-12)
 assert.equal(run.state.requestedThrottle,1)
 run.steer(-120,-20)
 assert.ok(Math.abs(run.state.requestedPitch+Math.PI/2)<1e-12)
 assert.equal(run.state.requestedThrottle,0)

 const before=run.state.time
 run.paused=true
 assert.equal(run.running,false)
 run.tick(.25)
 assert.equal(run.state.time,before)
 run.paused=false
 assert.equal(run.running,true)
 run.tick(.25)
 assert.equal(run.state.time,before+.25)
})

test('Automatic pacing changes at booster and upper-stage milestones',()=>{
 const state=new LaunchPhysics()
 assert.equal(pace(state),1)
 state.stage='hot'
 assert.equal(pace(state),1)

 state.stage='booster'
 for(const [time,expected] of [[7.99,1],[8,4],[30,6],[46,2],[63,9],[118,5],[135,1]] as const){
  state.time=time
  assert.equal(pace(state),expected,`booster time ${time}`)
 }

 state.stage='upper'
 state.separatedAt=100
 for(const [time,expected] of [[107.99,1],[108,4],[132,14]] as const){
  state.time=time
  assert.equal(pace(state),expected,`upper-stage time ${time}`)
 }
 state.stage='coast'
 assert.equal(pace(state),20)
 state.stage='insertion'
 assert.equal(pace(state),2)
})

test('Automatic, slow, and fast pacing all reach a safe orbit',()=>{
 for(const rate of [0,1,25]){
  const run=new AscentRun()
  run.start()
  run.rate=rate
  let frames=0
  while(!run.finished&&frames<3000){
   run.tick(.25)
   frames++
  }
  assert.equal(run.state.stage,'orbit',`rate ${rate}: ${run.state.error}`)
  const orbit=elements(B.earth,run.state.p,run.state.u)
  assert.ok(orbit.pe>=180000,`rate ${rate}: periapsis ${orbit.pe}`)
  assert.ok(orbit.ap+B.earth.r<B.earth.soi,`rate ${rate}: apogee ${orbit.ap}`)
 }
})
