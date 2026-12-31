import assert from 'node:assert/strict'
import test from 'node:test'
import {LogRadius} from '../src/sim/chart-scale'
import {Flight} from '../src/sim/flight'
import {MapJump,minimumRadius,spaceJump,validMapJump} from '../src/sim/map-jump'
import {JUNCTION,slot} from '../src/sim/warp'
import {AU,B,LIGHT_YEAR,Ephemeris,systems,destinations,limits,circular,regionOf} from '../src/sim/world'
import {v,cross} from '../src/sim/math'

test('Log charts invert radii from local orbits to points beyond the last system',()=>{
 for(const chart of [new LogRadius(.12*AU,120*AU),new LogRadius(.007*LIGHT_YEAR,1e10*LIGHT_YEAR,1e4*LIGHT_YEAR)]){
  assert.equal(chart.unproject(0),0)
  assert.equal(chart.position(v(0,LIGHT_YEAR),true).x,chart.project(LIGHT_YEAR))
  for(const d of [1,AU,100*AU,.04*LIGHT_YEAR,2e5*LIGHT_YEAR,1e10*LIGHT_YEAR,1e12*LIGHT_YEAR]){
   const p=v(.6,0,-.8).multiplyScalar(d)
   const q=chart.position(p,true)
   assert.ok(p.distanceTo(chart.offset(q))<d*2e-14)
  }
  for(const system of Object.values(systems)){
   const p=chart.position(system.offset,true)
   assert.equal(p.y,0)
   assert.ok(Math.abs(chart.unproject(p.length())-system.offset.length())<=system.offset.length()*1e-13)
  }
 }
})

test('All catalog orbit previews are valid jump endpoints',()=>{
 const e=new Ephemeris()
 for(const target of destinations){
  const {p,u}=slot(target,B[target].orbit,e,JUNCTION)
  assert.ok(validMapJump({target,p,u},e,JUNCTION),target)
 }
})

test('Open space preserves the selected point beyond the orbit menu and across reference frames',()=>{
 const e=new Ephemeris(),normal=v(0,1)
 const p=v(B.earth.r+limits('earth').max*1200)
 const near=spaceJump('earth',p,normal,e,JUNCTION)
 assert.equal(near.frame,'earth')
 assert.ok(near.p.equals(p))
 assert.ok(validMapJump(near,e,JUNCTION))
 const solar=spaceJump('earth',v(3e9),normal,e,JUNCTION)
 assert.equal(solar.frame,'sun')
 assert.ok(validMapJump(solar,e,JUNCTION))
 assert.ok(solar.p.distanceTo(e.relative('earth','sun',JUNCTION).p.add(v(3e9)))<1e-4)
 // A point close to Io on the Jupiter chart is relative to the moving moon.
 const io=e.relative('io','jupiter',JUNCTION).p.add(v(B.io.r+300000))
 const moon=spaceJump('jupiter',io,normal,e,JUNCTION)
 assert.equal(moon.target,'io')
 assert.ok(validMapJump(moon,e,JUNCTION))
 assert.ok(moon.p.distanceTo(v(B.io.r+300000))<.001)
 // Kepler-16 is charted around the barycentre, not star A.
 const q=v(.35*AU,0,.24*AU)
 const binary=spaceJump('k16a',q,normal,e,JUNCTION,true)
 assert.ok(validMapJump(binary,e,JUNCTION))
 assert.ok(binary.p.clone().add(e.predict(binary.frame??binary.target,JUNCTION).p).distanceTo(q)<.001)
})

test('Open space still excludes unsafe arrivals and forged frame or velocity changes',()=>{
 const e=new Ephemeris(),n=v(0,1)
 const make=(r:number)=>spaceJump('sun',v(r),n,e,JUNCTION)
 assert.ok(!validMapJump(make(minimumRadius('sun')-1),e,JUNCTION))
 assert.ok(!validMapJump(make(Infinity),e,JUNCTION))
 const j=make(5*LIGHT_YEAR)
 assert.ok(validMapJump(j,e,JUNCTION))
 for(const bad of [{...j,target:'moon'},{...j,frame:'jupiter'},{...j,u:v()},{...j,u:j.u.clone().negate().multiplyScalar(5)},{...j,p:v(NaN)}] as MapJump[]){
  assert.ok(!validMapJump(bad,e,JUNCTION))
 }
})

