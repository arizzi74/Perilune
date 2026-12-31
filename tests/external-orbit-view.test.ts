import assert from 'node:assert/strict'
import test from 'node:test'
import {Flight} from '../src/sim/flight'
import {B,circular,isGiant} from '../src/sim/world'
import {slot} from '../src/sim/warp'
import {pointJump} from '../src/sim/map-jump'
import {forward,v} from '../src/sim/math'
import {instruments} from '../src/sim/telemetry'
import {Rig} from '../src/view/rig'
import {deepPreset,galaxies} from '../src/expedition/deep/model'
import {startDeep} from '../src/expedition/deep/flight'
import {startStation} from '../src/expedition/fleet/orbit'
import {externalSystem} from '../src/expedition/deep/systems'
import {hostSightline,orbitalLimb} from '../src/expedition/deep/orbit-view'
import {beltPass,passRock} from '../src/expedition/environment/belt'
import {radialFrame,ringNode,ringPole} from '../src/expedition/environment/ice'

test('External parking orbits frame the local host from above the limb',()=>{
 for(const host of galaxies.filter(g=>g.id!=='milkyway')){
  const system=externalSystem(host.id)!
  for(const body of [system.main,...system.planets.filter(b=>b.giant)]){
   const f=new Flight(body.id,'lyra')
   const {d}=f,{id}=d
   assert.equal(id,body.id)
   assert.ok(d.alt>d.b.atmos)
   assert.ok(Math.abs(d.vr)<1e-8)
   assert.ok(Math.abs(f.s.u.length()/circular(d.b,d.r)-1)<1e-12)
   const limb=orbitalLimb(d.base,d.r,d.b.atmos,isGiant(id))
   const sight=hostSightline(id)!.direction
   assert.ok(Math.asin(d.n.dot(sight))+limb>.11)
   for(const aspect of [16/9,390/844]){
    const rig=new Rig()
    rig.camera.aspect=aspect
    rig.update(f,1)
    const rendered=sight.clone().applyQuaternion(rig.camera.quaternion.clone().invert())
    const p=rig.camera.projectionMatrix.elements
    assert.ok(rendered.z<0&&Math.abs(p[0]*rendered.x/rendered.z)<.62&&Math.abs(p[5]*rendered.y/rendered.z)<.69,id)
    const aim=forward(rig.camera.quaternion)
    const horizon=Math.asin(aim.dot(d.n))+limb
    assert.ok(horizon>.105&&horizon<.14,id)
    const ship=v().project(rig.camera)
    assert.ok(ship.x<-.13&&ship.x>-.34,id)
    if(aspect<1)assert.ok(ship.y<-.165&&ship.y>-.19,id)
    else assert.ok(ship.y<-.19&&ship.y>-.24,id)
   }
  }
 }
})

test('Named atlas jumps keep scenic framing and explicit or guided insertions keep their existing orbit',()=>{
 const id=externalSystem('andromeda')!.main.id
 const f=new Flight('earth','lyra'),h=B[id].orbit
 const normal=slot(id,h,f.e,f.time)
 const legacy=slot(id,h,f.e,f.time,undefined,false)
 assert.equal(normal.scenic,true)
 assert.equal(legacy.scenic,undefined)
 assert.ok(normal.p.distanceTo(legacy.p)>1e5)
 const polar=slot(id,h,f.e,f.time,90)
 assert.equal(polar.scenic,undefined)
 assert.ok(Math.abs(polar.p.clone().cross(polar.u).normalize().dot(B[id].pole))<1e-8)
 const guided=new Flight('earth','pl01')
 const entry=guided.navigate('entry',id)
 assert.ok(guided.jump,entry)
 assert.equal(guided.jump.arrival.scenic,undefined)
 const custom=new Flight('earth','lyra')
 const point=pointJump(id,legacy.p,legacy.p.clone().cross(legacy.u))
 const transfer=custom.navigate('warp',id,undefined,undefined,point,9.9)
 assert.ok(custom.jump,transfer)
 assert.equal(custom.jump.arrival.scenic,undefined)
 assert.ok(custom.jump.arrival.p.equals(point.p))
 assert.ok(custom.jump.arrival.u.equals(point.u))
 f.navigate('warp',id,undefined,undefined,undefined,9.9)
 assert.equal(f.jump?.arrival.scenic,true)
 const rig=new Rig()
 rig.update(f,1)
 for(let i=0;i<30&&f.jump;i++){
  f.advance(.14)
  rig.update(f,.14)
 }
 assert.equal(f.s.primary,id)
 const limb=orbitalLimb(f.d.base,f.d.r,f.d.b.atmos,false)
 const view=Math.asin(forward(rig.camera.quaternion).dot(f.d.n))+limb
 assert.ok(view>.10&&view<.13)
})

