import assert from 'node:assert/strict'
import test from 'node:test'
import {Flight} from '../src/sim/flight'
import {circular} from '../src/sim/world'
import {Craft} from '../src/sim/ship'
import {instruments} from '../src/sim/telemetry'
import {v} from '../src/sim/math'
import {defaultPorts,linerFrame,passageTurn,pair,ports,solarPorts,transport,validLinks,fromBore,toBore,linerSweep,type Links,type PortId} from '../src/sim/heighliner'
import {reviewCheckpoint,readFlightFile,writeFlightFile} from '../src/expedition/flight-file'

const near=(a:number,b:number,tolerance=1e-6)=>assert.ok(Math.abs(a-b)<=tolerance,`${a} differs from ${b}`)
const finish=(f:Flight,limit=1200)=>{
 for(let i=0;i<limit&&f.liners.pilot;i++)f.advance(.05)
 assert.equal(f.liners.pilot,undefined,'transit should finish')
}

test('all directed pairings preserve a valid reciprocal network and swap the displaced links',()=>{
 for(const from of ports)for(const to of ports){
  if(from===to)continue
  const links={...defaultPorts},a=links[from],b=links[to]
  const next=pair(links,from,to)
  assert.ok(validLinks(next),`${from} to ${to}`)
  assert.equal(next[from],to);assert.equal(next[to],from)
  assert.equal(next[a],b);assert.equal(next[b],a)
  assert.equal(links[from],a,'pairing leaves the original network untouched')
 }
})

test('the frame pose, bore map, and transport velocity are reciprocal',()=>{
 for(const from of ports)for(const to of ports){
  if(from===to)continue
  const a=linerFrame(from,12345),b=linerFrame(to,12345)
  const local=v(112,-87,4200),p=fromBore(a,local)
  assert.ok(toBore(a,p).distanceTo(local)<1e-6)
  const mapped=p.clone().sub(a.p).applyQuaternion(passageTurn(a,b)).add(b.p)
  const craft=new Craft('aurora')
  craft.p.copy(p);craft.u.copy(a.u).add(v(0,33,-12));craft.q.copy(a.q)
  const initialP=craft.p.clone(),initialU=craft.u.clone(),initialQ=craft.q.clone()
  transport(craft,a,b)
  assert.ok(craft.p.distanceTo(mapped)<1e-7,`${from} to ${to}: position`)
  assert.equal(craft.primary,to)
  transport(craft,b,a)
  assert.equal(craft.primary,from)
  assert.ok(craft.p.distanceTo(initialP)<1e-6,`${from} to ${to}: return position`)
  assert.ok(craft.u.distanceTo(initialU)<1e-6,`${from} to ${to}: return velocity`)
  assert.ok(craft.q.angleTo(initialQ)<1e-7,`${from} to ${to}: return attitude`)
 }
})

test('manual boarding stages outside the mouth, controls can cross, and cancellation releases in the current orbit',()=>{
 const f=new Flight('earth','aurora'),fuel=f.s.prop
 assert.equal(f.chooseLiner('earth','saturn','approach'),true)
 assert.equal(f.phase,'Heighliner');assert.equal(f.s.primary,'earth')
 assert.ok(f.liners.pilot!.p.z>12000)
 assert.equal(f.s.prop,fuel)
 f.translation.z=-1
 for(let i=0;i<25;i++)f.advance(.05)
 assert.ok(f.liners.pilot!.p.z<22000,'manual translation moves the staged ship toward the throat')
 f.cancel()
 assert.ok(f.liners.pilot,'cancel releases guidance while keeping the manual liner flight active')
 assert.equal(f.liners.pilot!.auto,false)
 f.releaseLiner()
 assert.equal(f.liners.pilot,undefined)
 assert.equal(f.s.primary,'earth')
 assert.equal(f.s.destroyed,'')
 assert.equal(f.s.throttle,0)
})

test('guided transit reaches the paired orbit and keeps ship resources',()=>{
 const f=new Flight('earth','aurora'),fuel=f.s.prop,heat=f.s.driveHeat
 assert.equal(f.chooseLiner('earth','saturn','approach'),true)
 assert.equal(f.liners.pilot!.auto,false)
 assert.equal(f.guideLiner(),true)
 assert.equal(f.ap,true)
 finish(f)
 assert.equal(f.s.primary,'saturn')
 assert.equal(f.liners.arrived,'saturn')
 assert.equal(f.phase,'Orbit')
 assert.equal(f.s.prop,fuel)
 assert.equal(f.s.destroyed,'')
 assert.ok(f.s.driveHeat>=heat)
})

