import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Flight} from '../src/sim/flight'
import {instruments} from '../src/sim/telemetry'
import {slot} from '../src/sim/warp'
import {configure,emergency} from '../src/expedition/survival'
import {placeSite} from '../src/expedition/sites'
import {beginRescue,endRescue} from '../src/expedition/fleet/rescue'
import {startStation,setAssist} from '../src/expedition/fleet/orbit'
import {boardApollo,launchEagle,releaseEagle,phaseToApollo,jumpToApollo,startSortie} from '../src/expedition/fleet/sortie'

function parkingOrbit(){
 const f=new Flight()
 startSortie(f)
 releaseEagle(f)
 const o=slot('moon',45000,f.e,f.time,0)
 f.s.place('moon',o.p,o.u,o.q)
 f.d=instruments(f.s,f.e)
 return f
}

test('a bus failure cuts 5× docking pulses within the same frame',()=>{
 const f=new Flight()
 startStation(f,'iss','dragon')
 const h=configure(f.s,true)!
 h.health[1]=0
 h.battery=.00003
 setAssist(f,true)
 const onePulse=Flight.branch(f.snapshot())
 onePulse.advance(.08)
 f.setRate(5)
 f.advance(.5)
 assert.equal(h.battery,0)
 assert.equal(f.s.station!.assist,false)
 assert.equal(f.actualRate,1)
 assert.equal(f.rate,1)
 assert.equal(f.s.prop,onePulse.s.prop)
 assert.equal(f.translation.length(),0)
 assert.match(f.events[0].text,/avionics/)
})

test('docking and lunar braking honor crew emergency response time',()=>{
 const approach=new Flight()
 startStation(approach,'gateway')
 setAssist(approach,true)
 approach.setRate(5)
 const lunar=parkingOrbit()
 phaseToApollo(lunar)
 lunar.s.sortie!.transfer={stage:'brake',arrival:lunar.time+95,wait:0}
 for(const f of [approach,lunar]){
  const h=configure(f.s,true)!,start=f.time
  h.oxygen=0;h.danger=5
  f.advance(.27)
  assert.ok(Math.abs(f.time-start-.27)<1e-6)
  assert.equal(f.actualRate,1)
  assert.ok(h.danger>5&&h.danger<5.28)
 }
})

test('a rescue cannot queue a lunar burn, and pilot throttle takes over immediately',()=>{
 const f=parkingOrbit()
 beginRescue(f)
 assert.match(phaseToApollo(f),/rescue/)
 assert.match(jumpToApollo(f),/rescue/)
 assert.ok(!f.s.sortie!.transfer&&!f.jump)
 endRescue(f)
 phaseToApollo(f)
 assert.ok(f.s.sortie!.transfer)
 const prop=f.s.prop
 f.setThrottle(.12)
 f.advance(.1)
 assert.equal(f.s.sortie!.transfer,undefined)
 assert.equal(f.s.throttle,.12)
 assert.ok(f.s.prop<prop)
})

test('propulsion and power failure preserve both Eagle stages and the occupied cabin',()=>{
 const f=new Flight()
 placeSite(f,'moon','eagle')
 const initial=f.s,h=configure(initial,true)!
 h.oxygen=11;h.parts=2
 emergency(f,'engine')
 assert.match(launchEagle(f),/propulsion/)
 h.health[0]=1;h.battery=0
 assert.match(launchEagle(f),/power/)
 assert.ok(f.s===initial&&!f.s.descent&&!f.ap)
 assert.equal(f.s.services,h)
 assert.equal(h.oxygen,11)
 assert.equal(h.parts,2)
})

test('Apollo crew stores survive undocking, rendezvous and boarding on standby',()=>{
 const f=new Flight()
 startSortie(f)
 const h=configure(f.s,true)!
 h.oxygen=11;h.parts=1;h.battery=29
 releaseEagle(f)
 assert.equal(f.s.services,h)
 jumpToApollo(f)
 for(let i=0;i<100&&f.jump;i++)f.advance(.25)
 setAssist(f,true)
 f.setRate(5)
 for(let i=0;i<300&&f.s.station?.assist;i++)f.advance(.25)
 assert.ok(f.s.station?.docked)
 assert.ok(h.oxygen<11&&h.parts===1)
 const before=structuredClone(h)
 configure(f.s,false)
 boardApollo(f)
 assert.equal(f.s.vehicle,'apollo')
 assert.equal(f.s.services?.enabled,false)
 assert.deepEqual(configure(f.s,true),before)
})

test('repeated recovery and deployment keep the carrier and pod stores independent',()=>{
 const f=new Flight('earth','galactica')
 const carrier=configure(f.s,true)!
 carrier.battery=138;carrier.oxygen=720;carrier.parts=17
 f.deployLander()
 const pod=f.s.services!
 pod.battery=11;pod.oxygen=9;pod.parts=1
 emergency(f,'radiator')
 f.recoverLander()
 assert.equal(f.s.services,carrier)
 const save=JSON.parse(JSON.stringify(f.snapshot()))
 assert.ok(f.resumeSnapshot(save))
 for(let i=0;i<4;i++){
  f.deployLander()
  assert.deepEqual(f.s.services,pod)
  assert.equal(f.s.vehicle,'pl01')
  f.recoverLander()
  assert.deepEqual(f.s.services,carrier)
  assert.equal(f.s.vehicle,'galactica')
  assert.ok(f.paused)
 }
})