test('The external chase camera eases across occultation and respects manual pan and cockpit',()=>{
 const id=externalSystem('andromeda')!.main.id
 const f=new Flight(id,'lyra'),r=new Rig()
 r.camera.aspect=16/9
 r.update(f,1)
 const axis=f.d.normal.clone(),p=f.s.p.clone(),u=f.s.u.clone()
 let previous=r.camera.quaternion.clone()
 for(let i=1;i<=360;i++){
  f.s.p.copy(p).applyAxisAngle(axis,i*Math.PI/180)
  f.s.u.copy(u).applyAxisAngle(axis,i*Math.PI/180)
  f.d=instruments(f.s,f.e)
  r.update(f,.10)
  assert.ok(previous.angleTo(r.camera.quaternion)<.075)
  previous=r.camera.quaternion.clone()
 }
 const before=r.camera.quaternion.clone()
 r.drag(130,-40)
 for(let i=0;i<50;i++)r.update(f,.10)
 assert.ok(before.angleTo(r.camera.quaternion)>.64)
 r.change('cockpit')
 r.update(f,1)
 const aim=forward(r.camera.quaternion)
 assert.ok(aim.dot(f.s.forward)>.96)
})

test('Portrait chase keeps the center of the hull and its visible radius above the heading box',t=>{
 const old=Object.getOwnPropertyDescriptor(globalThis,'innerHeight')
 t.after(()=>{if(old)Object.defineProperty(globalThis,'innerHeight',old);else Reflect.deleteProperty(globalThis,'innerHeight')})
 for(const [w,h,top] of [[320,568,326],[375,667,425],[360,740,465],[390,844,571],[430,932,653]]){
  Object.defineProperty(globalThis,'innerHeight',{value:h,configurable:true})
  for(const id of ['andromeda','midpoint','choir','pelagos']){
   for(const vehicle of ['aurora','lyra'] as const){
    const flight=new Flight(id==='pelagos'?'mw900000000001w2':'earth',vehicle)
    if(id!=='pelagos')startDeep(flight,deepPreset(id)!)
    const rig=new Rig()
    rig.camera.aspect=w/h
    rig.update(flight,1)
    const center=v().project(rig.camera)
    const y=h*(1-center.y)*.5
    assert.ok(y>.45*h&&y+.13*w<top,id+' @ '+w+'×'+h+' · '+y)
   }
  }
 }
})

test('Open exterior hull views recover depth precision at wide zoom without changing framing',()=>{
 const f=new Flight('moon','asterion'),rig=new Rig(),cam=rig.camera
 cam.aspect=390/844
 for(const deep of [undefined,deepPreset('andromeda')]){
  if(deep)assert.ok(startDeep(f,deep))
  rig.update(f,1)
  for(const mode of ['chase','orbit'] as const){
   rig.change(mode)
   rig.zoom=3.35
   rig.update(f,1)
   const depth=-cam.position.dot(forward(cam.quaternion))
   assert.ok(cam.near>depth*.02&&cam.near<depth*.03)
   const legacy=cam.clone()
   legacy.near=f.s.spec.length*(deep ? .008 : .005)
   legacy.updateProjectionMatrix()
   const actual=v(0,1,-1).project(cam),original=v(0,1,-1).project(legacy)
   assert.ok(Math.hypot(actual.x-original.x,actual.y-original.y)<1e-12)
  }
 }
})

