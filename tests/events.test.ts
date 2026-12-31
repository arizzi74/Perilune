import '../scripts/terrain'
import test from 'node:test'
import assert from 'node:assert/strict'
import {Flight} from '../src/sim/flight'
import {Ephemeris,epoch} from '../src/sim/world'
import {sunlight} from '../src/sim/eclipse'
import {v} from '../src/sim/math'
import {configure} from '../src/expedition/survival'
import {predictAlignments,measure,anglesAt,geometryAt,forecastHorizon} from '../src/expedition/events/geometry'
import {apophisPosition,apophisAltitude,approachPeak,approachEnd,approachStart} from '../src/expedition/events/apophis'
import {eventIds,activityEvents,alignmentEvent,archive,paths,progress,eventTime,clock} from '../src/expedition/events/model'
import {solarActivity} from '../src/expedition/events/solar'
import {EventCoast,coastReason} from '../src/expedition/events/coast'

const e=new Ephemeris(),seed=e.snapshot(),events=predictAlignments(seed)

test('The simulated seven-day forecast refines future contacts and leaves the live ephemeris unchanged',()=>{
 assert.ok(events.length>10)
 assert.ok(events.some(a=>a.source==='sun')&&events.some(a=>a.observer==='earth'))
 assert.deepEqual(e.snapshot(),seed)
 for(const [i,a] of events.entries()){
  assert.ok(a.start>=seed.time&&a.peak>a.start&&a.peak<a.end)
  assert.ok(a.peak<=seed.time+forecastHorizon)
  if(i)assert.ok(a.peak>=events[i-1].peak)
  assert.ok(a.obscured>.001&&a.obscured<=1)
  assert.ok(geometryAt(a,a.start-.1).angles.outer>0)
  assert.ok(geometryAt(a,a.start+.1).angles.outer<0)
  assert.ok(geometryAt(a,a.end-.1).angles.outer<0)
  assert.ok(geometryAt(a,a.end+.1).angles.outer>0)
  if(a.second){
   assert.ok(a.third&&a.third>a.peak&&a.second<a.peak)
   assert.ok(Math.abs(geometryAt(a,a.second).angles.inner)<1e-8)
   assert.ok(Math.abs(geometryAt(a,a.third).angles.inner)<1e-8)
   assert.equal(a.obscured,1)
  }
 }
})

test('Independent propagation reproduces eclipse ingress, occultation contacts and the in-flight shadow model',()=>{
 const direct=new Ephemeris()
 const first=events.find(a=>a.observer==='io'&&a.source==='sun')!
 const occultation=events.find(a=>a.observer==='earth'&&a.source==='io')!
 const tests=[first,occultation].flatMap(a=>[a.start,(a.start+a.second!)/2,a.peak,a.end].map(time=>({a,time})))
 for(const {a,time} of tests.sort((x,y)=>x.time-y.time)){
  direct.at(time)
  const {source,screen}=measure(direct,a)
  const actual=anglesAt(a,v().fromArray(source),v().fromArray(screen))
  const interpolated=geometryAt(a,time).angles
  assert.ok(Math.abs(actual.outer-interpolated.outer)<1e-8)
  assert.ok(Math.abs(actual.obscured-interpolated.obscured)<1e-4)
  if(a.source==='sun'){
   const light=sunlight(direct,direct.get(a.observer).p,a.observer)
   assert.ok(Math.abs(1-interpolated.obscured-light)<1e-4)
  }
 }
 const later=direct.snapshot(),again=predictAlignments(later,2*86400)
 assert.ok(again.length&&again.every(a=>a.start>=later.time))
 assert.deepEqual(direct.snapshot(),later)
})

test('The 2029 Apophis reconstruction matches a separate JPL Horizons query near perigee',()=>{
 assert.ok(approachPeak>approachStart&&approachPeak<approachEnd)
 assert.equal(clock(approachPeak),'21:46:12')
 const t=(Date.UTC(2029,3,13,21,46,12)-epoch)/1000
 // JPL#220, target 99942, observer 500@399, geometric ICRF km.
 const p=v(-19111.22715348005,18380.52552549541,-27235.62997371703)
 assert.ok(apophisPosition(t).distanceTo(p)<1)
 assert.ok(Math.abs(apophisAltitude(approachPeak)-31632)<2)
 assert.ok(apophisAltitude(approachPeak)<apophisAltitude(approachPeak-10))
 assert.ok(apophisAltitude(approachPeak)<apophisAltitude(approachPeak+10))
})

test('Calendar and solar sky use the same synthetic eruption clock',()=>{
 const simulations=activityEvents(0)
 assert.ok(simulations.length>8)
 for(const e of simulations){
  assert.equal(e.kind,'Simulated')
  const s=solarActivity(e.peak)
  assert.equal(s.peak,e.solarPeak)
  if(e.id==='flare')assert.equal(s.flare,1)
  if(e.id==='cme'){
   assert.equal(s.mass,1)
   assert.ok(s.reach>solarActivity(e.peak-100).reach)
  }
 }
})

test('The timeline is continuous through every scene and changes time scale at merger',()=>{
 const library=[...activityEvents(0),...events.map(alignmentEvent),...archive,...paths]
 assert.deepEqual(new Set(library.map(e=>e.id)),new Set(eventIds))
 for(const e of library){
  assert.ok(e.start<e.peak&&e.peak<e.end)
  for(const [t] of e.marks)assert.ok(t>=e.start&&t<=e.end)
  for(const u of [0,.1,.33,.417,.42,.421,.9,1]){
   const t=eventTime(e,u)
   assert.ok(Math.abs(progress(e,t)-u)<1e-8)
  }
 }
 const merger=archive.find(e=>e.id==='kilonova')!
 assert.equal(eventTime(merger,.42),0)
 assert.ok(eventTime(merger,.4)>-.01&&eventTime(merger,.46)>3600)
})

test('Coasting advances the current orbit and crew systems, then pauses without changing vehicle or filling tanks',()=>{
 const f=new Flight('earth')
 const h=configure(f.s,true)!
 const oxygen=h.oxygen,position=f.s.p.clone(),prop=f.s.prop
 f.paused=true
 const coast=new EventCoast(f,1050)
 for(let i=0;i<200&&!coast.done;i++)coast.advance(.123)
 assert.ok(coast.done&&f.paused&&Math.abs(f.time-1050)<.01)
 assert.ok(f.s.p.distanceTo(position)>1e5)
 assert.equal(f.s.prop,prop)
 assert.ok(h.oxygen<oxygen)
 assert.equal(f.s.primary,'earth')
 assert.equal(f.rate,1)
})

test('A live coast refuses incompatible or unsafe flight states and can stop early',()=>{
 const f=new Flight('earth')
 const initial=f.snapshot()
 assert.throws(()=>new EventCoast(f,0))
 assert.throws(()=>new EventCoast(f,Infinity))
 assert.throws(()=>new EventCoast(f,forecastHorizon+1))
 assert.deepEqual(f.snapshot(),initial)
 f.setThrottle(.4)
 assert.match(coastReason(f,1800),/Cut thrust/)
 f.setThrottle(0)
 const coast=new EventCoast(f,16000)
 coast.advance(.02)
 coast.stop()
 const time=f.time
 coast.advance(.5)
 assert.equal(f.time,time)
 assert.ok(time>0&&time<16000&&f.paused)
 f.s.u.setScalar(0)
 assert.match(coastReason(f,3600),/bound orbit/)
 f.reset('earth-entry')
 assert.match(coastReason(f,1800),/flight sequence/)
})
