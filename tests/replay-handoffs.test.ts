import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Flight} from '../src/sim/flight'
import {v} from '../src/sim/math'
import {Tape} from '../src/expedition/director/tape'
import {beginRescue,dockRescue,boardRescue} from '../src/expedition/fleet/rescue'
import {startStation,endApproach} from '../src/expedition/fleet/orbit'
import {startSortie,releaseEagle} from '../src/expedition/fleet/sortie'
import {Rig} from '../src/view/rig'

function abandoned(f:Flight){
 return v().fromArray(f.s.rescued!.abandoned!.p).sub(f.s.p)
}

test('a rescued crew sees the abandoned hull drift smoothly between replay frames',()=>{
 for(const vehicle of ['pl01','dragon','galactica'] as const){
  const f=new Flight('earth',vehicle),t=new Tape()
  beginRescue(f);dockRescue(f)
  for(let i=0;i<80&&f.s.rescue!.status==='closing';i++)f.advance(.5)
  boardRescue(f)
  t.record(f,0)
  const offsets=[abandoned(f)]
  for(let i=0;i<12;i++){
   f.advance(1/60)
   offsets.push(abandoned(f))
   t.record(f,1/60)
  }
  const live=f.snapshot()
  for(const i of [1,2,3,7,9,10,5,1]){
   const replay=t.sample(i/60)!
   assert.ok(abandoned(replay).distanceTo(offsets[i])<.0001,vehicle+' at '+i)
   replay.s.rescued!.abandoned!.p[0]+=300
  }
  assert.deepEqual(f.snapshot(),live)
 }
})

test('a Dragon-to-Dragon transfer cuts to the new seat without flying through the hull',()=>{
 const f=new Flight('earth','dragon'),t=new Tape()
 beginRescue(f)
 const old=f.s
 t.record(f,0)
 boardRescue(f,true);f.advance(.033);t.record(f,.033)
 const before=t.sample(.032)!,after=t.sample(.033)!
 assert.ok(before.s.rescue&&!before.s.rescued)
 assert.ok(before.s.p.equals(old.p)&&before.s.q.equals(old.q))
 assert.ok(after.s.rescued&&!after.s.rescue)
 assert.ok(after.s.p.equals(f.s.p)&&after.s.q.equals(f.s.q))
})

test('ending tracking holds the last relative pose until the final frame',()=>{
 const f=new Flight(),t=new Tape()
 startStation(f,'iss','dragon')
 const delta=(x:Flight)=>v().fromArray(x.s.station!.p).sub(x.s.p)
 const offset=delta(f)
 t.record(f,0)
 f.advance(.1);endApproach(f);t.record(f,.1)
 assert.ok(delta(t.sample(.07)!).distanceTo(offset)<.00001)
 assert.equal(t.sample(.1)!.s.station,undefined)
})

test('the recorder captures paused vehicle changes within one orbital phase',()=>{
 const f=new Flight('moon','galactica'),t=new Tape()
 f.paused=true;t.record(f,0)
 f.deployLander();t.record(f,.01)
 f.recoverLander();t.record(f,.01)
 assert.equal(t.sample(0)!.s.vehicle,'galactica')
 assert.equal(t.sample(.01)!.s.vehicle,'pl01')
 assert.equal(t.sample(.02)!.s.vehicle,'galactica')
 startSortie(f)
 f.paused=true;t.record(f,0)
 releaseEagle(f);t.record(f,.01)
 assert.equal(t.sample(0)!.s.vehicle,'apollo')
 assert.equal(t.sample(.01)!.s.vehicle,'eagle')
})

test('a break for EVA cuts the timeline and normal interpolation resumes immediately',()=>{
 const f=new Flight(),t=new Tape()
 f.advance(.1);t.record(f,.1)
 const p=f.s.p.clone()
 for(let i=0;i<120;i++)f.advance(.5)
 t.cut()
 f.advance(.1);t.record(f,.1)
 f.advance(.1);t.record(f,.1)
 assert.equal(t.sample(.09)!.time,.1)
 assert.ok(t.sample(.025)!.s.p.equals(p))
 assert.ok(Math.abs(t.sample(.1)!.time-60.2)<1e-7)
 assert.ok(Math.abs(t.sample(.15)!.time-60.25)<1e-7)
 assert.equal(t.sample(.05)!.time,.1)
})

test('temporary cameras return to the same port scope or inertial viewpoint',()=>{
 const f=new Flight(),r=new Rig()
 startStation(f,'iss','dragon')
 r.camera.aspect=.5
 r.update(f,0)
 r.portScope=true;r.zoomBy(.65);r.update(f,0)
 const eye=r.camera.position.clone(),q=r.camera.quaternion.clone()
 const restorePort=r.savePose(f)
 r.change('cockpit');r.update(f,0)
 restorePort();r.update(f,0)
 assert.ok(r.portScope)
 assert.equal(r.zoom,.65)
 assert.ok(eye.distanceTo(r.camera.position)<.00001)
 assert.ok(q.angleTo(r.camera.quaternion)<1e-7)
 const releasePort=r.savePose(f)
 endApproach(f)
 releasePort();r.update(f,0)
 assert.ok(!r.portScope)
 r.change('orbit');r.update(f,0)
 r.drag(70,50);r.update(f,.1)
 const angle=r.camera.quaternion.clone(),restoreOrbit=r.savePose(f)
 r.change('chase');r.update(f,.2)
 restoreOrbit();r.update(f,0)
 assert.ok(angle.angleTo(r.camera.quaternion)<1e-7)
})

test('Pilot and Tracking remain selected on either side of a replay seat change',()=>{
 const f=new Flight('earth','galactica'),r=new Rig(),t=new Tape()
 t.record(f,0)
 f.deployLander();t.record(f,.1)
 r.update(f,0)
 assert.ok(r.trackingCarrier)
 const restore=r.savePose(f)
 for(const lens of ['cockpit','orbit'] as const){
  r.change(lens)
  for(const time of [0,.1,0]){
   const frame=t.sample(time)!
   r.bindStudioLens(frame,lens);r.update(frame,.04)
   assert.equal(r.mode,lens)
   assert.equal(r.first,lens==='cockpit')
   assert.ok(!r.trackingCarrier)
  }
 }
 restore();r.update(f,.016)
 assert.ok(r.trackingCarrier)
})
