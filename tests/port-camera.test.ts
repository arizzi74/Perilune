import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Flight} from '../src/sim/flight'
import {Q,RAD,v} from '../src/sim/math'
import {vehicleIds} from '../src/sim/vehicles'
import {Rig} from '../src/view/rig'
import {endApproach,relativePort,stations,startStation,stationIds,stationJob} from '../src/expedition/fleet/orbit'
import {portPose,portGuide,steeringCue} from '../src/expedition/fleet/port-camera'

test('inspection camera and reticle agree under arbitrary rotations on every docking mount',()=>{
 const f=new Flight(),rig=new Rig(),cam=rig.camera
 for(const vessel of vehicleIds)for(const id of stationIds){
  startStation(f,id,vessel)
  const {s}=f,t=s.station!,r=relativePort(s,t)
  const target=v().fromArray(t.p).sub(s.p).add(v(0,0,stations[id].port).applyQuaternion(r.q))
  rig.update(f,1/60);rig.portScope=true
  for(const aspect of [320/740,1,16/9]){
   cam.aspect=aspect
   rig.update(f,.017)
   const tri=portPose(f,aspect),xy=target.clone().project(cam)
   assert.ok(tri.x<0&&tri.y<0&&Math.abs(tri.x-xy.x)<1e-8&&Math.abs(tri.y+xy.y)<1e-8)
   assert.equal(tri.behind,false)
   s.q.multiply(new Q().setFromAxisAngle(v(1),.093))
   rig.update(f,.017)
   const offset=portPose(f,aspect),ab=target.clone().project(cam)
   assert.ok(Math.hypot(tri.x-offset.x,tri.y-offset.y)>.11)
   assert.ok(Math.abs(offset.x-ab.x)<1e-8&&Math.abs(offset.y+ab.y)<1e-8)
   s.q.copy(r.aim)
  }
  s.p.copy(r.centre).add(v(0,0,.24).applyQuaternion(r.q))
  const centred=portPose(f,cam.aspect)
  assert.ok(Math.hypot(centred.x,centred.y)<1e-6)
  s.q.multiply(new Q().setFromAxisAngle(s.vehicle==='shuttle'?v(0,1):v(0,0,1),.14))
  const roll=portPose(f,cam.aspect)
  // The Orbiter adapter is 3.3 m ahead of the center of mass. A pure
  // roll about the tunnel must move the center of mass around the port.
  if(s.vehicle==='shuttle'||s.vehicle==='pl01'){
   const d=s.vehicle==='shuttle'?v(0,4.1,-3.3):v(0,-.38,-10.2)
   s.p.add(d.clone().applyQuaternion(r.aim).sub(d.applyQuaternion(s.q)))
  }
  const axial=portPose(f,cam.aspect)
  assert.ok(Math.hypot(axial.x,axial.y)<.003)
  assert.ok(Math.abs(roll.r.angle-.14)<1e-8)
  rig.change('cockpit')
  assert.equal(Boolean(rig.portScope),false)
 }
})

test('camera recognizes off-axis attitude, lateral drift, no propellant and actual capture',()=>{
 const f=new Flight(),rig=new Rig()
 startStation(f,'iss','shuttle')
 rig.update(f,.017);rig.portScope=true
 const {s}=f,t=s.station!,r=relativePort(s,t)
 const guide=()=>portGuide(f,relativePort(s,t))
 s.p.copy(r.centre).add(v(0,0,.5).applyQuaternion(r.q))
 s.q.multiply(new Q().setFromAxisAngle(v(0,1),8*RAD))
 assert.equal(guide().label,'ATTITUDE')
 s.q.copy(r.aim)
 s.u.fromArray(t.u).add(v(.4,0,-.12).applyQuaternion(r.q))
 assert.equal(guide().label,'BRAKE')
 s.u.fromArray(t.u).add(v(0,0,-.12).applyQuaternion(r.q))
 const init=s.prop
 s.prop=0
 assert.equal(guide().label,'NO RCS')
 s.prop=init
 assert.equal(guide().label,'CAPTURE')
 for(let j=0;j<20&&!t.docked;j++)f.advance(.25)
 assert.ok(t.docked)
 rig.update(f,.017)
 assert.equal(Boolean(rig.portScope),false)
 stationJob(f,'undock')
 rig.portScope=true
 endApproach(f)
 rig.update(f,.017)
 assert.equal(Boolean(rig.portScope),false)
})

test('docking steering cues command the shorter rotation in pilot control axes',()=>{
 const f=new Flight()
 for(const craft of ['shuttle','eagle','soyuz'] as const){
  startStation(f,'iss',craft)
  const s=f.s,t=s.station!,r=relativePort(s,t)
  for(const [axis,positive,negative] of [[v(1),'S','W'],[v(0,1),'A','D'],[v(0,0,1),'Q','E']] as const){
   for(const a of [-2.41,.4,3.54]){
    s.q.copy(r.aim).multiply(new Q().setFromAxisAngle(axis,a))
    const target=relativePort(s,t),cue=steeringCue(f,target)
    const sign=cue.key===positive?1:cue.key===negative?-1:0
    assert.ok(sign)
    s.q.multiply(new Q().setFromAxisAngle(axis,.04*sign))
    assert.ok(relativePort(s,t).angle<target.angle)
   }
  }
 }
})
