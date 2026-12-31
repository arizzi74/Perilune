import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Flight} from '../src/sim/flight'
import {v} from '../src/sim/math'
import {type VehicleId} from '../src/sim/vehicles'
import {atlasWarpDistance,flyDeep,startDeep} from '../src/expedition/deep/flight'
import {contactApertureRadius,contactAxis,contactWorldPoint,type ContactVector} from '../src/expedition/deep/contact-geometry'
import {alignPassage,contactProgress,responseDelay,shipClearance,signal} from '../src/expedition/deep/encounter'
import {deepFromQuery,deepPosition,deepPreset} from '../src/expedition/deep/model'
import {externalSystem} from '../src/expedition/deep/systems'
import {ensureGalaxyBody} from '../src/expedition/galaxy/install'
import {readFlightFile,writeFlightFile} from '../src/expedition/flight-file'

function atChoir(id='choir',vehicle:VehicleId='aurora'){
 const flight=new Flight('earth',vehicle),destination=deepPreset(id)!
 assert.ok(startDeep(flight,destination))
 return flight
}

const read=(flight:Flight)=>readFlightFile(writeFlightFile({state:flight.snapshot()}))

function position(flight:Flight,local:ContactVector){
 const d=flight.s.deep!
 d.local=[...contactWorldPoint(local)]
 flight.s.p.copy(deepPosition(d))
}

function finishJump(flight:Flight){
 assert.ok(flight.jump)
 for(let i=0;i<60&&flight.jump;i++)flight.advance(.2)
 assert.equal(flight.jump,undefined)
}

test('Choir checkpoints preserve a pending reply and Lyra’s already open passage',()=>{
 const flight=atChoir()
 signal(flight)
 const checkpoint=read(flight)
 assert.ok(checkpoint)
 assert.equal(checkpoint.state.body.deep!.answer,responseDelay)
 assert.equal(checkpoint.state.body.deep!.pulse,0)
 assert.ok(flight.resumeSnapshot(checkpoint.state))
 flight.setRate(100)
 flight.advance(.2)
 assert.equal(contactProgress(flight.s.deep!,flight.time),1)
 signal(flight)
 assert.ok(read(flight),'a second transmission can follow the existing reply')

 const lyra=atChoir('resonator','lyra')
 lyra.s.deep!.answer=lyra.time-16
 const boarded=read(lyra)
 assert.ok(boarded)
 assert.equal(boarded.state.body.vehicle,'lyra')
 assert.equal(contactProgress(boarded.state.body.deep!,lyra.time),1)
})

test('Choir checkpoints reject timers beyond the clock and a passage awarded before the reply',()=>{
 for(const field of ['entered','pulse','answer'] as const){
  const flight=atChoir()
  flight.s.deep![field]=flight.time+(field==='answer'?responseDelay+1:1)
  assert.equal(read(flight),undefined,field)
 }
 const flight=atChoir()
 signal(flight)
 flight.s.deep!.passed=true
 assert.equal(read(flight),undefined)
})

test('Choir checkpoints reject the Cantor and ring using the saved hull’s clearance',()=>{
 const flight=atChoir('gate','galactica')
 const edge=contactApertureRadius-shipClearance(flight.s)
 position(flight,[edge-5,0,0])
 assert.ok(read(flight),'just inside the aperture clearance')
 position(flight,[edge+5,0,0])
 assert.equal(read(flight),undefined,'wide hull overlaps the ring')
 position(flight,[0,0,0])
 assert.equal(read(flight),undefined,'inside the Cantor')
 position(flight,[3800,0,-3280])
 assert.ok(read(flight),'clear of the far side')
})

test('atlas planet distances use the same insertion as navigation at the selected factor',()=>{
 const target=externalSystem('andromeda')!.main.id
 assert.ok(ensureGalaxyBody(target))
 for(const [vehicle,factor] of [['aurora',1],['pl01',9.9]] as const){
  const flight=new Flight(target,vehicle),before=flight.snapshot()
  const distance=atlasWarpDistance(flight,target,factor)
  assert.deepEqual(flight.snapshot(),before)
  assert.equal(Boolean(flight.jump),false)
  flight.navigate('warp',target,undefined,undefined,undefined,factor)
  assert.ok(flight.jump)
  assert.equal(distance,flight.jump.distance)
  assert.ok(distance<1000e3,'insertion is local to the selected planet')
 }
})

test('the atlas retains meter-scale separation between Choir destinations',()=>{
 const flight=atChoir(),destination=deepPreset('gate')!
 const expected=v(...destination.local).distanceTo(v(...flight.s.deep!.local))
 assert.ok(expected>1000)
 assert.equal(atlasWarpDistance(flight,destination,5),expected)
})

