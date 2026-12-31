import '../scripts/terrain'
import assert from 'node:assert/strict'
import test from 'node:test'
import {predictBurn} from '../src/expedition/burn/predict'
import {configure} from '../src/expedition/survival'
import {startBurn,type BurnOrder} from '../src/sim/burn'
import {Flight} from '../src/sim/flight'
import {cross,tangent,v} from '../src/sim/math'
import {elements} from '../src/sim/orbit'
import {slot} from '../src/sim/warp'
import {instruments} from '../src/sim/telemetry'
import {saturnBandAt} from '../src/sim/saturn-rings'
import {circular} from '../src/sim/world'

const order=(along:number,delay=60,radial=0,normal=0):BurnOrder=>({along,delay,radial,normal})
function forecast(f:Flight,o:BurnOrder){
 const seed=f.snapshot(),copy=structuredClone(seed)
 const p=structuredClone(predictBurn({id:42,seed,order:o}))
 assert.deepEqual(seed,copy)
 assert.deepEqual(f.snapshot(),copy)
 assert.equal(p.id,42)
 assert.equal(p.start,f.time)
 assert.equal(p.error,'')
 assert.equal(p.body,f.s.primary)
 assert.deepEqual(p.ship,f.s.p.toArray())
 assert.deepEqual(p.coast.at(-1),p.ignitionPoint)
 assert.deepEqual(p.burn[0],p.ignitionPoint)
 assert.deepEqual(p.burn.at(-1),p.cutoffPoint)
 assert.deepEqual(p.after.path[0],p.cutoffPoint)
 assert.ok(p.ignition>=o.delay-1e-5&&p.cutoff>p.ignition)
 assert.ok(p.peakLoad>0)
 for(const path of [p.coast,p.burn,p.current.path,p.after.path]){
  assert.ok(path.length>0&&path.length<=1024)
  assert.ok(path.every(pt=>pt.every(Number.isFinite)))
 }
 return p
}

test('Worker branches match independent 60 Hz flight for delayed, out-of-plane, long and generated-world burns',()=>{
 for(const [world,vehicle,o] of [
  ['earth','pl01',order(0,1200,0,100)],
  ['mars','starship',order(50,600,10,20)],
  ['moon','galactica',order(300,130,0,40)],
  ['mw51705241857w3','pl01',order(20,100)]
 ] as const){
  const f=new Flight(world,vehicle)
  f.s.peakHeat=9e6;f.s.peakG=80
  const p=forecast(f,o)
  assert.equal(p.risk,'none')
  assert.ok(p.peakHeat<1e4)
  assert.ok(p.peakLoad<10)
  assert.ok(Math.abs(p.propellantUsed+p.propellantLeft-f.s.prop)<1e-5)
  f.s.peakHeat=0;f.s.peakG=0
  assert.equal(startBurn(f,o),'')
  const plan=f.guidance!.burnPlan!
  for(let i=0;i<12000&&f.ap;i++)f.advance(1/60)
  assert.equal(plan.phase,'complete')
  assert.ok(Math.abs(f.time-p.start-p.cutoff)<.002)
  assert.ok(Math.abs(plan.ignition-p.start-p.ignition)<.002)
  assert.ok(Math.abs(plan.delivered-p.delivered)<1e-6)
  assert.ok(Math.abs(p.delivered-p.deltaV)<1e-6)
  assert.ok(Math.abs(f.s.prop-p.propellantLeft)<.01)
  assert.ok(Math.abs(f.s.deltaV-p.remaining)<1e-5)
  assert.ok(Math.abs(f.s.peakHeat-p.peakHeat)<Math.max(.001,.005*p.peakHeat))
  assert.ok(Math.abs(f.s.peakG-p.peakLoad)<.01)
  assert.ok(v(...p.cutoffPoint!).distanceTo(f.s.p)<6)
  const actual=elements(f.d.b,f.s.p,f.s.u)
  assert.ok(Math.abs(actual.pe-p.after.pe)<6)
  assert.ok(Math.abs(actual.ap-p.after.ap)<6)
  assert.ok(Math.abs(actual.inc-p.after.inc)<1e-6)
 }
})

test('Unattainable burns and a power loss on the way to ignition never produce a ready preview',()=>{
 const f=new Flight('earth')
 for(const o of [order(NaN),order(.001),order(1,-1),order(f.s.deltaV+1)]){
  const p=predictBurn({id:1,seed:f.snapshot(),order:o})
  assert.ok(p.error)
  assert.equal(p.propellantUsed,0)
  assert.equal(p.cutoffPoint,undefined)
 }
 const hab=configure(f.s,true)!
 hab.battery=.004;hab.health[1]=0
 const seed=f.snapshot()
 const failed=predictBurn({id:2,seed,order:order(30)})
 assert.match(failed.error,/avionics/i)
 assert.equal(failed.delivered,0)
 assert.equal(failed.ignitionPoint,undefined)
 assert.deepEqual(f.snapshot(),seed)
})

