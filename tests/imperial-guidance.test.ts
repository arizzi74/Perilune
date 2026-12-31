import test from 'node:test'
import assert from 'node:assert/strict'
import {Flight} from '../src/sim/flight'
import {B} from '../src/sim/world'
import {duneVehicles} from '../src/sim/vehicles'
import {imperialIds,imperialOrbits,isImperial} from '../src/imperium/orbits'
import {lightEpoch} from '../src/imperium/sun'
import {districts} from '../src/imperium/districts'
import {localPoint,stagePort,capturePort,siteFrame,leavePort} from '../src/imperium/approach'
import {instruments} from '../src/sim/telemetry'
import {readFlightFile,writeFlightFile} from '../src/expedition/flight-file'
import {hullDrag} from '../src/sim/imperial-hulls'
import {Q,v} from '../src/sim/math'
import {ImperiumSite} from '../src/view/imperium'
import {worldOf} from '../src/imperium/orbits'
import {localPilot} from '../src/ui/local-pilot'
import {plan} from '../src/ai/planner.mjs'

test('Nested satellite orbits retain the moon as primary on an unpowered coast',()=>{
 const moons=imperialIds.filter(id=>isImperial(imperialOrbits[id].center))
 assert.ok(moons.length>=7)
 for(const id of moons){
  const f=new Flight(id,'ornithopter')
  for(let i=0;i<5;i++){f.setRate(100);f.advance(.5)}
  assert.equal(f.s.primary,id)
  assert.ok(f.d.alt>70000&&f.d.alt>f.d.b.atmos,id)
  assert.equal(f.s.impulse,0)
 }
})

test('Surface motion is continuous across the chart boundary with rotating atmosphere and tilted axes',()=>{
 for(const id of ['arrakis','ix','ven','arvon'] as const){
  const f=new Flight()
  stagePort(f,id,'lighter','dawn','palace')
  const p=f.port!
  p.p.add(v(-27,83,104));p.u.set(29,-17,-38)
  p.write(f.s,f.e);f.d=instruments(f.s,f.e)
  const {s}=f,pos=s.p.clone(),speed=s.u.clone()
  leavePort(f)
  assert.ok(capturePort(f,id))
  assert.ok(s.p.distanceTo(pos)<1e-6&&s.u.distanceTo(speed)<1e-8)
  assert.equal(f.port!.district,p.district)
  assert.ok(f.port!.u.distanceTo(p.u)<1e-7)
  assert.ok(f.port!.auto)
 }
})

test('Powered arrival from a Heighliner coasts, captures the port, lands and can launch without re-staging',()=>{
 for(const [id,vehicle] of [['arrakis','ornithopter'],['ven','lighter'],['ix','ixian'],['arvon','ixian'],['grandhain','ornithopter']] as const){
  const f=new Flight('earth',vehicle)
  f.chooseLiner('earth',id,'auto')
  for(let k=0;k<76&&f.liners.pilot;k++)f.advance(.5)
  assert.equal(f.s.primary,id)
  const ship=f.s,count=f.startCount,t0=f.time,initial=ship.prop
  f.arrakisSite='palace'
  f.navigate('land',id)
  assert.ok(f.guidance?.arrival)
  let coast=false,fix=false
  for(let k=0;k<1400&&f.ap;k++){
   const prev=f.port
   f.advance(.233)
   if(f.guidance?.arrival?.status.startsWith('Coasting'))coast=true
   if(f.port&&!prev){
    fix=true
    const point=localPoint(ship.p,siteFrame(f.e,id),B[id].r)
    assert.ok(point.distanceTo(f.port.p)<.00001)
    assert.ok(Math.abs(f.port.p.z-4640)<124)
    assert.ok(f.port.auto&&f.d.rel.length()<55&&f.s.gear>.999)
   }
  }
  assert.ok(coast&&fix&&f.port?.landed&&ship.onGround,id+' '+f.events[0]?.text)
  if(id==='arrakis')assert.equal(f.port.district.id,'palace')
  assert.equal(ship.destroyed,'')
  assert.ok(f.time>t0+100&&ship.prop<initial&&ship.peakHeat<22e4)
  const landed=ship.prop
  f.navigate('launch',id)
  for(let k=0;k<4200&&f.ap;k++)f.advance(.31)
  assert.equal(ship,f.s)
  assert.equal(f.startCount,count)
  assert.ok(f.d.speed>f.d.ve*.999&&Math.abs(f.d.vr)<.49&&!ship.onGround&&!f.ap,id+' '+f.events[0]?.text)
  assert.ok(ship.prop>0&&ship.prop<landed)
 }
})

