import {test} from 'node:test'
import assert from 'node:assert/strict'
import {v} from '../src/sim/math'
import {Flight} from '../src/sim/flight'
import {galaxies,deepPreset,deepFromQuery,validDeep,arrivalRadius} from '../src/expedition/deep/model'
import {orbitView,arrivalSide,bookmark} from '../src/expedition/deep/plot'
import {startDeep,flyDeep} from '../src/expedition/deep/flight'

test('Free orbit moves the observer around all nine galaxies and restores the exact arrival link',()=>{
 for(const g of galaxies){
  for(const name of ['portrait','edge','pole']){
   const state=deepPreset(g.id,name)!
   assert.equal(arrivalSide(state),name)
   for(const [x,y,roll] of [[52,-22,0],[90,999,.19],[-420,-191,.75],[11,7,-.18]]){
    const spun=orbitView(state,x,y,roll)!
    assert.equal(arrivalSide(spun),'custom')
    const ray=g.center.clone().sub(v(...spun.eye))
    assert.ok(Math.abs(ray.length()-arrivalRadius(g))<1e-6)
    assert.ok(ray.normalize().dot(v(...spun.focus))>1-1e-12)
    assert.ok(validDeep(spun,true))
    const link=bookmark(spun,'aurora',arrivalSide(spun))
    assert.deepEqual(deepFromQuery(link),spun)
    link.set('ly',spun.eye.map(x=>x+100).join(','))
    assert.equal(deepFromQuery(link),undefined)
   }
  }
 }
})
test('Dragging a preview cannot move the player and a warp uses its final coordinates',()=>{
 const f=new Flight('earth','aurora')
 const home=f.s.p.clone(),original=deepPreset('andromeda')!,link=bookmark(original,'aurora','portrait')
 const selected=orbitView(original,23,-12,.74)!
 assert.deepEqual(f.s.p,home)
 assert.deepEqual(original,deepFromQuery(link))
 flyDeep(f,selected,9.9)
 assert.ok(f.jump)
 for(let i=0;i<30;i++)f.advance(.1)
 assert.equal(f.s.deep?.id,'andromeda')
 assert.deepEqual(f.s.deep?.eye,selected.eye)
 const loaded=new Flight('earth','lyra')
 assert.ok(startDeep(loaded,selected))
 assert.deepEqual(loaded.s.deep?.eye,f.s.deep?.eye)
})
test('Shell validation rejects malformed custom bookmarks, invalid gaze, and attempts to move the Choir',()=>{
 for(const query of ['deep=choir&side=custom&ly=50000,5000,44','deep=andromeda&side=custom','deep=andromeda&side=custom&ly=4,5,6','deep=m87&side=custom&ly=x,0,1e6']){
  assert.equal(deepFromQuery(new URLSearchParams(query)),undefined)
 }
 assert.equal(orbitView(deepPreset('choir')!,1,0),undefined)
 const state=deepPreset('m87')!
 state.focus=[0,0,-1]
 assert.equal(validDeep(state,true),false)
})

test('Atlas globe views keep all 32 planets in daylight at their selected epoch and apart from the pilot',async()=>{
 const {externalSystem}=await import('../src/expedition/deep/systems')
 const {installGalaxy}=await import('../src/expedition/galaxy/install')
 const {Globe}=await import('../src/expedition/deep/globe')
 const pilot=new Flight('earth','aurora'),preview=new Flight('earth','aurora')
 pilot.e.at(12456)
 const before=pilot.snapshot()
 let n=0
 for(const g of galaxies){
  const sys=externalSystem(g.id)
  if(!sys)continue
  installGalaxy(sys)
  for(const world of sys.planets){
   const globe=new Globe(world,preview,before.ephemeris)
   assert.equal(preview.d.id,world.id)
   assert.equal(preview.time,12456)
   const pos=preview.s.p.clone()
   assert.ok(pos.clone().normalize().dot(preview.e.sunDir(world.id))>.1,world.name)
   assert.equal(preview.target,world.id)
   assert.ok(Math.abs(pos.length()/world.radius-globe.distance)<1e-10)
   assert.ok(Math.abs(preview.s.u.dot(pos))/(pos.length()*preview.s.u.length())<1e-8)
   globe.orbit(148,68)
   assert.ok(preview.s.p.distanceTo(pos)>1000)
   assert.ok(Number.isFinite(preview.d.speed)&&preview.d.speed>0)
   n++
  }
 }
 assert.equal(n,32)
 assert.deepEqual(pilot.snapshot(),before)
})
