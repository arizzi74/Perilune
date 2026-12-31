import '../scripts/terrain'
import assert from 'node:assert/strict'
import test from 'node:test'
import {Flight} from '../src/sim/flight'
import {emitterLight} from '../src/sim/eclipse'
import {luminous} from '../src/sim/world'
import {placeSite,placeSurface} from '../src/expedition/sites'
import {configure} from '../src/expedition/survival'
import {predictObserver} from '../src/expedition/events/observer'
import {anglesAt,apparentLimb,geometryAt,type AlignmentEvent} from '../src/expedition/events/geometry'
import {alignmentEvent,progress,eventTime} from '../src/expedition/events/model'
import {coastReason,EventCoast} from '../src/expedition/events/coast'

const finish=(f:Flight,target:number)=>{
 const c=new EventCoast(f,target)
 let message=''
 for(let i=0;i<35000&&!c.done;i++)message=c.advance(.039+.013*(i%9))
 assert.ok(c.done&&f.paused&&f.rate===1)
 return message
}
const forecast=(f:Flight)=>{
 const seed=f.snapshot()
 const events=predictObserver(structuredClone(seed))
 assert.deepEqual(seed,f.snapshot())
 assert.ok(events.length)
 return events
}

function verifyContacts(f:Flight,events:AlignmentEvent[]){
 const primary=f.s.primary,prop=f.s.prop
 const marks=events.flatMap(a=>{
  const event=alignmentEvent(a)
  assert.ok(a.local)
  assert.deepEqual(event.views,['Overview','Eyepiece'])
  for(const u of [0,.08,.12,.16,.32,.49,.5,.61,.68,.88,.92,1])
   assert.ok(Math.abs(progress(event,eventTime(event,u))-u)<1e-8)
  const times=[...event.marks.map(([time])=>time),(a.start+(a.second??a.peak))/2,((a.third??a.peak)+a.end)/2]
  return times.map(time=>({a,time}))
 })
 for(const {a,time} of marks.sort((a,b)=>a.time-b.time)){
  const note=finish(f,time)
  assert.ok(Math.abs(f.time-time)<.0005,note)
  assert.equal(f.s.primary,primary)
  assert.equal(f.s.prop,prop)
  assert.equal(f.s.onGround,a.local==='site')
  const actualSource=f.s.relative(f.e,a.source),actualScreen=f.s.relative(f.e,a.screen)
  const sky=geometryAt(a,time)
  const measured=anglesAt(a,actualSource,actualScreen)
  // When the host planet is in front, the forecast stores the opposite
  // of the ship's inertial position in its current orbital frame.
  if(a.screen===primary)assert.ok(f.s.p.clone().add(sky.screen).length()<2)
  assert.ok(Math.abs(measured.outer-sky.angles.outer)<3e-6)
  assert.ok(Math.abs(measured.obscured-sky.angles.obscured)<.0005,
   a.source+' obscured at '+time+' · measured '+measured.obscured+', predicted '+sky.angles.obscured)
  if(time===a.start||time===a.end){
   const limb=apparentLimb(a,actualSource,actualScreen)
   assert.ok(Math.abs(limb.edge-1)<.0005)
  }
  if(luminous(a.source)){
   const illumination=emitterLight(f.e,f.s.absolute(f.e),a.source)
   assert.ok(Math.abs(1-illumination-sky.angles.obscured)<.0005)
  }
 }
}

test('Orbital observer follows Earth eclipses and lunar occultations across repeated live coasts',()=>{
 const f=new Flight('earth')
 const events=forecast(f)
 assert.ok(events.some(a=>a.source==='sun')&&events.some(a=>a.source==='moon'))
 verifyContacts(f,events)
 const next=forecast(f)
 assert.ok(next.every(a=>a.start>=f.time))
})

test('Two stellar disks and a planet can independently disappear behind a generated primary',()=>{
 const f=new Flight('mw51705241857w3')
 const events=forecast(f)
 assert.ok(events.some(a=>a.source==='mw51705241857a'))
 assert.ok(events.some(a=>a.source==='mw51705241857b'))
 assert.ok(events.some(a=>!luminous(a.source)))
 verifyContacts(f,events)
})

test('A topocentric observer on Io sees Jupiter cover the Sun only above the site horizon',()=>{
 const f=new Flight()
 assert.ok(placeSurface(f,'io',0,0))
 const [event]=forecast(f)
 assert.equal(event.screen,'jupiter')
 assert.equal(event.obscured,1)
 verifyContacts(f,[event])
 assert.ok(placeSurface(f,'io',0,180))
 assert.equal(predictObserver(f.snapshot()).filter(a=>a.screen==='jupiter').length,0)
})

test('A speed-limited low orbit around Bennu still yields a complete Sun contact forecast',()=>{
 const f=new Flight('bennu')
 f.setRate(10000)
 assert.equal(f.actualRate,20)
 const [event]=forecast(f)
 assert.equal(event.source,'sun')
 assert.equal(event.screen,'bennu')
 assert.ok(event.peak>60*20)
 verifyContacts(f,[event])
})

test('A rotating landing site in the Finisio binary sees a partial transit and a total occultation',()=>{
 const f=new Flight()
 assert.ok(placeSite(f,'finisio'))
 const events=forecast(f)
 const partial=events.find(a=>a.obscured<1)!,total=events.find(a=>a.obscured===1)!
 assert.ok(partial?.second&&partial.third&&total)
 assert.ok(Math.abs(partial.obscured-.02292)<1e-5)
 assert.ok(alignmentEvent(partial).marks.some(([,label])=>label==='Fully inside'))
 verifyContacts(f,[partial,total])
})

test('An incident stops coasting before the crew is in danger, and active warnings block a restart',()=>{
 const f=new Flight('earth')
 const h=configure(f.s,true)!
 h.next=2
 const msg=finish(f,590000)
 assert.ok(Math.abs(f.time-2)<.00001)
 assert.equal(h.count,1)
 assert.equal(h.danger,0)
 assert.match(msg,/Crew alert/)
 assert.match(coastReason(f,1800),/Power bus/)
 assert.throws(()=>new EventCoast(f,1800))
 h.health.fill(1);h.battery=.139*h.capacity
 assert.match(coastReason(f,1800),/reserve low/)
 h.battery=h.capacity;h.oxygen=.12*h.supply+.00001
 assert.match(finish(f,1800),/Oxygen reserve low/)
 assert.ok(f.time<=18&&h.oxygen>0&&!f.s.destroyed)
})

test('Manual input, a live maneuver and a detached lander block astronomical time advance',()=>{
 const f=new Flight('earth')
 f.translation.x=.2
 assert.match(coastReason(f,1800),/stabilize/)
 f.translation.setScalar(0)
 f.reset('earth-entry')
 assert.match(coastReason(f,1800),/sequence/)
 f.reset('moon','galactica')
 f.deployLander()
 assert.ok(f.carrier)
 assert.match(coastReason(f,1800),/carrier/)
 assert.deepEqual(predictObserver(f.snapshot()),[])
})
