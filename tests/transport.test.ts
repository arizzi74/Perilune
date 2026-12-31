import '../scripts/terrain'
import test from 'node:test'
import assert from 'node:assert/strict'
import {Flight,type Propulsion,type Course} from '../src/sim/flight'
import {regionOf,B,circular,orbitHeight,type Id} from '../src/sim/world'
import {forecast} from '../src/sim/forecast'
import {driveLimits} from '../src/sim/drive'
import {routeConstraint} from '../src/sim/propulsion'
import {elements} from '../src/sim/orbit'
import {supply} from '../src/expedition/port-service'

const order=(target:Id,propulsion:Propulsion,mode:Course['mode']='orbit'):Course=>({mode,target,propulsion,km:orbitHeight(target,undefined)/1000})
function run(f:Flight,check:()=>void=()=>{},tick=.143){
 for(let steps=0;f.ap&&steps<9600;steps++){
  check()
  f.advance(tick)
 }
 assert.ok(!f.s.destroyed&&!f.ap,f.s.destroyed||f.events[0]?.text)
}
test('An unavailable method refuses in place, without changing the links or taking the controls',()=>{
 const f=new Flight('earth')
 f.select('io')
 const before=f.snapshot()
 for(const plan of [order('mars','warp'),order('io','conventional'),order('moon','heighliner'),order('earth','heighliner'),
    {...order('io','jump'),inc:NaN}, {...order('mars','conventional'),vehicle:'ixian' as const}]){
  const reason=routeConstraint(f,plan)
  assert.ok(reason)
  assert.equal(f.route(plan),reason)
  assert.ok(!f.ap&&!f.jump)
  assert.deepEqual(f.snapshot(),before)
 }
})
test('Dimensional jump is explicit even on the current world, with the original hull and no burn',()=>{
 const f=new Flight('earth'),s=f.s,serial=f.startCount,tank=s.prop
 for(const target of ['earth','moon','ix','caladan'] as const){
  f.route({...order(target,'jump'),inc:42})
  assert.ok(f.jump)
  run(f)
  assert.equal(f.s,s);assert.equal(f.startCount,serial)
  assert.equal(s.primary,target);assert.equal(s.prop,tank)
  assert.ok(Math.abs(elements(f.d.b,s.p,s.u).inc*180/Math.PI-42)<.05)
 }
})
test('Continuous field guidance really crosses charts, stays below its speed limit and releases into inclined orbit',()=>{
 for(const [id,vehicle,tick,inc] of [['moon','asterion',1/45,103],['proximab','enterprise',.126,32],['arrakis','asterion',.143,90],['mars','enterprise',.083,0]] as const){
  const f=new Flight('earth',vehicle),s=f.s,serial=f.startCount,tank=s.prop
  const p={...order(id,'warp'),fieldLevel:8,inc}
  f.route(p)
  assert.ok(f.guidance?.cruise)
  let distance=0,peak=0,heat=0
  const systems=new Set<string>()
  run(f,()=>{
   assert.equal(f.jump,undefined)
   distance=Math.max(distance,f.fieldDistance)
   peak=Math.max(peak,s.fieldSpeed);heat=Math.max(heat,s.driveHeat)
   assert.ok(s.fieldSpeed<=driveLimits[8])
   systems.add(regionOf(s.primary))
  },tick)
  assert.equal(f.s,s);assert.equal(f.startCount,serial);assert.equal(s.prop,tank)
  assert.equal(s.primary,id);assert.ok(distance>2e8&&peak>0&&heat>0)
  assert.equal(s.fieldSpeed,0);assert.equal(s.throttle,0)
  assert.ok(Math.abs(f.d.r-B[id].r-p.km*1000)<15)
  assert.ok(Math.abs(s.u.length()-circular(B[id],s.p.length()))<.25&&Math.abs(f.d.vr)<.4)
  assert.ok(Math.abs(elements(f.d.b,s.p,s.u).inc*180/Math.PI-inc)<.02)
  if(regionOf(id)!=='sol'){
   assert.ok(systems.has('sol')&&systems.has(regionOf(id)))
   assert.ok(peak>.9*driveLimits[8])
  }
 }
})
test('Manual input drops warp immediately in interstellar space and keeps the remaining physical velocity',()=>{
 const f=new Flight('earth','enterprise')
 f.route(order('proximab','warp'))
 for(let i=0;i<700&&f.s.fieldSpeed<driveLimits[8]*.75;i++)f.advance(.05)
 const p=f.s.absolute(f.e),speed=f.s.u.length()
 assert.ok(f.s.fieldSpeed>1e10)
 f.axes.x=.8;f.advance(.025)
 assert.ok(!f.ap&&!f.jump&&!f.pending)
 assert.equal(f.s.fieldSpeed,0)
 assert.ok(f.s.absolute(f.e).distanceTo(p)<10000)
 assert.ok(Math.abs(f.s.u.length()-speed)<.1)
})
test('Conventional guidance from Earth can combine transfer, capture and manual-free touchdown without a jump',()=>{
 const f=new Flight('earth'),s=f.s
 f.route(order('moon','conventional','land'))
 assert.ok(f.guidance?.transfer&&f.pending?.mode==='land')
 run(f,()=>assert.ok(!f.jump&&!f.guidance?.cruise))
 assert.equal(f.s,s);assert.equal(s.primary,'moon');assert.ok(s.onGround&&s.prop<s.spec.propellant*.35)
})
test('Heighliner travel preserves the original hull from the moving gate approach to the planetary pad',()=>{
 const f=new Flight('caladan','ornithopter'),s=f.s,serial=f.startCount
 const plan=order('arrakis','heighliner','land')
 const preflight=forecast({course:plan,seed:f.snapshot(),trajectory:false})
 assert.equal(preflight.error,'')
 const tank=s.prop
 assert.equal(f.time,0)
 f.route(plan)
 assert.equal(f.liners.links.caladan,'arrakis')
 assert.equal(f.liners.links.arrakis,'caladan')
 const phases=new Set<string>()
 let passageFuel=0
 run(f,()=>{
  assert.equal(f.jump,undefined)
  assert.equal(s,f.s);assert.equal(f.startCount,serial)
  if(f.guidance?.rendezvous)phases.add('intercept')
  if(f.liners.pilot){
   phases.add('through')
   assert.equal(f.liners.pilot.to,'arrakis')
   if(!passageFuel)passageFuel=s.prop
   assert.equal(s.prop,passageFuel)
  }
  if(f.port)phases.add('landing')
 })
 assert.deepEqual([...phases],['intercept','through','landing'])
 assert.ok(f.port?.landed&&!f.port.offPad)
 assert.equal(s.primary,'arrakis');assert.ok(s.prop<passageFuel&&passageFuel<tank)
 assert.ok(Math.abs(f.time-preflight.end)<2)
 assert.ok(Math.abs(s.deltaV-preflight.remaining)<1)
 assert.equal(f.pending,undefined)
 supply(f)
 assert.equal(s.prop,s.spec.propellant)
 const onward=order('ix','heighliner')
 f.route(onward)
 assert.equal(f.guidance?.mode,'launch')
 assert.equal((f.pending as Course|undefined)?.target,'ix')
 run(f,()=>assert.ok(!f.jump))
 assert.equal(s.primary,'ix');assert.equal(f.liners.arrived,'ix');assert.equal(f.startCount,serial)
})
test('A station approach holds, and an onward ticket can depart from the same pose or be cancelled',()=>{
 const f=new Flight('earth','ornithopter')
 f.route(order('earth','conventional','heighliner'))
 run(f)
 const entry=f.liners.pilot
 assert.ok(entry&&!entry.auto)
 const p=f.s.p.clone(),time=f.time
 f.route(order('arrakis','heighliner','land'))
 assert.ok(f.ap&&f.liners.pilot===entry)
 assert.ok(f.s.p.equals(p));assert.equal(f.time,time)
 f.holdLiner()
 assert.ok(!f.pending&&!f.ap&&f.liners.pilot)
 f.route(order('ix','heighliner'))
 run(f)
 assert.equal(f.s.primary,'ix');assert.equal(f.liners.arrived,'ix')
 assert.equal(f.pending,undefined)
})
test('Failed rendezvous and failed forecasts leave the existing route and network intact',()=>{
 const f=new Flight('earth')
 f.s.prop=15
 const before=f.snapshot()
 const plan=order('arrakis','heighliner')
 const prediction=forecast({course:plan,seed:before,trajectory:false})
 assert.ok(prediction.error)
 f.route(plan)
 assert.equal(f.ap,false);assert.equal(f.pending,undefined)
 assert.deepEqual(f.snapshot(),before)
})
