import test from 'node:test'
import assert from 'node:assert/strict'
import {Flight} from '../src/sim/flight'
import {imperialIds,imperialOrbits,worldOf,imperialSystems,imperialRegion} from '../src/imperium/orbits'
import {findWorlds} from '../src/imperium/search'
import {stagePort,leavePort,localPoint} from '../src/imperium/approach'
import {B,availableDestination,regionOf,canLand,parentOf} from '../src/sim/world'
import {isPort,validLinks} from '../src/sim/heighliner'
import {duneVehicles} from '../src/sim/vehicles'
import {writeFlightFile,readFlightFile} from '../src/expedition/flight-file'
import {hullAttitude} from '../src/sim/ship'
import {up,forward} from '../src/sim/math'
import {instruments} from '../src/sim/telemetry'

const close=(a:number,b:number,tol:number)=>assert.ok(Math.abs(a-b)<tol,a+' vs '+b)
test('Every world and moon is a navigable Heighliner destination with a real parent orbit',()=>{
 const f=new Flight('earth','ornithopter')
 assert.ok(imperialIds.length>=240)
 assert.equal(new Set(imperialIds).size,imperialIds.length)
 for(const id of imperialIds){
  const sys=imperialSystems[imperialRegion[id]]
  assert.ok(isPort(id)&&availableDestination(id)&&canLand(id),id)
  assert.ok(availableDestination(sys.focus)&&sys.members.includes(id),id)
  assert.equal(parentOf(id),imperialOrbits[id].center,id)
  assert.ok(f.chooseLiner('earth',id,'auto'),id)
  for(let n=0;n<53&&f.liners.pilot;n++)f.advance(.5)
  assert.equal(f.s.primary,id)
  assert.equal(f.liners.arrived,id)
  assert.equal(f.liners.links[id],'earth')
  assert.equal(f.liners.pilot,undefined)
  assert.ok(validLinks(f.liners.links))
  assert.equal(regionOf(id),imperialRegion[id])
  assert.ok(f.d.height>B[id].atmos&&f.d.height>0,id)
  close(f.d.vr,0,1e-5)
  close(f.d.speed,f.d.ve,.002)
 }
})
test('Approach hover, approach acceleration, flare and touchdown work on every world',()=>{
 const f=new Flight()
 let i=0
 for(const id of imperialIds){
  const vehicle=duneVehicles[i++%3]
  assert.ok(stagePort(f,id,vehicle))
  const p=f.port!
  assert.equal(f.s.vehicle,vehicle)
  assert.equal(f.s.primary,id)
  assert.equal(p.auto,false)
  assert.equal(f.s.burn,0)
  assert.ok(Number.isFinite(f.d.air.pressure+f.d.speed+f.d.height)&&f.d.height>0,id)
  const prop=f.s.prop
  f.advance(.22)
  assert.ok(f.d.horizontal<.003,id)
  close(p.range,4640,.001)
  p.guide()
  for(let n=0;n<110&&!p.landed;n++)f.advance(.5)
  assert.ok(p.landed&&f.s.onGround&&f.s.gearDown,id+' '+p.p.toArray())
  assert.ok(f.s.prop>0&&f.s.prop<prop,id)
  assert.ok(p.touchdown<1.1&&p.touchdown>=0,id+' '+p.touchdown)
  close(f.d.height,0,.002)
  assert.ok(f.d.rel.length()<.001)
  assert.ok(up(hullAttitude(f.s)).dot(f.d.n)>.99999)
  assert.ok(Math.abs(forward(hullAttitude(f.s)).dot(f.d.n))<.0001)
  assert.ok(p.range<1)
  assert.equal(f.s.destroyed,'')
  assert.equal(f.s.burn,0)
  assert.equal(f.s.throttle,0)
  assert.equal(f.ap,false)
 }
})
test('A crosswind correction, braking, lift and inertial release do not teleport the ship',()=>{
 const f=new Flight()
 for(const vehicle of duneVehicles){
  stagePort(f,'ix',vehicle)
  const p=f.port!
  const initial=p.p.clone()
  p.guide();f.advance(.4);f.axes.y=.7;f.advance(.4)
  assert.ok(!f.ap&&!f.s.onGround)
  f.setThrottle(.4);f.axes.set(0,0,0)
  for(let n=0;n<9;n++)f.advance(.4)
  assert.ok(p.p.x<0&&p.p.distanceTo(initial)>45)
  f.setThrottle(0)
  for(let n=0;n<18;n++)f.advance(.5)
  assert.ok(p.u.length()<.3)
  p.guide()
  for(let n=0;n<130&&!f.s.onGround;n++)f.advance(.5)
  assert.ok(f.s.onGround&&p.range<1,vehicle+' at '+p.range)
  assert.ok(p.touchdown<1)
  p.liftoff()
  for(let n=0;n<20;n++)f.advance(.5)
  assert.ok(!f.s.onGround&&f.d.height>87,vehicle)
  const a=f.s.p.clone(),b=f.s.u.clone()
  leavePort(f)
  assert.ok(!f.port&&!f.ap&&f.s.p.equals(a)&&f.s.u.equals(b))
  f.advance(.03)
  assert.ok(!f.s.destroyed)
 }
})
test('Local chart is reversible under planet rotation and maintains inertial velocity',()=>{
 for(const id of ['arrakis','ix','arvon','ven','giedi','salusa'] as const){
  const f=new Flight()
  stagePort(f,id)
  const p=f.port!
  p.p.set(-1143,1995,8300);p.u.set(85.3,-12.9,-204)
  f.e.at(41232)
  p.write(f.s,f.e)
  assert.ok(localPoint(f.s.p,p.frame,p.r).distanceTo(p.p)<.000001)
  const d=instruments(f.s,f.e),before=f.s.p.clone(),vel=f.s.u.clone()
  close(d.vr,p.u.y,.001)
  const dt=.003
  p.p.addScaledVector(p.u,dt)
  f.e.at(f.time+dt);p.write(f.s,f.e)
  assert.ok(f.s.p.clone().sub(before).divideScalar(dt).distanceTo(vel)<.03,id)
 }
})
test('A Dune checkpoint retains the paired lanes, craft, reserved mass and parked position',()=>{
 const f=new Flight()
 f.liners.connect('arrakis','caladan')
 stagePort(f,'caladan','lighter')
 f.port!.guide()
 for(let n=0;n<105;n++)f.advance(.5)
 const record=readFlightFile(writeFlightFile({state:f.snapshot()}))
 assert.ok(record)
 const g=new Flight()
 assert.ok(g.resumeSnapshot(record.state))
 assert.equal(g.liners.links.arrakis,'caladan')
 assert.equal(g.s.primary,'caladan')
 assert.equal(g.s.vehicle,'lighter')
 close(g.d.height,0,.002)
 assert.ok(g.s.onGround&&g.port?.landed&&g.s.p.distanceTo(f.s.p)<1e-6)
 assert.equal(g.s.prop,f.s.prop)
})
test('The flight directory searches by names, aliases, sites and finds',()=>{
 assert.equal(findWorlds('Ix')[0].name,'Ix')
 assert.equal(findWorlds('vernii')[0].id,'ix')
 assert.equal(findWorlds('Rakis')[0].id,'arrakis')
 assert.equal(findWorlds('Fremen thumper')[0].id,'arrakis')
 assert.equal(findWorlds('arvon').find(w=>w.id==='arvon')?.parent,'arrakis')
 assert.ok(findWorlds('','reference').every(w=>w.source==='reference'))
 assert.deepEqual(findWorlds('','found',w=>w.id==='ix'),[worldOf('ix')])
 assert.equal(findWorlds('','unseen',w=>w.id==='ix').length,imperialIds.length-1)
})
