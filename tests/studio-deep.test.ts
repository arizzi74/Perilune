import {test} from 'node:test'
import assert from 'node:assert/strict'
import {PerspectiveCamera} from 'three'
import {Flight} from '../src/sim/flight'
import {v} from '../src/sim/math'
import {Angles,deepVista,lenses} from '../src/expedition/director/angles'
import {Tape} from '../src/expedition/director/tape'
import {contactLocalPoint,contactObstruction,contactWorldPoint} from '../src/expedition/deep/contact-geometry'
import {flyDeep,startDeep} from '../src/expedition/deep/flight'
import {deepPosition,deepPreset,findGalaxy} from '../src/expedition/deep/model'

test('deep replay preserves local metres and Aurora drive heat independently of its stellar origin',()=>{
 const f=new Flight('earth','aurora'),tape=new Tape()
 startDeep(f,deepPreset('gate')!)
 f.s.u.set(13.5,-4.75,6.25)
 f.s.driveHeat=.8
 const before=f.snapshot(),local=v(...f.s.deep!.local)
 tape.record(f,0)
 f.advance(.4)
 f.s.driveHeat=.6
 tape.record(f,.4)
 const after=f.snapshot(),sample=tape.sample(.2)!,expected=local.addScaledVector(f.s.u,.2)
 assert.deepEqual(before.p,after.p,'World precision cannot resolve the real displacement')
 assert.ok(v(...sample.s.deep!.local).distanceTo(expected)<1e-7)
 assert.ok(sample.s.p.equals(deepPosition(sample.s.deep!)))
 assert.ok(Math.abs(sample.s.driveHeat-.7)<1e-9)
 sample.s.deep!.local[0]+=500
 sample.s.driveHeat=0
 assert.deepEqual(f.snapshot(),after)
 assert.ok(v(...tape.sample(.2)!.s.deep!.local).distanceTo(expected)<1e-7)
})

test('paused replay records discrete cuts between contact sites, observer changes, and solar flight',()=>{
 const f=new Flight('earth','aurora'),tape=new Tape()
 startDeep(f,deepPreset('choir')!)
 f.paused=true
 tape.record(f,0)
 startDeep(f,deepPreset('gate')!)
 tape.record(f,.16)
 startDeep(f,deepPreset('whirlpool','portrait')!)
 tape.record(f,.16)
 startDeep(f,deepPreset('whirlpool','pole')!)
 tape.record(f,.16)
 f.s.place('sun',v(1e13,1e11),v())
 tape.record(f,.16)
 assert.equal(tape.count,5)
 assert.equal(tape.sample(.08)!.s.deep?.id,'choir')
 assert.equal(tape.sample(.16)!.s.deep?.id,'gate')
 assert.deepEqual(tape.sample(.39)!.s.deep?.eye,deepPreset('whirlpool','portrait')!.eye)
 assert.deepEqual(tape.sample(.56)!.s.deep?.eye,deepPreset('whirlpool','pole')!.eye)
 assert.equal(tape.sample(.64)!.s.deep,undefined)
 assert.deepEqual(tape.marks.map(mark=>mark.phase).slice(0,3),['Choir Gate','Choir · Passage','Whirlpool'])
})

test('a recorded intergalactic jump retains its aperture and cuts to the destination at the junction',()=>{
 const f=new Flight('earth','aurora'),tape=new Tape()
 startDeep(f,deepPreset('andromeda')!)
 tape.record(f,0)
 flyDeep(f,deepPreset('choir')!,9.9)
 assert.ok(f.jump)
 for(let i=0;i<32&&f.jump;i++){
  f.advance(.1)
  tape.record(f,.1)
 }
 assert.equal(f.s.deep!.id,'choir')
 const visited=new Set<string>()
 for(let i=0;i<Math.floor(tape.duration/.02);i++){
  const sample=tape.sample(i*.02)!
  const deep=sample.s.deep!
  const jump=sample.jump
  visited.add(deep.id)
  assert.ok(sample.s.p.equals(deepPosition(deep)))
  if(jump){
   assert.equal(deep.id,jump.crossed?'choir':'andromeda')
   assert.equal(jump.deep?.id,'choir')
  }
 }
 assert.deepEqual([...visited],['andromeda','choir'])
 assert.deepEqual(tape.marks.map(mark=>mark.phase),['Andromeda','Jump','Choir Gate'])
 const aperture=tape.sample(.4)!.jump!
 aperture.deep!.local[0]+=50
 assert.deepEqual(tape.sample(.4)!.jump!.deep!.local,deepPreset('choir')!.local)
})

test('Deep vista frames the hull and Andromeda while preserving the original shortcuts and flight state',()=>{
 assert.deepEqual(lenses,['Free orbit','Flyby','Dolly','Panorama','Pilot','Tracking','Crane'])
 const f=new Flight('earth','aurora'),cam=new PerspectiveCamera(),director=new Angles()
 startDeep(f,deepPreset('andromeda')!)
 const saved=f.snapshot()
 director.choose(deepVista,f)
 for(const aspect of [16/9,390/844]){
  cam.aspect=aspect;director.frame(cam,f)
  const ship=v().project(cam)
  assert.ok(ship.x<-.14&&ship.x>-.8&&ship.y<-.2&&ship.y>-.75)
  const gaze=findGalaxy('andromeda')!.center.clone().sub(v(...f.s.deep!.eye)).normalize()
  const disk=gaze.multiplyScalar(1e6).add(cam.position).project(cam)
  assert.ok(disk.x>0&&disk.y>0&&disk.x<.6&&disk.y<.6)
  assert.ok(Math.abs(cam.quaternion.length()-1)<1e-9)
 }
 assert.deepEqual(f.snapshot(),saved)
 director.choose('Pilot',f)
 const eye=cam.position.clone()
 director.frame(cam,f)
 assert.ok(cam.position.equals(eye),'Pilot remains owned by the flight rig')
})

test('Deep vista drifts along the Choir without clipping the structure and holds still for reduced motion',()=>{
 const f=new Flight('earth','lyra'),cam=new PerspectiveCamera(50,1.8)
 startDeep(f,deepPreset('resonator')!)
 const d=f.s.deep!
 d.local=[...contactWorldPoint([-1860,0,840])]
 f.s.p.copy(deepPosition(d))
 const motion=Object.getOwnPropertyDescriptor(globalThis,'matchMedia')
 try{
  Object.defineProperty(globalThis,'matchMedia',{configurable:true,value:()=>({matches:true})})
  const still=new Angles()
  still.choose(deepVista,f);still.frame(cam,f)
  const initial=cam.position.clone(),q=cam.quaternion.clone()
  still.time=10;still.frame(cam,f)
  assert.ok(initial.equals(cam.position)&&q.equals(cam.quaternion))
  Object.defineProperty(globalThis,'matchMedia',{configurable:true,value:()=>({matches:false})})
  const director=new Angles()
  director.choose(deepVista,f)
  director.time=5;director.frame(cam,f)
  assert.ok(cam.position.distanceTo(initial)>10)
  const eye=v(...d.local).add(cam.position)
  assert.equal(contactObstruction(contactLocalPoint(eye.toArray()),16),false)
 }finally{
  if(motion)Object.defineProperty(globalThis,'matchMedia',motion)
  else Reflect.deleteProperty(globalThis,'matchMedia')
 }
})