test('flight film bookmarks sample the same transit at rest and leave both clocks untouched',()=>{
 for(const at of [0,.125,1/3,.5,13/24,.875,.98,1]){
  const live=new Flight('earth','asterion'),f=new Flight('earth','asterion')
  const prop=f.s.prop,time=f.time,elapsed=f.elapsed
  assert.ok(live.chooseLiner('earth','saturn','auto'))
  for(let i=0;i<Math.round(at*24*120);i++)live.advance(1/120)
  assert.ok(f.chooseLiner('earth','saturn','approach',at))
  assert.equal(f.time,time);assert.equal(f.elapsed,elapsed)
  assert.equal(f.s.prop,prop);assert.equal(f.s.throttle,0)
  assert.equal(f.ap,false);assert.equal(f.s.primary,live.s.primary)
  assert.equal(f.liners.beacon,live.s.primary)
  assert.equal(f.target,live.target)
  if(at===1){
   assert.equal(f.liners.pilot,undefined)
   assert.equal(f.liners.arrived,'saturn')
   near(f.s.u.length(),circular(f.d.b,f.s.p.length()))
   assert.ok(f.guideLiner())
   assert.equal(f.target,'earth')
   finish(f);assert.equal(f.s.primary,'earth')
  }else{
   const pilot=f.liners.pilot!
   near(pilot.p.z,live.liners.pilot!.p.z,3)
   assert.equal(pilot.velocity.lengthSq(),0)
   const z=pilot.p.z
   f.advance(.1)
   near(pilot.p.z,z)
   assert.ok(f.guideLiner())
   finish(f);assert.equal(f.s.primary,'saturn')
  }
 }
})

test('malformed flight bookmarks stay at the staged approach',()=>{
 for(const at of [NaN,Infinity,-.3,1.01]){
  const f=new Flight('earth','asterion')
  assert.ok(f.chooseLiner('earth','saturn','approach',at))
  assert.equal(f.liners.pilot!.progress,0)
  assert.equal(f.ap,false)
 }
})

test('automatic transit pauses without moving and can be resumed',()=>{
 const f=new Flight('mars','lyra')
 assert.equal(f.chooseLiner('mars','jupiter','auto'),true)
 const z=f.liners.pilot!.p.z,time=f.time
 f.paused=true;f.advance(.5)
 assert.equal(f.liners.pilot!.p.z,z);assert.equal(f.time,time)
 f.paused=false;finish(f)
 assert.equal(f.s.primary,'jupiter')
 assert.equal(f.liners.arrived,'jupiter')
})

test('a transit can turn back before clearing the exit and return to its source orbit',()=>{
 const f=new Flight('earth','enterprise')
 assert.equal(f.chooseLiner('earth','saturn','auto'),true)
 const pilot=f.liners.pilot!
 for(let i=0;i<500&&pilot.p.z>0;i++)f.advance(.05)
 assert.ok(pilot.p.z<0,'pilot has crossed the center plane')
 pilot.reverse()
 assert.equal(pilot.here,'saturn')
 assert.equal(pilot.crossed,false)
 finish(f)
 assert.equal(f.s.primary,'earth')
 assert.equal(f.liners.arrived,'earth')
})

test('linking before entry or beyond the far rim preserves inertial position, velocity and attitude',()=>{
 for(const at of [.09,.86]){
  const f=new Flight('earth','asterion')
  assert.ok(f.chooseLiner('earth','saturn','approach',at))
  assert.ok(f.guideLiner())
  f.advance(.25)
  const {s}=f,from=at<.5?'earth':'saturn'
  const p=s.p.clone(),u=s.u.clone(),q=s.q.clone(),fuel=s.prop,time=f.time
  assert.equal(s.primary,from)
  assert.ok(f.chooseLiner(from,'venus','link'))
  assert.equal(f.ap,false)
  assert.equal(f.liners.links[from],'venus')
  assert.equal(f.liners.pilot!.from,from)
  assert.equal(f.liners.pilot!.to,'venus')
  f.liners.pilot!.write(s,f.time)
  assert.ok(s.p.distanceTo(p)<1e-6&&s.u.distanceTo(u)<1e-6&&s.q.angleTo(q)<1e-6)
  assert.equal(s.prop,fuel)
  assert.equal(f.time,time)
  assert.ok(f.guideLiner())
  finish(f)
  assert.equal(f.s.primary,'venus')
 }
})

