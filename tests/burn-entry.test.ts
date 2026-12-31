import '../scripts/terrain'
import test from 'node:test'
import assert from 'node:assert/strict'
import {Flight} from '../src/sim/flight'
import {startBurn} from '../src/sim/burn'
import {predictBurn} from '../src/expedition/burn/predict'
import {radius} from '../src/sim/world'
import {RAD,v} from '../src/sim/math'

type World='earth'|'mars'|'titan'|'jupiter'|'saturn'|'uranus'|'neptune'

// Keep the live cadence independent of the worker integration. No entry
// guidance is armed until the ship has crossed the interface unaided.
function pass(body:World,along:number,enters=true){
 const f=new Flight(body,'pl01'),order={delay:60,along,normal:0,radial:0}
 const start=f.time,label=body+' '+along+' m/s'
 const forecast=predictBurn({id:1,seed:structuredClone(f.snapshot()),order})
 assert.equal(forecast.error,'',label)
 assert.equal(startBurn(f,order),'',label)
 const plan=f.guidance!.burnPlan!
 for(let i=0;i<2000&&f.ap;i++)f.advance(.05)
 assert.equal(plan.phase,'complete',label)
 assert.ok(!f.ap&&!f.s.burn&&!f.s.throttle)
 const b=f.d.b,limit=f.time+forecast.after.period
 f.setRate(500)
 const prev=v()
 let lowest=f.d.alt
 for(let i=0;i<10000&&f.time<limit;i++){
  const before=f.time,above=f.d.alt-b.atmos
  prev.copy(f.s.p)
  f.advance(.025)
  assert.ok(f.time>before&&!f.s.destroyed,label)
  lowest=Math.min(lowest,f.d.alt)
  if(f.d.alt>b.atmos)continue
  assert.ok(enters,label+' unexpectedly entered the atmosphere')
  assert.equal(forecast.risk,'entry',label)
  assert.ok(forecast.riskPoint&&forecast.riskTime!=null,label)
  const fraction=above/(above+b.atmos-f.d.alt)
  const t=before+(f.time-before)*fraction-start
  const edge=prev.lerp(f.s.p,fraction)
  const marker=v(...forecast.riskPoint)
  assert.ok(Math.abs(marker.length()-radius(b,marker.clone().normalize())-b.atmos)<1,label)
  assert.deepEqual(forecast.after.path.at(-1),forecast.riskPoint)
  // Shallow grazing passes amplify tiny integration differences in
  // the crossing time. Require the marker on this incoming arc.
  assert.ok(Math.abs(t-forecast.riskTime)<4,label+' error in seconds '+(t-forecast.riskTime))
  assert.ok(edge.angleTo(marker)<.004,label+' marker error in radians '+edge.angleTo(marker))
  return f
 }
 assert.ok(!enters&&f.time>=limit,label+' missed the expected pass')
 assert.equal(forecast.risk,'none',label)
 assert.equal(forecast.riskPoint,undefined)
 assert.ok(forecast.closestAltitude!=null&&forecast.closestAltitude>b.atmos,label)
 assert.ok(Math.abs(lowest-forecast.closestAltitude)<500,label)
 return f
}

test('First-orbit atmospheric warnings follow the actual low pass on both sides of the boundary',()=>{
 // These straddle real entry. A two-body ellipse misses the Earth and
 // Mars crossings and predicts a spurious entry at Titan for −28.9 m/s.
 for(const [body,clear,entry] of [['earth',-86,-87],['mars',-44,-45],['titan',-28.9,-29]] as const){
  pass(body,clear,false)
  pass(body,entry)
 }
})

test('Oblate giant planets warn at the incoming interface even when osculating periapsis clears it',()=>{
 for(const [body,along] of [['jupiter',-7000],['saturn',-400],['uranus',-240],['neptune',-250]] as const)
  pass(body,along)
})

function recover(f:Flight){
 assert.ok(f.d.id!=='sun')
 f.navigate('entry',f.d.id)
 assert.ok(f.ap)
 for(let i=0;i<10000&&f.ap;i++)f.advance(.125)
 assert.ok(f.s.onGround&&!f.ap&&!f.s.destroyed,f.s.destroyed||f.d.id)
 assert.ok(f.lastContact>0&&f.lastContact<1)
 const rows=f.record.series(),hot=f.record.hottest
 assert.ok(rows.length>500&&hot&&!f.record.active)
 const q=rows.reduce((best,p)=>p.dynamic>best.dynamic?p:best)
 assert.ok(rows[0].pressure>0&&rows[0].pressure<hot.pressure&&hot.pressure<rows.at(-1)!.pressure)
 // Titan's dense near-surface air still exerts about 2 Pa at 0.83 m/s.
 assert.ok(rows[0].dynamic<1&&rows.at(-1)!.air<1&&rows.at(-1)!.dynamic<.001*q.dynamic)
 assert.ok(rows.every(p=>Math.abs(p.dynamic-.5*p.density*p.air**2)<1e-6))
 assert.ok(hot.heat===f.s.peakHeat&&rows.at(-1)!.heat===0)
 return {hot,q,rows}
}

test('PL-01 from 420 km with a 135 m/s retrograde burn recovers over the Pacific',()=>{
 const f=pass('earth',-135)
 assert.ok(Math.abs(f.elapsed-1677)<8&&Math.abs(f.d.airspeed-7457)<10)
 assert.ok(Math.abs(f.s.impulse-135)<1e-6&&!f.s.shieldOpen)
 const {hot,q,rows}=recover(f)
 assert.ok(hot.heat>430000&&hot.heat<480000&&hot.alt>55000&&hot.alt<59000)
 assert.ok(q.dynamic>14500&&q.dynamic<17000&&q.t>hot.t)
 assert.ok(rows.some(p=>p.chute===1)&&rows.some(p=>p.chute===2))
 const {x,y,z}=f.e.axes('earth'),n=f.d.n
 assert.ok(f.d.water&&Math.abs(f.elapsed-2539)<12)
 assert.ok(Math.abs(Math.asin(n.dot(y))/RAD-24.66)<.5)
 assert.ok(Math.abs(Math.atan2(n.dot(z),n.dot(x))/RAD+123.22)<.5)
})

test('Delayed guidance can still shield the incoming PL-01 before a passive coast overheats',()=>{
 const f=pass('earth',-135)
 for(let i=0;i<1000&&f.d.alt>76000;i++)f.advance(.01)
 assert.ok(f.d.alt>75000&&!f.s.shieldOpen&&f.d.heat>300000)
 const passive=Flight.branch(f.snapshot())
 passive.setRate(100)
 for(let i=0;i<500&&!passive.s.destroyed;i++)passive.advance(.025)
 assert.equal(passive.s.destroyed,'Thermal protection lost')
 assert.ok(passive.d.alt>68000&&passive.d.alt<73000)
 recover(f)
})

test('Mars switches to powered descent while Titan can recover under parachutes',()=>{
 const mars=pass('mars',-90),red=recover(mars)
 assert.ok(red.hot.heat>80000&&red.hot.heat<150000&&red.q.dynamic>5000)
 assert.ok(mars.s.impulse>2000&&red.rows.every(p=>!p.chute))
 const titan=pass('titan',-185),haze=recover(titan)
 assert.ok(haze.hot.heat>9000&&haze.hot.heat<16000&&haze.q.dynamic<4000)
 assert.ok(titan.s.impulse<300&&haze.rows.some(p=>p.chute===2))
})
