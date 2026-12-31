import test from 'node:test'
import assert from 'node:assert/strict'
import {AscentRun,checkpoints,windows} from '../src/expedition/ascent/mission'
import {elements} from '../src/sim/orbit'
import {B} from '../src/sim/world'

const openings=[
 ['ignition','countdown',false,122],
 ['tower','booster',false,136.6047],
 ['sound','booster',false,6146.1222],
 ['staging','booster',false,72446.9127],
 ['separation','upper',true,80931.0079],
 ['upper','upper',true,140710.6438],
 ['climb','upper',true,229180.2527],
 ['orbit','coast',true,300242.888],
] as const

test('all practice checkpoints open paused on their integrated flight state',()=>{
 assert.deepEqual(Object.keys(checkpoints),openings.map(([step])=>step))
 for(const [step,stage,separated,alt] of openings){
  const run=new AscentRun('day')
  const [time]=checkpoints[step]

  assert.equal(run.practice(step),true,step)
  assert.equal(run.started,true,step)
  assert.equal(run.paused,true,step)
  assert.equal(run.running,false,step)
  assert.ok(Math.abs(run.state.time-time)<1e-8,`${step}: time ${run.state.time}`)
  assert.equal(run.state.stage,stage,step)
  assert.equal(run.state.separated,separated,step)
  assert.ok(Math.abs(run.state.alt-alt)<.1,`${step}: altitude ${run.state.alt}`)

  const frozenTime=run.state.time
  run.tick(.25)
  assert.equal(run.state.time,frozenTime,`${step} stays paused`)
 }
})

test('Above the Gulf reproduces the Starship climb at 3.284 km/s',()=>{
 const run=new AscentRun('day')
 assert.equal(run.practice('climb'),true)
 assert.equal(run.state.time,290.5)
 assert.equal((run.state.u.length()/1000).toFixed(3),'3.284')
 assert.equal(Math.round(run.state.prop/1000),947)
})

test('each checkpoint resumes to a safe orbit across the launch windows',()=>{
 const launchWindows=['dawn','day','sunset','night'] as const

 for(const [index,[step]] of openings.entries()){
  const window=launchWindows[index%launchWindows.length]
  const run=new AscentRun(window)
  assert.equal(run.state.epoch,windows[window].hours*3600,`${step} from ${window}`)
  assert.equal(run.practice(step),true,step)
  run.paused=false

  let frames=0
  while(!run.finished&&frames<3000){
   run.tick(.25)
   frames++
  }

  assert.equal(run.state.stage,'orbit',`${step} from ${window}: ${run.state.error}`)
  const orbit=elements(B.earth,run.state.p,run.state.u)
  assert.ok(orbit.pe>=180_000,`${step} from ${window}: periapsis ${orbit.pe}`)
  assert.ok(orbit.pe<400_000,`${step} from ${window}: periapsis ${orbit.pe}`)
  assert.ok(orbit.ap>=orbit.pe,`${step} from ${window}: apogee ${orbit.ap}`)
  assert.ok(orbit.ap+B.earth.r<B.earth.soi,`${step} from ${window}: apogee ${orbit.ap}`)
 }

})

test('repeat practice clicks and invalid or inherited keys are ignored',()=>{
 const run=new AscentRun()
 assert.equal(run.practice('sound'),true)
 const state=run.state
 const snapshot={time:state.time,stage:state.stage,alt:state.alt,prop:state.prop}

 for(const step of ['sound','orbit']){
  assert.equal(run.practice(step),false,step)
  assert.equal(run.state,state,step)
  assert.equal(run.state.time,snapshot.time,step)
  assert.equal(run.state.stage,snapshot.stage,step)
  assert.equal(run.state.alt,snapshot.alt,step)
  assert.equal(run.state.prop,snapshot.prop,step)
 }

 for(const step of ['', 'missing', 'toString', 'constructor', '__proto__', 'hasOwnProperty']){
  const fresh=new AscentRun()
  const before=fresh.state.time
  assert.equal(fresh.practice(step),false,step)
  assert.equal(fresh.started,false,step)
  assert.equal(fresh.paused,false,step)
  assert.equal(fresh.state.time,before,step)
  assert.equal(fresh.state.stage,'countdown',step)
 }
})
