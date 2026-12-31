import test from 'node:test'
import assert from 'node:assert/strict'
import {Flight} from '../src/sim/flight'
import {forecast} from '../src/sim/forecast'
import {gateInsertion,type GateApproach} from '../src/sim/liner-approach'
import {approachZ,halfBore,linerFrame,toBore,frameVelocity,fromBore,ports,type PortId} from '../src/sim/heighliner'
import {v,forward,delta} from '../src/sim/math'
import {vehicleIds} from '../src/sim/vehicles'
import {instruments} from '../src/sim/telemetry'
import {readFlightFile,reviewCheckpoint,writeFlightFile} from '../src/expedition/flight-file'
import {Rig} from '../src/view/rig'

function finish(f:Flight,dt=.143){
 for(let i=0;i<12000&&f.ap;i++)f.advance(dt)
 assert.equal(f.s.destroyed,'')
 assert.ok(!f.ap,'rendezvous ended')
}
function checkHold(f:Flight,id:PortId,negative=false){
 const pilot=f.liners.pilot
 assert.ok(pilot,f.events[0]?.text)
 assert.equal(pilot.from,id)
 assert.equal(pilot.negative,negative)
 assert.equal(pilot.auto,false)
 assert.equal(f.gateTarget,undefined)
 assert.equal(f.s.primary,id)
 const frame=linerFrame(id,f.time)
 const local=toBore(frame,f.s.p)
 assert.ok(Math.abs(Math.abs(local.z)-halfBore-10000)<1)
 assert.ok(Math.hypot(local.x,local.y)<1)
 assert.ok(frameVelocity(frame,f.s.p).distanceTo(f.s.u)<1e-6)
 assert.ok(forward(f.s.q).dot(delta(frame.p,f.s.p).normalize())>.9998)
 assert.equal(f.actualRate,1)
 const p=pilot.p.clone()
 f.advance(.35)
 assert.ok(p.distanceTo(pilot.p)<1e-5,'remain at rest in the moving reference frame')
 return pilot
}

test('selecting a station tracks its center, remains unpowered and survives an exported checkpoint',()=>{
 const f=new Flight('arrakis','ixian'),before=f.s.p.clone(),fuel=f.s.prop
 f.selectGate('arrakis')
 assert.equal(f.s.prop,fuel)
 assert.equal(f.ap,false)
 assert.ok(before.equals(f.s.p))
 assert.equal(f.targetName,'Arrakis Heighliner')
 assert.ok(f.targetVector().distanceTo(linerFrame('arrakis',f.time).p.sub(f.s.p))<1e-5)
 f.advance(.2)
 const rig=new Rig()
 rig.update(f,0);rig.change('target');rig.update(f,.016)
 assert.ok(forward(rig.camera.quaternion).dot(f.targetVector().normalize())>.99999)
 assert.ok(rig.camera.fov<.1,'optics follow the station instead of fitting the host planet')
 const state=f.snapshot(),copy=readFlightFile(writeFlightFile({state}))
 assert.ok(copy)
 const other=new Flight()
 assert.ok(other.resumeSnapshot(copy.state))
 assert.equal(other.gateTarget,'arrakis')
 assert.equal(other.liners.beacon,'arrakis')
 const broken={...state,linerTarget:'ix' as const}
 assert.equal(other.resumeSnapshot(broken),false)
 assert.equal(reviewCheckpoint({state:broken}),undefined)
 other.select('arrakis')
 assert.equal(other.gateTarget,undefined)
 assert.equal(other.liners.beacon,undefined)
 assert.equal(other.targetName,'Arrakis')
 assert.ok(Math.abs(other.distance-other.d.r)<.00001)
})

test('Earth powered rendezvous from the starting orbit is independent of render cadence near antipodal transfer',()=>{
 const preview=forecast({seed:new Flight().snapshot(),course:{mode:'heighliner',target:'earth',km:420},trajectory:true})
 assert.equal(preview.error,'')
 assert.ok(preview.path.length>3)
 for(const cadence of [.151,.041,.403]){
  const f=new Flight(),s=f.s,initial=s.p.clone(),p=f.s.prop,count=f.startCount
  f.liners.connect('earth','arrakis')
  f.navigate('heighliner','earth')
  assert.equal(f.jump,undefined)
  assert.ok(f.guidance?.rendezvous)
  assert.equal(f.gateTarget,'earth')
  assert.equal(f.time,0)
  assert.ok(initial.equals(s.p))
  assert.equal(s.prop,p)
  const stages=new Set<string>()
  let lastRange=Infinity
  for(let i=0;i<6400&&f.ap;i++){
   const r:GateApproach=f.guidance!.rendezvous!
   stages.add(r.leg)
   if(r.leg==='close'){
    assert.ok(r.range<=lastRange+2,'monotone final approach')
    lastRange=r.range
   }
   f.advance(cadence)
  }
  assert.equal(f.startCount,count)
  assert.equal(f.s,s)
  assert.ok(f.time>10000&&Math.abs(preview.end-f.time)<95)
  assert.ok(Math.abs(f.s.deltaV-preview.remaining)<100)
  assert.ok(s.impulse>3000&&s.prop<p&&s.prop>0)
  for(const name of ['window','burn','coast','brake','close'])assert.ok(stages.has(name),name)
  checkHold(f,'earth')
  const prop=s.prop
  assert.ok(f.guideLiner())
  finish(f)
  assert.equal(f.s.primary,'arrakis')
  assert.equal(f.s.prop,prop)
 }
})