test('Choir relocation preserves an active reply and leaves a fresh bookmark untouched',()=>{
 const flight=atChoir()
 signal(flight)
 for(let i=0;i<8;i++)flight.advance(.45)
 const from=flight.s.deep!,progress=contactProgress(from,flight.time)
 assert.ok(progress>0&&progress<1)

 const gate=deepFromQuery(new URLSearchParams('deep=gate'))!
 flyDeep(flight,gate,9.9)
 finishJump(flight)
 const to=flight.s.deep!
 assert.equal(to.id,'gate')
 assert.deepEqual(to.local,gate.local)
 assert.equal(to.answer,from.answer)
 assert.equal(to.pulse,from.pulse)
 assert.ok(contactProgress(to,flight.time)>progress)

 const fresh=new Flight('earth','aurora')
 assert.ok(startDeep(fresh,gate))
 assert.equal(fresh.s.deep!.answer,undefined)
 assert.equal(fresh.s.deep!.pulse,undefined)
})

test('Choir relocation retains a completed exchange after passage and after boarding Lyra',()=>{
 for(const [id,vehicle,passed] of [['gate','aurora',true],['resonator','lyra',undefined]] as const){
  const flight=atChoir(id,vehicle),from=flight.s.deep!
  from.answer=flight.time-16
  if(passed){
   from.passed=true
   from.pulse=from.answer-responseDelay
   position(flight,[3800,0,-3320])
  }
  const {prop}=flight.s
  flyDeep(flight,deepPreset('choir')!,9.9)
  finishJump(flight)

  assert.equal(flight.s.vehicle,vehicle)
  assert.equal(flight.s.prop,prop)
  assert.equal(flight.s.deep!.passed,passed)
  assert.equal(flight.s.deep!.answer,from.answer)
  assert.equal(flight.s.deep!.pulse,from.pulse)
  assert.equal(contactProgress(flight.s.deep!,flight.time),1)
  assert.ok(read(flight))
 }
})

test('Choir relocation clears old guidance and keeps collision checks',()=>{
 const flight=atChoir('gate')
 flight.s.deep!.answer=flight.time-16
 alignPassage(flight,true)
 assert.ok(flight.ap)
 flyDeep(flight,deepPreset('resonator')!,9.9)
 finishJump(flight)
 assert.ok(!flight.ap)
 assert.equal(contactProgress(flight.s.deep!,flight.time),1)

 position(flight,[8000,0,3500])
 flight.s.u.fromArray(contactAxis).multiplyScalar(-1000)
 const before=flight.s.deep!.local.slice()
 assert.match(flyDeep(flight,deepPreset('choir')!,5),/Clear the Choir ring/)
 assert.equal(flight.jump,undefined)
 assert.deepEqual(flight.s.deep!.local,before)
})

test('Choir relocation discards invalid exchange timers and an unearned passage',()=>{
 const flight=atChoir()
 const from=flight.s.deep!
 from.answer=flight.time+responseDelay+1
 from.pulse=flight.time+1
 from.passed=true
 flyDeep(flight,deepPreset('gate')!,9.9)
 finishJump(flight)
 assert.equal(flight.s.deep!.answer,undefined)
 assert.equal(flight.s.deep!.pulse,undefined)
 assert.equal(flight.s.deep!.passed,undefined)
})

test('Choir lights and receiver use exactly three pulses in each direction',async()=>{
 const {radioFrame,echoTrain,beaconTrain}=await import('../src/expedition/deep/radio')
 const d={pulse:0,answer:responseDelay}
 assert.equal(radioFrame({},0),undefined)
 assert.equal(radioFrame(d,-.01),undefined)
 for(const [stamp,echo] of [[0,false],[responseDelay,true]] as const){
  const {spacing,length}=echo?echoTrain:beaconTrain
  for(let n=0;n<3;n++){
   const t=stamp+spacing*n
   const peak=radioFrame(d,t+length*.5)!
   assert.equal(peak.index,n)
   assert.equal(peak.echo,echo)
   assert.ok(peak.intensity>.999)
   assert.equal(radioFrame(d,t+(length+spacing)*.5),undefined)
  }
  assert.equal(radioFrame(d,stamp+spacing*3+.07),undefined)
 }
 assert.equal(radioFrame({pulse:18,answer:3},18.1)?.echo,false)
 assert.equal(radioFrame({answer:-16},.01),undefined)
})