test('A reserve warning before or after ignition cannot truncate the predicted flight',()=>{
 const f=new Flight('earth')
 const h=configure(f.s,true)!
 h.health[1]=0;h.battery=10.4
 // At this load the alarm forces 1× around 256 s into the simulation.
 // The two-body Pe is above the atmosphere, so only the live pass
 // can detect the later atmospheric encounter.
 const p=forecast(f,order(-90))
 assert.ok(p.after.pe>f.d.b.atmos)
 assert.equal(p.risk,'entry')
 assert.ok(Math.abs(p.riskTime!-2432.29)<1)
 const delayed=forecast(f,order(10,2400))
 assert.ok(Math.abs(delayed.ignition-2400)<.01)
 assert.equal(delayed.risk,'none')
 assert.ok(delayed.closestAltitude!>400000)
})

test('A lunar descent is clipped at the first contact with rotating terrain',()=>{
 const f=new Flight('moon'),o=order(-200,100),p=forecast(f,o)
 assert.equal(p.risk,'impact')
 assert.deepEqual(p.after.path.at(-1),p.riskPoint)
 assert.ok(p.riskTime!>p.cutoff)
 assert.equal(startBurn(f,o),'')
 while(f.ap)f.advance(.05)
 f.setRate(200)
 // Check the final descent at 40 Hz, independently of the preview.
 while(f.time<p.riskTime!+2&&!f.s.destroyed){
  if(f.d.height<8000)f.setRate(1)
  f.advance(f.d.height<8000?.025:.02)
 }
 assert.ok(f.s.destroyed)
 assert.ok(Math.abs(f.time-p.riskTime!)<.1)
 assert.ok(v(...p.riskPoint!).distanceTo(f.s.p)<150)
})

test('An outbound hyperbola does not enter the atmosphere at a periapsis in the past',()=>{
 const f=new Flight('earth')
 f.s.u.copy(f.d.pro).multiplyScalar(4300).addScaledVector(f.d.n,11000)
 const p=forecast(f,order(10))
 assert.ok(p.after.pe<0)
 assert.equal(p.after.ap,Infinity)
 assert.equal(p.after.periapsis,undefined)
 assert.equal(p.risk,'escape')
 assert.ok(v(...p.after.path.at(-1)!).length()>f.s.p.length())
})

test('A bound osculating ellipse can leave the primary before its distant apoapsis',()=>{
 const f=new Flight('earth'),p=forecast(f,order(3140,100))
 assert.ok(p.after.e<1&&p.after.ap>f.d.b.soi)
 assert.equal(p.risk,'soi')
 assert.equal(p.after.apoapsis,undefined)
 assert.ok(Math.abs(v(...p.riskPoint!).length()-f.d.b.soi)<1)
})

test('Low Dimorphos passes resolve a rotating contact and a switch to the companion frame',()=>{
 const f=new Flight('dimorphos')
 // These measured times use the circular 0° insertion. Auto now chooses
 // a retrograde parking orbit to withstand tides from Didymos.
 const a=slot('dimorphos',f.d.b.orbit,f.e,f.time,0)
 f.s.place('dimorphos',a.p,a.u,a.q)
 f.d=instruments(f.s,f.e)
 const inward=forecast(f,order(-.01))
 assert.equal(inward.risk,'impact')
 // Physical contact at 2650.775 s in Flight's 25 ms touchdown steps.
 assert.ok(Math.abs(inward.riskTime!-2650.775)<.25)
 const outward=forecast(f,order(.01,0))
 assert.equal(outward.risk,'soi')
 assert.match(outward.advisory,/Didymos/)
 assert.ok(Math.abs(v(...outward.riskPoint!).length()-f.d.b.soi)<.01)
 assert.ok(Math.abs(outward.riskTime!-3258.5)<2)
})

test('An inclined Saturn burn warns at the actual crossing of a populated ring',()=>{
 const f=new Flight('saturn'),b=f.d.b,p=tangent(v(1,0,0),b.pole).multiplyScalar(125e6)
 const u=cross(b.pole,p).setLength(circular(b,p.length())).applyAxisAngle(p.clone().normalize(),.05)
 f.s.place('saturn',p,u)
 const predicted=forecast(f,order(25))
 assert.equal(predicted.risk,'rings')
 const crossing=v(...predicted.riskPoint!)
 assert.ok(Math.abs(crossing.dot(b.pole))<.1)
 assert.equal(saturnBandAt(crossing.length()/1000)?.name,'A')
})