test('all stations accept an insertion outside the structure with a finite, inward closing speed',()=>{
 const f=new Flight('ix','ornithopter')
 for(const id of ports){
  const t=8251.051,frame=linerFrame(id,t),arrival=gateInsertion(id,t,f.s)
  const p=toBore(frame,arrival.p)
  const u=delta(arrival.u,frameVelocity(frame,arrival.p)).applyQuaternion(frame.q.clone().invert())
  assert.ok(p.z>approachZ+48000&&Math.hypot(p.x,p.y)<1e-5,id)
  assert.ok(u.z<0&&Math.hypot(u.x,u.y)<1e-5,id)
  assert.ok(u.z*u.z<2*f.s.spec.rcs/f.s.mass*(p.z-approachZ))
  assert.ok(arrival.q.angleTo(frame.q)<.00001)
 }
})

test('remote jump approaches in every hull end on the same station hold and spend translation fuel',()=>{
 for(const id of vehicleIds){
  const f=new Flight('earth',id),p=f.s.prop
  assert.equal(f.s.vehicle,id)
  f.navigate('heighliner','ix')
  assert.ok(f.jump,id+' '+f.events[0]?.text)
  assert.equal(f.gateTarget,'ix')
  while(f.jump)f.advance(.14)
  assert.equal(f.s.primary,'ix')
  assert.ok(!f.liners.pilot)
  assert.ok(f.distance>74000)
  assert.equal(f.s.prop,p)
  finish(f,.211)
  assert.ok(f.s.prop>0&&f.s.prop<p,id)
  checkHold(f,'ix')
 }
})

test('power-limited transfer refusal preserves the entire flight and offers an explicit jump',()=>{
 const f=new Flight('jupiter')
 f.select('io')
 const before=f.snapshot()
 assert.match(f.navigate('heighliner','jupiter'),/Jump approach/)
 assert.deepEqual(f.snapshot(),before)
 assert.equal(f.ap,false)
 assert.equal(f.jump,undefined)
 f.navigate('gate-jump','jupiter')
 assert.ok(f.ap)
 finish(f)
 checkHold(f,'jupiter')
})

test('reverse-side acquisition keeps a safe line, with no repositioning at engagement',()=>{
 const f=new Flight('arrakis','ixian'),frame=linerFrame('arrakis',f.time)
 f.s.p.copy(fromBore(frame,v(2400,1900,-49000)))
 f.s.u.copy(frameVelocity(frame,f.s.p))
 f.d=instruments(f.s,f.e)
 const initial=f.s.p.clone()
 f.navigate('heighliner','arrakis')
 assert.deepEqual(f.s.p,initial)
 assert.equal(f.jump,undefined)
 finish(f)
 checkHold(f,'arrakis',true)
})

test('a pilot can interrupt and resume final approach without resetting the ship or links',()=>{
 const f=new Flight('earth','ornithopter')
 f.liners.connect('earth','giedi')
 f.navigate('gate-jump','earth')
 for(let i=0;i<105;i++)f.advance(.125)
 assert.equal(f.guidance?.rendezvous?.leg,'close')
 f.cancel()
 assert.equal(f.ap,false)
 assert.equal(f.liners.pilot,undefined)
 assert.equal(f.gateTarget,'earth')
 const mass=f.s.mass
 f.advance(.21)
 assert.equal(f.s.mass,mass)
 f.navigate('heighliner','earth')
 finish(f)
 assert.equal(checkHold(f,'earth').to,'giedi')
})

test('a non-port, an airborne surface approach and a craft with no fuel cannot enter gate guidance',()=>{
 const f=new Flight()
 assert.match(f.navigate('heighliner','moon'),/No Heighliner/)
 assert.equal(f.ap,false)
 f.s.prop=0
 assert.match(f.navigate('gate-jump','earth'),/propellant/)
 assert.equal(f.ap,false)
 const landing=new Flight('earth-entry')
 assert.match(landing.navigate('heighliner','earth'),/Reach orbit/)
})

