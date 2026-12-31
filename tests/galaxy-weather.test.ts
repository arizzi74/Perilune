import test from 'node:test'
import assert from 'node:assert/strict'
import {Flight,startingScenario} from '../src/sim/flight'
import {B} from '../src/sim/world'
import {surveyWind} from '../src/sim/giants'
import {TAU,v} from '../src/sim/math'
import {stormCenter} from '../src/expedition/galaxy/giant-weather'
import {Rig,weatherBodies} from '../src/view/rig'
import {fieldKey,placeSite} from '../src/expedition/sites'

test('A generated field link can observe a different giant in the same system',()=>{
 const f=new Flight(),rig=new Rig()
 assert.ok(placeSite(f,'mw4w3,-76,-82'))
 assert.equal(fieldKey(f),'mw4w3,-76.00000000,-82.00000000')
 assert.equal(f.s.primary,'mw4w3')
 assert.ok(f.s.onGround&&Math.abs(f.d.height)<.3)
 assert.ok(weatherBodies(f).includes('mw4g6'))
 rig.update(f,0)
 const snapshot=f.snapshot()
 assert.ok(rig.observe(f,'mw4g6'))
 assert.ok(!rig.observe(f,'mw9g2'))
 for(const weatherTime of [0,62100,3e8,5e12]){
  rig.weatherTime=weatherTime;rig.update(f,.04)
  assert.equal(rig.weatherId,'mw4g6')
  const {u,v:lat}=stormCenter('mw4g6',weatherTime)!
  const lon=(u-.5)*TAU,phi=(lat-.5)*Math.PI
  const {x,y,z}=f.e.axes('mw4g6')
  const normal=x.multiplyScalar(Math.cos(phi)*Math.cos(lon)).addScaledVector(y,Math.sin(phi)).addScaledVector(z,Math.cos(phi)*Math.sin(lon))
  const center=f.s.relative(f.e,'mw4g6').addScaledVector(normal,B.mw4g6.r).sub(rig.camera.position).normalize()
  assert.ok(center.distanceTo(rig.camera.getWorldDirection(v()))<1e-8)
 }
 const fixed=rig.camera.quaternion.clone()
 rig.drag(32,45);rig.update(f,.04)
 assert.ok(fixed.angleTo(rig.camera.quaternion)>.1)
 assert.deepEqual(f.snapshot(),snapshot)
 assert.equal(stormCenter('neptune',0),undefined)
 assert.equal(stormCenter('mw4w3',0),undefined)
})

test('Paired storms follow their local jets through the longitude seam in gas, hot and ice giants',()=>{
 const origins=new Set<number>()
 for(const id of ['mw4g6','mw9g2','mw176g2','mw388g6','mw234g2'] as const){
  const f=new Flight(startingScenario('?start='+id+'-storm'),'starship')
  assert.equal(f.s.primary,id)
  assert.equal(f.s.vehicle,'pl01')
  assert.equal(f.s.chuteStage,2)
  assert.ok(Math.abs(f.d.air.pressure-1e5)<.01)
  const q=stormCenter(id,0)!
  const phi=(q.v-.5)*Math.PI,drift=surveyWind(id,phi)/(TAU*B[id].r*Math.cos(phi))
  origins.add(q.u)
  assert.ok(q.size>.02&&q.temperature>0&&Math.abs(phi)<Math.PI/2)
  const t=((drift>0?1:0)-q.u)/drift
  const a=stormCenter(id,t-.5)!,b=stormCenter(id,t+.5)!
  assert.ok(Math.abs(a.u-b.u)>.99)
  assert.ok(Math.abs((b.u-a.u)+Math.sign(drift)-drift)<1e-10)
  const old=f.d.air.pressure
  for(let i=0;i<3;i++)f.advance(.143)
  assert.ok(!f.s.destroyed&&f.d.air.pressure>old)
 }
 assert.equal(origins.size,5)
})
