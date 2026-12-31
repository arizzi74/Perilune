import {test} from 'node:test'
import assert from 'node:assert/strict'
import {PerspectiveCamera,Vector3 as V} from 'three'
import {Flight} from '../src/sim/flight'
import {B,circular} from '../src/sim/world'
import {vehicleIds} from '../src/sim/vehicles'
import {reviewCheckpoint,readFlightFile,writeFlightFile} from '../src/expedition/flight-file'
import {placeSite,placeSurface,siteAt} from '../src/expedition/sites'
import {RoamBook,safeStop} from '../src/expedition/roam'
import {odysseyFor,searchOdyssey} from '../src/odyssey/catalog'
import {stageMoon,stageSwarm} from '../src/odyssey/stage'
import {atMonolith,cueFor,transmit,fromOrbit,receivedReply} from '../src/odyssey/contact'
import {jovianCamera} from '../src/odyssey/camera'
import {LUNAR_SITE,lunarDistance} from '../src/odyssey/lunar-site'
import {shockArrival,novaShockRadius} from '../src/odyssey/nova-model'
import {swarmAge,lunarAge,lunarFace,novaAge,validOdyssey,ENCLOSURE,SECOND_SUN} from '../src/odyssey/state'

test('a survey answers on the pilot’s side, even after a walk behind the monolith and a saved flight',()=>{
 const f=new Flight('moon')
 assert.ok(stageMoon(f))
 assert.ok(transmit(f))
 assert.equal(lunarFace(f),1)
 assert.ok(!Object.hasOwn(f.odyssey!,'rear'))
 for(const side of [-1,1]){
  const offset=new V(13*side,0,18*side)
  assert.ok(transmit(f,true,offset))
  assert.equal(lunarFace(f),side)
  offset.negate()
  assert.equal(lunarFace(f),side)
  const file=readFlightFile(writeFlightFile({state:f.snapshot(),site:f.surfacePoint}))
  assert.ok(file)
  const next=Flight.branch(file.state)
  assert.equal(lunarFace(next),side)
  assert.ok(transmit(next))
  assert.equal(lunarFace(next),1)
 }
 // A radio pulse from a lander behind the slab also faces the transmitter.
 assert.ok(placeSurface(f,'moon',LUNAR_SITE.lat+.006,LUNAR_SITE.lon))
 assert.ok(atMonolith(f)&&transmit(f))
 assert.equal(lunarFace(f),-1)
 stageSwarm(f)
 assert.equal(lunarFace(f),1)
 assert.ok(!Object.hasOwn(f.odyssey!,'rear'))
})

function wait(f:Flight,seconds:number){
 for(let left=seconds;left>1e-8;left-=.25)f.advance(Math.min(left,.25))
}
const close=(a:number,b:number,tolerance=1e-6)=>assert.ok(Math.abs(a-b)<tolerance,`${a} vs ${b}`)

test('The story has discoverable starts without executing commands from a bookmark',()=>{
 assert.deepEqual(searchOdyssey('2010').map(c=>c.id),['odyssey','swarm','nova'])
 assert.equal(searchOdyssey('dune').length,0)
 assert.equal(searchOdyssey('Io').length,0)
 assert.equal(searchOdyssey('2001: A Space Odyssey').length,3)
 assert.equal(searchOdyssey('2010 The Year We Make Contact').length,3)
 assert.equal(searchOdyssey('lunar monolith')[0].id,'odyssey')
 assert.equal(odysseyFor('nova')?.start,ENCLOSURE-5)
 assert.equal(odysseyFor('second-sun')?.start,SECOND_SUN)
 assert.equal(odysseyFor('monolith')?.id,'odyssey')
 assert.equal(odysseyFor('nova/restore'),undefined)
 assert.equal(odysseyFor('constructor'),undefined)
})

test('The site persists in free roam and the echo stays dormant until deliberately activated',()=>{
 const f=new Flight('moon')
 assert.equal(f.snapshot().odyssey,undefined)
 assert.equal(transmit(f),false)
 assert.ok(placeSite(f,'moon'))
 assert.equal(cueFor(f),undefined)
 assert.ok(placeSite(f,'monolith'))
 assert.equal(siteAt(f)?.id,'monolith')
 assert.equal(cueFor(f),'moon')
 close(lunarDistance(f),86,.05)
 assert.equal(lunarAge(f),-1)
 wait(f,5)
 assert.equal(lunarAge(f),-1)
 assert.equal(transmit(f),true)
 wait(f,10)
 close(lunarAge(f),10)
 assert.equal(swarmAge(f),-1)
 assert.equal(fromOrbit(f),false)
 const s=readFlightFile(writeFlightFile({state:f.snapshot(),site:f.surfacePoint}))
 assert.ok(s)
 close(lunarAge(Flight.branch(s.state)),10)
 assert.equal(s.site?.lat,LUNAR_SITE.lat)
 assert.ok(stageMoon(f,'starship'))
 assert.equal(f.s.vehicle,'starship')
 assert.ok(atMonolith(f))
 assert.equal(lunarAge(f),-1)
 assert.ok(stageMoon(f,'aurora'))
 assert.equal(f.s.vehicle,'pl01')
 assert.equal(f.odyssey?.chapter,'landing')
})

