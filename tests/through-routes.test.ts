import '../scripts/terrain'
import assert from 'node:assert/strict'
import test from 'node:test'
import {Flight,type Course} from '../src/sim/flight'
import {B,type Id} from '../src/sim/world'
import {forecast} from '../src/sim/forecast'
import {handover,handoverLimit} from '../src/expedition/port-service'
import {RoamBook,safeStop} from '../src/expedition/roam'
import {routeConstraint} from '../src/sim/propulsion'
import {bridgeDrive} from '../src/view/cabin-displays'

const trip=(target:Id,refuel=true):Course=>({mode:'orbit',target,km:B[target].orbit/1000,propulsion:'heighliner',refuel})
function fly(f:Flight,observe:(f:Flight)=>void=()=>{},step=.143){
 const ship=f.s,id=f.startCount
 for(let i=0;f.ap&&i<8700;i++){
  assert.equal(f.s,ship);assert.equal(f.startCount,id);assert.ok(!f.jump)
  observe(f);f.advance(step)
 }
 assert.ok(!f.ap&&!f.s.destroyed,f.events[0]?.text)
}
test('An optional fuel stop makes the PL-01 Moon to Io passage feasible, including engine burns at both ends',()=>{
 const f=new Flight('moon','pl01'),start=f.snapshot()
 const plan=trip('io')
 const failed=forecast({seed:start,course:trip('io',false),trajectory:false})
 assert.match(failed.error,/fuel stop at the Jupiter exit/)
 const estimate=forecast({seed:start,course:plan,trajectory:false})
 assert.equal(estimate.error,'')
 assert.ok(estimate.remaining>4000&&estimate.fuel>f.s.deltaV)
 assert.deepEqual(f.snapshot(),start)
 f.route(plan)
 const stages=new Set<string>()
 fly(f,f=>{
  const rider=f.liners.pilot
  if(rider){assert.equal(rider.from,'earth');assert.equal(rider.to,'jupiter')}
  stages.add(f.tender?'service':rider?'bore':f.guidance?.mode||'')
 })
 for(const phase of ['return-orbit','heighliner','bore','service','transfer'])assert.ok(stages.has(phase),phase)
 assert.equal(f.s.primary,'io')
 assert.equal(f.liners.links.jupiter,'earth')
 assert.equal(f.pending,undefined)
 assert.ok(Math.abs(f.s.deltaV-estimate.remaining)<2)
 assert.ok(Math.abs(f.time-estimate.end)<5)
})
test('Cancelling a fuel stop keeps only actual delivery and drops the leg beyond the exit',()=>{
 const f=new Flight('earth')
 f.route(trip('io'))
 for(let i=0;i<3000&&f.ap&&(f.tender?.elapsed??0)<75;i++)f.advance(.143)
 const tank=f.s.prop
 assert.equal(f.s.primary,'jupiter')
 assert.equal(f.pending?.target,'io')
 assert.ok(f.tender&&tank<f.s.spec.propellant&&f.tender.transfer>.25)
 f.cancel()
 f.advance(.143)
 assert.ok(!f.ap&&!f.tender&&!f.pending&&!f.jump)
 assert.equal(f.s.prop,tank)
 assert.equal(f.s.primary,'jupiter')
})
test('A Galilean departure uses Jupiter as its entrance and a lunar arrival departs directly from the high gate orbit',()=>{
 const f=new Flight('io','ixian')
 f.route(trip('moon'))
 let lunarAltitude=0,source=''
 fly(f,f=>{
  if(f.liners.pilot)source=f.liners.pilot.from
  if(!lunarAltitude&&f.s.primary==='earth'&&f.guidance?.mode==='transfer')lunarAltitude=f.d.alt
 })
 assert.equal(source,'jupiter');assert.ok(lunarAltitude>40e6)
 assert.equal(f.s.primary,'moon')
 assert.ok(Math.abs(f.d.alt-100000)<3200)
})
test('Common hubs do not create a self-loop and non-network moons cannot trigger a disguised jump',()=>{
 for(const [from,to] of [['moon','earth'],['earth','moon'],['io','europa'],['jupiter','callisto'],['saturn','titan'],['titan','caladan']] as const){
  const f=new Flight(from),plan=trip(to),before=f.snapshot()
  const reason=routeConstraint(f,plan)
  assert.ok(reason)
  assert.equal(f.route(plan),reason);assert.deepEqual(f.snapshot(),before)
  assert.ok(!f.ap&&!f.pending&&!f.jump)
 }
})
test('A transfer can be cancelled on either side of boarding and a new hull can be recovered in place',()=>{
 for(const boarded of [false,true]){
  const f=new Flight(),book=new RoamBook(),serial=f.startCount
  f.liners.connect('earth','arrakis')
  f.selectGate('ix')
  assert.ok(book.capture(f))
  assert.ok(handoverLimit(f,'pl01'))
  assert.ok(handoverLimit(f,'galactica'))
  assert.equal(handoverLimit(f,'asterion'),'')
  handover(f,'asterion')
  for(let n=0;n<(boarded?116:65);n++)f.advance(.125)
  assert.equal(safeStop(f),false)
  f.cancel();f.advance(.02)
  assert.equal(f.s.vehicle,boarded?'asterion':'pl01')
  assert.equal(f.startCount,serial)
  assert.equal(f.gateTarget,'ix')
  assert.ok(book.capture(f))
  const time=f.time,p=f.s.p.clone()
  const restored=new Flight('io')
  assert.ok(book.restore(restored))
  assert.ok(restored.paused&&restored.s.p.distanceTo(p)<.001)
  assert.equal(restored.s.vehicle,f.s.vehicle)
  assert.equal(restored.time,time)
  assert.equal(restored.liners.links.earth,'arrakis')
  assert.equal(restored.gateTarget,'ix')
 }
})
test('Flight to a pulsar planet can stop between stars, save, resume and return by warp',()=>{
 const f=new Flight('earth','asterion'),book=new RoamBook()
 const warp=(target:Id):Course=>({target,km:B[target].orbit/1000,fieldLevel:8,mode:'orbit',propulsion:'warp'})
 f.route(warp('draugr'))
 for(let i=0;i<400&&f.ap&&!f.interstellar;i++)f.advance(.143)
 assert.ok(f.interstellar&&f.guidance?.cruise?.engaged)
 assert.equal(bridgeDrive(f)?.status,'FIELD')
 assert.ok(!safeStop(f))
 f.cancel();f.advance(.01)
 assert.ok(book.capture(f))
 const deep=book.stops[0]
 assert.equal(deep.location,'Interstellar space')
 const second=new Flight()
 assert.ok(book.restore(second));assert.ok(second.interstellar)
 second.route(warp('draugr'))
 fly(second)
 assert.equal(second.s.primary,'draugr')
 assert.ok(!second.interstellar)
 second.route(warp('earth'))
 fly(second)
 assert.equal(second.s.primary,'earth')
 assert.ok(!second.interstellar)
 assert.match(routeConstraint(second,warp('lich')),/compact object/)
})