test('Surface, contact, station and cockpit views retain their close depth planes',()=>{
 const f=new Flight('moon','asterion'),rig=new Rig(),cam=rig.camera
 cam.aspect=390/844
 f.s.p.setLength(f.d.base+10000)
 f.d=instruments(f.s,f.e)
 rig.update(f,1)
 rig.zoom=3.35
 rig.update(f,1)
 assert.equal(cam.near,f.s.spec.length*.005)
 assert.ok(startDeep(f,deepPreset('choir')!))
 rig.update(f,1)
 assert.equal(cam.near,2.4)
 startStation(f,'iss','shuttle')
 rig.update(f,1)
 assert.equal(cam.near,.1)
 rig.portScope=true
 rig.update(f,1)
 assert.equal(cam.near,.04)
 rig.change('orbit')
 rig.update(f,1)
 assert.equal(cam.near,f.s.spec.length*.005)
 rig.change('cockpit')
 rig.update(f,1)
 assert.equal(cam.near,.12)
})

test('Open Saturn and heliocentric views preserve small hull details at wide zoom',()=>{
 for(const vehicle of ['ornithopter','ixian','lighter'] as const){
  for(const world of ['saturn','sun'] as const){
   const f=new Flight(world==='sun'?'earth':world,vehicle),rig=new Rig(),cam=rig.camera
   if(world==='sun'){
    const rock=passRock(f.time)
    f.s.place('sun',rock.p.addScaledVector(rock.n,240000),rock.u)
    f.d=instruments(f.s,f.e)
   }
   rig.update(f,1)
   for(const mode of ['chase','orbit'] as const){
    rig.change(mode)
    rig.zoom=3.35
    for(const aspect of [390/844,16/9]){
     cam.aspect=aspect
     rig.update(f,1)
     const depth=-cam.position.dot(forward(cam.quaternion))
     assert.ok(cam.near>depth*.02&&cam.near<depth*.03,world+' '+vehicle+' '+mode)
    }
   }
   rig.change('cockpit')
   rig.update(f,1)
   assert.equal(cam.near,.12)
  }
 }
})

test('Ring particles follow the camera across the ice boundary on a long boom',()=>{
 const f=new Flight('saturn','lighter'),rig=new Rig(),cam=rig.camera
 rig.update(f,1)
 rig.change('orbit')
 rig.zoom=3.35
 const place=(radius:number,altitude:number)=>{
  f.s.p.copy(ringNode).multiplyScalar(radius).addScaledVector(ringPole,altitude)
  f.d=instruments(f.s,f.e)
  rig.update(f,1)
  return radialFrame(f.s.p.clone().add(cam.position))
 }
 const close=f.s.spec.length*.005
 place(126e6,0)
 assert.equal(cam.near,close)
 // Put the ship just outside the cloud and the eye just inside it.
 const rise=cam.position.dot(ringPole),edge=-Math.sign(rise)*1806
 const inside=place(126e6,edge-rise*.5)
 assert.ok(Math.abs(radialFrame(f.s.p).altitude)>1806&&Math.abs(inside.altitude)<1806)
 assert.equal(cam.near,close)
 const outside=place(126e6,edge-rise*1.5)
 assert.ok(Math.abs(outside.altitude)>1806)
 assert.ok(cam.near>close)
 place(140e6,0)
 assert.ok(cam.near>close)
})

test('A belt pass and a deployed flight pod keep clearance for nearby geometry',()=>{
 const f=new Flight('earth','ixian'),rig=new Rig()
 const pass=beltPass(f.time)
 f.s.place('sun',pass.p,pass.u)
 f.d=instruments(f.s,f.e)
 rig.update(f,1)
 rig.zoom=3.35
 rig.update(f,1)
 assert.equal(rig.camera.near,f.s.spec.length*.005)
 const formation=new Flight('saturn','aurora')
 formation.deployLander()
 assert.ok(formation.carrier)
 rig.update(formation,1)
 rig.change('orbit')
 rig.zoom=3.35
 rig.update(formation,1)
 assert.equal(rig.camera.near,Math.max(.12,formation.s.spec.length*.005))
})