test('A reply sent on foot remains available at a distant lunar lander after boarding and restoring',()=>{
 const f=new Flight()
 for(const offset of [.015,.1]){
  assert.ok(placeSurface(f,'moon',LUNAR_SITE.lat+offset,LUNAR_SITE.lon))
  assert.ok(lunarDistance(f)>400&&lunarDistance(f)<3000)
  assert.ok(!atMonolith(f)&&!transmit(f))
  assert.equal(cueFor(f),undefined)
  assert.ok(transmit(f,true)) // EVA survey in reach of the slab
  wait(f,3.75)
  assert.equal(cueFor(f),undefined)
  assert.ok(!receivedReply(f))
  wait(f,.25)
  assert.equal(cueFor(f),'reply')
  assert.ok(receivedReply(f))
  wait(f,21)
  assert.ok(!transmit(f)&&!fromOrbit(f))
  assert.equal(lunarAge(f),25)
  assert.equal(f.s.primary,'moon')
  assert.ok(!f.jump&&!f.ap&&f.s.onGround)
  f.odyssey!.guided=false
  const file=readFlightFile(writeFlightFile({state:f.snapshot(),site:f.surfacePoint}))
  assert.ok(file)
  const next=new Flight()
  assert.ok(next.resumeSnapshot(file.state))
  assert.equal(next.odyssey?.guided,false)
  assert.equal(cueFor(next),'reply')
  assert.ok(receivedReply(next)&&!transmit(next))
  next.s.onGround=false
  assert.equal(cueFor(next),undefined)
  assert.ok(!receivedReply(next))
 }
})

test('Surface presets preserve their real epoch and elapsed clock',()=>{
 const f=new Flight()
 assert.ok(placeSurface(f,'europa',69,-53,'pl01',146000))
 assert.equal(f.time,146000)
 assert.equal(f.elapsed,0)
 const original=f.s.p.clone()
 wait(f,1)
 assert.equal(f.elapsed,1)
 assert.ok(f.s.p.distanceTo(original)>1)
 assert.ok(reviewCheckpoint({state:f.snapshot(),site:f.surfacePoint}))
})

test('The moving camera does not move the hull in any ship, aspect ratio or stage',()=>{
 for(const id of vehicleIds){
  const f=new Flight()
  stageSwarm(f,id)
  assert.equal(f.s.vehicle,id)
  const r=B.jupiter.r*4.12
  close(f.d.r,r)
  close(f.s.u.length(),circular(B.jupiter,r))
  close(f.s.p.dot(f.s.u)/r,0)
  assert.equal(f.s.throttle,0)
  assert.equal(f.ap,false)
  const pose=f.snapshot(),c=new PerspectiveCamera()
  for(const aspect of [320/760,393/852,1,16/9,2.4]){
   c.aspect=aspect
   assert.equal(jovianCamera(c,f),true)
   const craft=new V().project(c)
   const planet=f.s.p.clone().negate().project(c)
   assert.ok(Math.max(Math.abs(craft.x),Math.abs(craft.y))<.8,id)
   assert.ok(Math.max(Math.abs(planet.x),Math.abs(planet.y))<.32,id)
   assert.ok(c.near>.01&&c.far>c.position.length()*1.5)
   assert.ok(c.projectionMatrix.elements.every(Number.isFinite))
  }
  assert.deepEqual(f.snapshot(),pose)
  f.odyssey!.guided=false
  assert.equal(jovianCamera(c,f),false)
  f.reset('jupiter')
  assert.equal(f.odyssey,undefined)
  assert.equal(cueFor(f),undefined)
 }
})

test('Jupiter can be changed and restored from the current orbit without teleporting',()=>{
 const f=new Flight('jupiter','asterion'),old=f.snapshot()
 assert.equal(swarmAge(f),-1)
 assert.ok(fromOrbit(f))
 assert.equal(swarmAge(f),0)
 assert.equal(cueFor(f),'jupiter')
 f.odyssey=undefined
 assert.deepEqual(f.snapshot(),old)
 assert.ok(!fromOrbit(new Flight('jupiter-entry')))
 assert.ok(!fromOrbit(new Flight('io')))
})