test('Each ship can fly across the basin, stop at all three pads and reload its parked position',()=>{
 const sites=districts.map(d=>new ImperiumSite(worldOf('arrakis'),v(.55,.41,-.73),d.id))
 try{
  for(const site of sites)for(let z=0;z<1690;z+=50){
   for(let x=-201;x<=201;x+=18)assert.equal(site.heightAt(x,z),-Infinity)
  }
  const height=(x:number,z:number)=>Math.max(...sites.map(s=>s.heightAt(x-s.offset,z)))
  for(const vehicle of duneVehicles){
   const f=new Flight()
   stagePort(f,'arrakis',vehicle)
   const p=f.port!,s=f.s
   p.heightAt=height
   p.guide()
   for(const district of [...districts,districts[0]]){
    if(district!==p.district){
     const x=p.p.clone()
     assert.ok(p.transfer(district.id))
     assert.ok(p.p.equals(x))
     f.arrakisSite=district.id
    }
    const prop=s.prop,position=s.p.clone()
    let last=s.p.clone()
    for(let i=0;!p.landed&&i<360;i++){
     f.advance(.32)
     assert.ok(last.distanceTo(s.p)<275)
     last=s.p.clone()
    }
    assert.ok(p.landed&&p.range<1&&p.touchdown<1.6,vehicle+' at '+p.site+' '+p.p.toArray())
    assert.ok(Math.abs(p.p.x-district.x)<1)
    assert.ok(s.prop<prop&&s.p.distanceTo(position)>900)
    assert.ok(Math.abs(f.d.height)<.001)
    const saved=readFlightFile(writeFlightFile({state:f.snapshot()}))
    assert.ok(saved,vehicle+' failed to re-open at '+p.site)
    assert.equal(readFlightFile(writeFlightFile({state:{...f.snapshot(),arrakisSite:'invalid' as never}})),undefined)
    const resumed=new Flight()
    assert.ok(resumed.resumeSnapshot(saved.state))
    assert.ok(resumed.port?.landed&&resumed.port.district===district)
    assert.ok(resumed.s.p.distanceTo(f.s.p)<.0001)
    assert.equal(resumed.s.prop,s.prop)
   }
  }
 }finally{for(const site of sites)site.dispose()}
})

test('Atmospheric resistance follows the projected hull and never adds air-relative energy',()=>{
 for(const id of duneVehicles){
  const q=new Q(),nose=v(0,0,-103),belly=v(0,-103,0)
  const a=hullDrag(id,q,nose,1,300,18000),b=hullDrag(id,q,belly,1,300,18000)
  assert.ok(a.dot(nose)<0&&b.dot(belly)<0&&b.length()>a.length())
  assert.equal(hullDrag(id,q,nose,0,0,1000).length(),0)
 }
})

test('Sun presets move the meridian and regional orders agree in the local and backend interpreters',async t=>{
 t.mock.method(globalThis,'fetch',()=>{throw Error('Network calls are disabled')})
 for(const id of ['arrakis','caladan','ix','krelln','salusa','giedi'] as const){
  for(const key of ['night','high','sunset','dawn'] as const){
   const f=new Flight()
   f.e.at(lightEpoch(id,key))
   const sun=f.e.sunDir(id).dot(f.e.axes(id).x)
   assert.ok(key==='night'?sun<-.45:key==='high'?sun>.88:sun>0&&sun<.2,id+' '+key+' '+sun)
  }
 }
 const state={primary:'arrakis',target:'arrakis',phase:'Touchdown'} as const
 for(const district of districts){
  const order='Fly to '+district.label
  const local=localPilot(order,state)
  assert.equal(local.mode,district.id)
  assert.deepEqual(await plan(order,state),local)
 }
})