test('unpaired, self, malformed, and blocked route requests do not start a passage',()=>{
 const f=new Flight('earth','aurora')
 assert.equal(f.chooseLiner('earth','earth','approach'),false)
 assert.equal(f.chooseLiner('earth','pluto' as PortId,'approach'),false)
 assert.equal(f.chooseLiner('earth','saturn','unknown' as 'approach'),false)
 assert.equal(f.liners.pilot,undefined)
 f.s.onGround=true
 assert.equal(f.chooseLiner('earth','saturn','approach'),false)
 assert.equal(f.liners.pilot,undefined)
 assert.ok(!validLinks({...defaultPorts,earth:'earth'}))
 assert.ok(!validLinks({...defaultPorts,earth:'mars'}))
})

test('ordinary wall crossings fail the flight while an aperture crossing transports frames',()=>{
 assert.equal(linerSweep(v(6200,0,5000),v(6200,0,-5000),100),'wall')
 assert.equal(linerSweep(v(0,0,5000),v(0,0,-5000),100),'pass')
 const hit=new Flight('earth','aurora')
 assert.equal(hit.chooseLiner('earth','saturn','approach'),true)
 hit.releaseLiner()
 const frame=linerFrame('earth',hit.time),localStart=fromBore(frame,v(6200,0,100))
 hit.s.p.copy(localStart);hit.s.u.copy(v(0,0,-400).applyQuaternion(frame.q).add(frame.u));hit.s.primary='earth'
 hit.d=instruments(hit.s,hit.e)
 hit.paused=false;hit.advance(.5)
 assert.match(hit.s.destroyed,/Heighliner hull impact/)

 const pass=new Flight('earth','aurora')
 assert.equal(pass.chooseLiner('earth','saturn','approach'),true)
 pass.releaseLiner()
 const a=linerFrame('earth',pass.time),start=fromBore(a,v(0,0,100))
 pass.s.p.copy(start);pass.s.u.copy(v(0,0,-400).applyQuaternion(a.q).add(a.u));pass.s.primary='earth'
 pass.d=instruments(pass.s,pass.e)
 pass.paused=false;pass.advance(.5)
 assert.equal(pass.s.primary,'saturn')
 assert.equal(pass.liners.arrived,'saturn')
})

test('a free craft can board, reverse and rejoin from the space-facing end of a liner',()=>{
 const f=new Flight('earth','asterion'),frame=linerFrame('earth',0)
 assert.ok(f.chooseLiner('earth','saturn','approach'))
 f.releaseLiner()
 f.s.p.copy(fromBore(frame,v(140,72,-100)))
 f.s.u.copy(v(0,0,410).applyQuaternion(frame.q).add(frame.u))
 f.d=instruments(f.s,f.e)
 f.advance(.5)
 assert.equal(f.s.primary,'saturn')
 const exact=f.s.p.clone(),attitude=f.s.q.clone()
 assert.ok(toBore(linerFrame('saturn',f.time),exact).z<0)
 assert.ok(f.guideLiner())
 assert.ok(f.liners.pilot!.negative)
 assert.ok(f.s.p.distanceTo(exact)<1e-6)
 assert.ok(f.s.q.angleTo(attitude)<1e-6)
 f.advance(.1)
 const again=f.s.p.clone()
 assert.ok(f.reverseLiner())
 f.holdLiner()
 assert.ok(f.s.p.distanceTo(again)<1e-6)
 f.releaseLiner()
 assert.ok(f.guideLiner())
 finish(f)
 assert.equal(f.s.primary,'earth')
 near(toBore(linerFrame('earth',f.time),f.s.p).z,-22000)
 assert.ok(f.guideLiner())
 finish(f)
 assert.equal(f.s.primary,'saturn')
 near(toBore(linerFrame('saturn',f.time),f.s.p).z,-22000)
})

