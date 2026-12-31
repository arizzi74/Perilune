import test from 'node:test'
import assert from 'node:assert/strict'
import {Flight} from '../src/sim/flight'
import {B} from '../src/sim/world'
import {v} from '../src/sim/math'
import {duneVehicles} from '../src/sim/vehicles'
import {groundHeight} from '../src/imperium/terrain'
import {siteEye,stagePort} from '../src/imperium/approach'
import {imperialCamera} from '../src/imperium/camera'
import {Rig} from '../src/view/rig'
import {climateFor} from '../src/view/imperial-light'
import {worldOf} from '../src/imperium/orbits'

test('Surface and orbital shaders distinguish rock, magma, foundries and storms',()=>{
 for(const [world,climate] of [['arvon',1],['krelln',1],['wallach',1],['tupile',6],['giedi',7],['ven',8]] as const){
  const light=climateFor(worldOf(world))
  assert.equal(light.climate,climate)
  assert.equal(light.orbital.planetInfo.value.x,climate)
 }
})

test('Flyby keeps the craft in frame through a real descent in portrait and landscape',()=>{
 for(const id of duneVehicles){
  const f=new Flight('earth',id)
  stagePort(f,'arrakis',id)
  const p=f.port!
  const lenses=[320/660,16/9,1,2.1].map(aspect=>{
   const rig=new Rig()
   rig.camera.aspect=aspect
   rig.change('orbit')
   rig.trackingApproach=true
   return rig
  })
  p.guide()
  for(let i=0;i<200;i++){
   const here=p.p.clone(),velocity=p.u.clone(),fuel=f.s.prop,time=f.time
   for(const rig of lenses){
    const c=rig.camera
    assert.ok(imperialCamera(rig,f,.25))
    const centre=v().project(c)
    assert.ok(Math.abs(centre.x)<.54&&Math.abs(centre.y)<.64&&centre.z>0&&centre.z<1,
     id+' '+c.aspect+' '+centre.toArray())
    const eye=siteEye(f.s,c.position,p.frame,p.r)
    assert.ok(eye.y>groundHeight(eye.x,eye.z,p.world))
    assert.ok(c.position.length()>c.near+9)
   }
   assert.deepEqual(p.p,here)
   assert.deepEqual(p.u,velocity)
   assert.equal(f.time,time)
   assert.equal(f.s.prop,fuel)
   if(p.landed)break
   f.advance(.25)
  }
  assert.ok(p.landed)
  const r=lenses[0]
  r.change('cockpit')
  assert.ok(!r.trackingApproach&&r.first)
 }
})
test('The opening flyby shows the landing site across all screen shapes and hull sizes',()=>{
 for(const id of duneVehicles)for(const district of ['shield','ruins','palace'] as const){
  const f=new Flight('earth',id)
  stagePort(f,'arrakis',id,'day',district)
  const p=f.port!
  const rig=new Rig()
  rig.change('orbit')
  rig.trackingApproach=true
  for(const aspect of [320/760,390/844,9/16,3/4,1,1.3,1.6,16/9,2.1]){
   const c=rig.camera
   c.aspect=aspect
   assert.ok(imperialCamera(rig,f,0))
   const project=(x:number,y:number,z:number)=>v(p.district.x+x,y,z).sub(p.p).applyQuaternion(p.frame).project(c)
   const pad=project(0,0,0)
   assert.ok(Math.abs(pad.x)<.61&&Math.abs(pad.y)<.64&&pad.z>0&&pad.z<1,
    id+' '+district+' '+aspect+' '+pad.toArray())
   // The central 1.2 km of the skyline should fit even at phone width.
   for(const side of [-600,600]){
    const roof=project(side,370,-700)
    assert.ok(Math.abs(roof.x)<.98&&Math.abs(roof.y)<.70,id+' '+district+' '+aspect+' '+roof.toArray())
   }
  }
 }
})
test('Both moon approaches see the actual Arrakis disc clear of the local horizon',()=>{
 for(const id of ['arvon','krelln'] as const){
  const f=new Flight()
  stagePort(f,id)
  const p=f.port!,e=f.e
  const toWorld=e.get('arrakis').p.clone().sub(e.get(id).p).sub(f.s.p)
  const size=B.arrakis.r/toWorld.length()
  const direction=toWorld.normalize().applyQuaternion(p.frame.clone().invert())
  assert.ok(direction.y>size+.06&&direction.y<.34)
  assert.ok(Math.abs(direction.x)<.3&&direction.z<-.9)
  assert.ok(e.sunDir(id).dot(e.axes(id).x)>.12)
  assert.equal(e.time,0)
 }
})
test('The crater floor, fissures and Ven cloud deck register at the intended altitudes',()=>{
 const f=new Flight()
 stagePort(f,'arvon')
 let w=f.port!.world
 assert.ok(groundHeight(-78,-930,w)<-69)
 assert.ok(groundHeight(-548,-930,w)>72)
 stagePort(f,'krelln')
 w=f.port!.world
 const scores=Array.from({length:300},(_,i)=>groundHeight((i-150)*15,-1700,w))
 assert.ok(Math.max(...scores)-Math.min(...scores)>160)
 stagePort(f,'ven')
 assert.ok(groundHeight(0,0,f.port!.world)<-95)
 f.port!.guide()
 for(let i=0;i<350&&!f.port!.landed;i++)f.advance(.25)
 assert.ok(f.port!.landed)
 assert.ok(Math.abs(f.d.height)<1e-5)
})
