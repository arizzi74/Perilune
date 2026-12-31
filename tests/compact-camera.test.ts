import assert from 'node:assert/strict'
import test from 'node:test'
import {Flight} from '../src/sim/flight'
import {B,limits} from '../src/sim/world'
import {slot} from '../src/sim/warp'
import {forward,up,v,V} from '../src/sim/math'
import {instruments} from '../src/sim/telemetry'
import {localVelocity,inboundRay} from '../src/expedition/gravity/model'
import {Rig} from '../src/view/rig'
import {CompactMotion,trackCompact} from '../src/view/compact-motion'

const sources=['lich','cygnus','quasar','gargantua'] as const
const aspects=[16/9,390/844]
function position(rig:Rig,source:V,beta?:V){
 const ray=beta?inboundRay(source,beta.clone().negate()).direction:source.clone()
 const p=ray.applyQuaternion(rig.camera.quaternion.clone().invert())
 assert.ok(p.z<0)
 const m=rig.camera.projectionMatrix.elements
 return v(-m[0]*p.x/p.z,-m[5]*p.y/p.z)
}

for(const id of sources)test(id+' stays framed through boost, orbital distance and lens changes',()=>{
 const f=new Flight(id)
 f.select(id)
 for(const [h,inc] of [[B[id].orbit,undefined],[limits(id).min*1000,74],[limits(id).max*1000,142]] as const){
  const state=slot(id,h,f.e,0,inc)
  f.s.place(id,state.p,state.u,state.q)
  f.d=instruments(f.s,f.e)
  const ray=f.d.n.clone().negate(),velocity=localVelocity(f.d)
  const cached=velocity.clone()
  for(const aspect of aspects)for(const mode of ['chase','target'] as const){
   const rig=new Rig()
   rig.camera.aspect=aspect
   rig.update(f,1)
   rig.change(mode)
   for(const zoom of [1,mode==='target'?.08:.49,3.35]){
    rig.zoom=zoom
    rig.update(f,1)
    const ref=position(rig,ray),fov=rig.camera.fov
    rig.update(f,1,velocity)
    const boosted=position(rig,ray,velocity)
    assert.ok(boosted.distanceTo(ref)<1e-8,'same apparent source position')
    assert.equal(rig.camera.fov,fov)
    assert.ok(Math.max(Math.abs(boosted.x),Math.abs(boosted.y))<1)
    // Include the parallax of the displaced chase camera or flight deck.
    const actual=f.s.p.clone().add(rig.camera.position).negate().normalize()
    assert.ok(position(rig,actual,velocity).distanceTo(boosted)<.01)
    if(mode==='target')assert.ok(inboundRay(forward(rig.camera.quaternion),velocity).direction.distanceTo(ray)<1e-12)
   }
  }
  assert.deepEqual(velocity,cached)
 }
})

test('A paused telephoto toggle changes the observer gradually without changing the clock or magnification',()=>{
 const f=new Flight('cygnus'),rig=new Rig(),lens=new CompactMotion()
 f.paused=true
 f.select('cygnus')
 rig.update(f,0,lens.step(f,0,false))
 rig.change('target')
 rig.zoom=.08
 rig.update(f,0)
 const initial=rig.camera.quaternion.clone(),fov=rig.camera.fov,epoch=f.time
 const velocity=localVelocity(f.d)
 for(const enabled of [true,false]){
  let prev=enabled?0:1
  for(let i=0;i<30;i++){
   const beta=lens.step(f,1/60,enabled)
   const ratio=(beta?.length()??0)/velocity.length()
   assert.ok(Math.abs(ratio-prev)<.08)
   assert.ok(enabled?ratio>=prev:ratio<=prev)
   prev=ratio
   rig.update(f,1/60,beta)
   assert.equal(rig.camera.fov,fov)
   assert.equal(f.time,epoch)
   assert.ok(position(rig,f.d.n.clone().negate(),beta).length()<1e-9)
  }
  assert.equal(prev,+enabled)
 }
 assert.ok(forward(initial).distanceTo(forward(rig.camera.quaternion))<1e-12)
})

test('Free orbit, flight deck, and targeting another object retain their own pointing',()=>{
 const f=new Flight('cygnus'),rig=new Rig()
 rig.update(f,1)
 f.select('hde')
 for(const mode of ['orbit','cockpit','target'] as const){
  rig.change(mode)
  if(mode!=='target')rig.drag(13,-27)
  rig.update(f,1)
  const q=rig.camera.quaternion.clone()
  rig.update(f,1,localVelocity(f.d))
  assert.ok(forward(q).distanceTo(forward(rig.camera.quaternion))<1e-12)
  if(mode==='orbit'){
   f.advance(.36)
   rig.update(f,1,localVelocity(f.d))
   assert.ok(forward(q).distanceTo(forward(rig.camera.quaternion))<1e-12)
  }
 }
})

test('The boost takes its direction from each live sample, and leaves portal views and plunge paths alone',()=>{
 const f=new Flight('quasar'),lens=new CompactMotion(),saved=f.snapshot()
 const start=lens.step(f,0,true)!
 f.watchOrbit()
 f.advance(.5)
 const next=lens.step(f,.016,true)!
 assert.ok(next.distanceTo(start)>.005)
 assert.deepEqual(next,localVelocity(f.d))
 assert.ok(f.resumeSnapshot(saved))
 assert.deepEqual(lens.step(f,0,true),start)
 f.enterHorizon('cygnus')
 assert.ok(f.jump)
 assert.equal(lens.step(f,.02,true),undefined)
 for(let i=0;i<50&&f.jump;i++)f.advance(.1)
 assert.ok(f.falling)
 assert.equal(lens.step(f,.02,true),undefined)
 f.reset('earth')
 assert.equal(lens.step(f,1,true),undefined)
})

test('The apparent sightline crosses a rotation pole without flipping the camera',()=>{
 const pole=v(0,1),line=v(-.05,1).normalize()
 let prev=up(trackCompact(line,pole))
 for(let i=0;i<=100;i++){
  const velocity=v(.001*i)
  const q=trackCompact(line,pole,velocity)
  assert.ok(inboundRay(forward(q),velocity).direction.distanceTo(line)<1e-12)
  const top=up(q)
  assert.ok(top.dot(prev)>.99999)
  prev=top
 }
})