test('checkpoints retain valid route links, accept old snapshots, and reject malformed links',()=>{
 const f=new Flight('earth','aurora')
 f.liners.links=pair(pair({...defaultPorts},'earth','mars'),'venus','saturn')
 const checkpoint=reviewCheckpoint({state:f.snapshot()})
 assert.ok(checkpoint)
 assert.deepEqual(checkpoint.state.linerLinks,f.liners.links)
 const restored=new Flight()
 assert.equal(restored.resumeSnapshot(checkpoint.state),true)
 assert.deepEqual(restored.liners.links,f.liners.links)

 const old={...f.snapshot()} as any
 delete old.linerLinks
 const oldPreview=reviewCheckpoint({state:old})
 assert.ok(oldPreview,'older snapshots without links remain readable')
 assert.deepEqual(oldPreview.state.linerLinks,defaultPorts)
 const raw=writeFlightFile({state:f.snapshot()})
 assert.deepEqual(readFlightFile(raw)?.state.linerLinks,f.liners.links)
 for(const links of [null,{}, {...defaultPorts,earth:'mars'}, {...defaultPorts,earth:'earth'}]){
  const bad={...f.snapshot(),linerLinks:links} as any
  assert.equal(reviewCheckpoint({state:bad}),undefined)
  assert.equal(new Flight().resumeSnapshot(bad),false)
 }
})

test('all 56 directed Solar transits trim to local circular speed and keep both clocks',()=>{
 for(const from of solarPorts)for(const to of solarPorts){
  if(from===to)continue
  const f=new Flight(from,'asterion')
  const propellant=f.s.prop,time=f.time,shipTime=f.shipTime
  f.s.ablation=.19
  assert.ok(f.chooseLiner(from,to,'auto'))
  let distance=Infinity,changes=0
  for(let i=0;i<120&&f.liners.pilot;i++){
   const pilot=f.liners.pilot
   const here=pilot.here
   assert.ok(pilot.p.z<=distance)
   distance=pilot.p.z
   f.advance(.25)
   changes+=Number(here!==pilot.here)
  }
  assert.equal(changes,1)
  assert.equal(f.s.primary,to)
  assert.equal(f.liners.pilot,undefined)
  assert.equal(f.liners.arrived,to)
  // Use the simulator's oblateness corrections, including Jupiter's
  // higher harmonics, just as a newly inserted parking orbit does.
  near(f.s.u.length(),circular(f.d.b,f.s.p.length()))
  near(f.s.p.clone().normalize().dot(f.s.u),0)
  assert.equal(f.s.prop,propellant)
  assert.equal(f.s.ablation,.19)
  assert.ok(f.time-time>=23&&f.time-time<=25)
  near(f.shipTime-shipTime,f.time-time,.0001)
  assert.ok(f.guideLiner())
  finish(f,700)
  assert.equal(f.s.primary,from)
  assert.equal(f.s.destroyed,'')
 }
})

test('a free craft reaching the plane exactly transfers once when moving past it',()=>{
 for(const direction of [1,-1]){
  const center=v(),a=v(0,0,-direction*300),b=v(0,0,direction*300)
  assert.equal(linerSweep(a,center,32),'clear')
  assert.equal(linerSweep(center,center,32),'clear')
  assert.equal(linerSweep(center,b,32),'pass')
 }
})

test('guidance can reverse or be released inside the passage without relinking it',()=>{
 const f=new Flight('earth','aurora')
 assert.ok(f.chooseLiner('earth','saturn','auto'))
 while(f.liners.pilot!.p.z>4500)f.advance(.25)
 f.holdLiner()
 const pos=f.s.p.clone(),q=f.s.q.clone(),fuel=f.s.prop
 assert.ok(f.liners.pilot!.speed===0)
 assert.equal(f.inLiner,true)
 assert.equal(f.canDeployLander,false)
 assert.equal(f.chooseLiner('earth','mars','link'),false)
 assert.equal(f.liners.links.earth,'saturn')
 assert.ok(f.reverseLiner())
 assert.equal(f.liners.pilot!.to,'earth')
 assert.equal(f.s.p.distanceTo(pos),0)
 assert.ok(f.s.q.angleTo(q)<1e-6)
 f.releaseLiner()
 assert.equal(f.liners.pilot,undefined)
 assert.equal(f.chooseLiner('earth','mars','approach'),false)
 assert.ok(f.guideLiner())
 finish(f)
 assert.equal(f.s.primary,'saturn')
 assert.equal(f.s.prop,fuel)
})