test('Interstellar coordinates cannot bypass the clearance of a distant star or planet',()=>{
 const e=new Ephemeris(),normal=v(0,1)
 for(const id of destinations){
  const region=regionOf(id)
  if(region==='sol')continue
  const center=systems[region].offset.clone().add(e.relative(id,'sun',JUNCTION).p)
  const j=spaceJump('sun',center,normal,e,JUNCTION)
  assert.equal(regionOf(j.target),region,id)
  // At Gargantua the resolution of an absolute coordinate is coarser
  // than the diameter of its planets. Even those centers must be unsafe.
  assert.ok(!validMapJump(j,e,JUNCTION),id)
 }
 const p=systems.nucleus.offset.clone()
 const u=cross(normal,p).setLength(circular(B.sun,p.length()))
 assert.ok(!validMapJump({target:'earth',frame:'sun',p,u},e,JUNCTION))
})

test('Stellar coordinates retain position and local velocity through the crossing and return',()=>{
 const normal=v(0,1)
 for(const id of ['proxima','proximab','k16dwarf','kepler16b','quasar','gargantua'] as const){
  const f=new Flight('earth'),anchor=systems[regionOf(id)].offset
  const p=v(.6,0,-.8).setLength(id==='proxima'?.5*AU:B[id].r+B[id].orbit)
  const sky=anchor.clone().add(f.e.relative(id,'sun',JUNCTION).p).add(p)
  const j=spaceJump('sun',sky,normal,f.e,JUNCTION)
  assert.equal(j.target,id)
  assert.equal(j.frame,id==='proxima'?id:undefined)
  assert.ok(validMapJump(j,f.e,JUNCTION),id)
  const tolerance=2*Number.EPSILON*sky.length()
  assert.ok(j.p.distanceTo(p)<=tolerance,id)
  const host=f.e.predict(id,JUNCTION)
  const velocity=cross(normal,j.p).setLength(circular(B[id],j.p.length())).add(host.v)
  f.navigate('warp',id,undefined,undefined,j)
  assert.ok(f.jump,id)
  for(let i=0;i<3;i++)f.advance(.5)
  f.advance(JUNCTION-1.5)
  assert.equal(f.s.primary,id)
  assert.ok(f.s.relative(f.e,'sun').negate().distanceTo(sky)<=tolerance,id)
  assert.ok(f.s.u.clone().add(f.e.get(id).v).distanceTo(velocity)<1e-6,id)
  for(let i=0;i<25;i++)f.advance(.1)
  assert.equal(f.s.primary,id)
  assert.ok(!f.jump&&!f.s.destroyed,id)
  f.navigate('warp','earth')
  assert.ok(f.jump,id)
  for(let i=0;i<40;i++)f.advance(.1)
  assert.equal(f.s.primary,'earth')
  assert.ok(!f.jump&&!f.s.destroyed,id)
 }
})

test('Drive reaches and leaves selected open coordinates from local and remote systems',()=>{
 for(const [from,d] of [['earth',.7*AU],['kepler16b',85*LIGHT_YEAR],['earth',1.8e10*LIGHT_YEAR]] as const){
  const f=new Flight(from),fuel=f.s.prop
  const p=v(.8*d,0,.6*d)
  const j=spaceJump('sun',p,v(0,1),f.e,JUNCTION)
  f.navigate('warp',j.target,undefined,undefined,j)
  assert.ok(f.jump)
  for(let i=0;i<3;i++)f.advance(.5)
  f.advance(JUNCTION-1.5)
  assert.equal(f.s.primary,'sun')
  assert.ok(f.s.p.equals(p))
  for(let i=0;i<60;i++)f.advance(.1)
  assert.ok(!f.jump&&!f.s.destroyed&&!f.ap)
  assert.ok(Number.isFinite(f.d.r+f.d.speed+f.distance))
  assert.equal(f.s.prop,fuel)
  f.navigate('warp','earth')
  assert.ok(f.jump)
  for(let i=0;i<45;i++)f.advance(.1)
  assert.equal(f.s.primary,'earth')
  assert.ok(!f.jump&&!f.s.destroyed)
 }
})