test('A deliberate pulse, summon or replay starts at normal speed and leaves time controls available',()=>{
 const f=new Flight('earth')
 f.setRate(10000)
 f.paused=true
 assert.equal(transmit(f),false)
 assert.equal(fromOrbit(f),false)
 assert.equal(f.rate,10000)
 assert.ok(f.paused)
 const begin=(send:(f:Flight)=>boolean,age:typeof lunarAge)=>{
  f.setRate(10000)
  f.paused=true
  assert.ok(send(f))
  assert.ok(!f.paused&&f.autoTime)
  assert.equal(f.actualRate,1)
  assert.equal(f.rate,1)
  wait(f,.25)
  close(age(f),.25)
 }
 stageMoon(f)
 begin(transmit,lunarAge)
 f.reset('jupiter')
 begin(fromOrbit,swarmAge)
 f.setRate(10)
 wait(f,.25)
 close(swarmAge(f),2.75)
 begin(fromOrbit,swarmAge)
})

test('The swarm advances in simulation time, coasts and survives the checkpoint and free-roam paths',()=>{
 const f=new Flight(),storage=new Map<string,string>()
 const book=new RoamBook({getItem:k=>storage.get(k)??null,setItem:(k,v)=>{storage.set(k,v)}})
 stageSwarm(f,'pl01')
 wait(f,40)
 close(swarmAge(f),40)
 const snapshot=f.snapshot()
 f.paused=true
 wait(f,2)
 close(swarmAge(f),40)
 f.paused=false
 wait(f,17)
 close(novaAge(f),1)
 assert.notEqual(f.odyssey,snapshot.odyssey)
 assert.ok(safeStop(f))
 assert.ok(book.capture(f))
 const next=new Flight('earth')
 assert.ok(book.restore(next))
 assert.ok(next.paused)
 close(novaAge(next),1)
 const file=readFlightFile(writeFlightFile({state:snapshot}))
 assert.ok(file)
 assert.ok(next.resumeSnapshot(file.state))
 assert.ok(next.paused)
 close(swarmAge(next),40)
 next.setRate(10)
 wait(next,6)
 assert.ok(swarmAge(next)>=SECOND_SUN)
 const control=Flight.branch({...snapshot,odyssey:undefined})
 wait(control,17)
 assert.deepEqual(control.s.p,f.s.p)
 assert.deepEqual(control.s.u,f.s.u)
 assert.equal(control.odyssey,undefined)
 assert.equal(transmit(next),false)
})

test('A corrupt story record cannot alter a live ship, camera or clock',()=>{
 const f=new Flight('io'),saved=f.snapshot()
 for(const o of [false,null,{},[],{chapter:'moon',since:0,guided:0},{chapter:'constructor',since:0,guided:false},
  ...[NaN,Infinity,-12,1e15].map(since=>({chapter:'jupiter',since,guided:true})),
  {chapter:'landing',since:0,guided:true,rear:true},{chapter:'jupiter',since:0,guided:true,rear:true},
  {chapter:'moon',since:0,guided:true,rear:false},{chapter:'moon',since:0,guided:true,rear:1},
  {chapter:'moon',since:0,guided:true,route:'jump'}]){
  assert.equal(validOdyssey(o,f.time),false)
  const state={...saved,odyssey:o} as typeof saved
  assert.equal(reviewCheckpoint({state}),undefined)
  assert.equal(f.resumeSnapshot(state),false)
  assert.deepEqual(f.snapshot(),saved)
 }
})

test('The hull impact, lighting and moving front intersect at the same instant',()=>{
 for(const r of [1,1.1,2.1,4.12,5.9,9.34,14]){
  const t=shockArrival(r*B.jupiter.r)
  close(novaShockRadius(t),r)
 }
 close(shockArrival(B.jupiter.r*4.12),10.4,.03)
})

test('The free-roam book records a deliberate signal or restoration while the pilot stays put',()=>{
 const f=new Flight('earth'),device=new Map<string,string>()
 const book=new RoamBook({getItem:k=>device.get(k)??null,setItem:(k,v)=>{device.set(k,v)}})
 const coast=(seconds:number)=>{
  for(let i=0;i<seconds*4;i++){f.advance(.25);book.observe(f)}
 }
 assert.ok(book.capture(f))
 stageMoon(f)
 coast(7)
 assert.equal(book.stops[0].state.body.primary,'earth')
 assert.equal(transmit(f),true)
 coast(7)
 assert.equal(book.stops[0].state.odyssey?.chapter,'moon')
 assert.equal(book.stops[1].state.body.primary,'earth')
 stageSwarm(f)
 coast(7)
 assert.equal(book.stops[0].state.body.primary,'moon')
 assert.ok(fromOrbit(f))
 coast(7)
 assert.equal(book.stops[0].state.odyssey?.chapter,'jupiter')
 f.odyssey=undefined
 coast(7)
 assert.equal(book.stops[0].state.odyssey,undefined)
 assert.equal(book.stops[0].state.body.primary,'jupiter')
 assert.equal(book.stops[1].state.body.primary,'moon')
})
