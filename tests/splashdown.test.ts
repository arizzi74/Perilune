import '../scripts/terrain'
import test from 'node:test'
import assert from 'node:assert/strict'
import {Group,Mesh} from 'three'
import {placeSite} from '../src/expedition/sites'
import {Tape} from '../src/expedition/director/tape'
import {Journal} from '../src/expedition/journal'
import {Flight} from '../src/sim/flight'
import {instruments} from '../src/sim/telemetry'
import {v} from '../src/sim/math'
import {Recovery} from '../src/view/recovery'
import {Rig} from '../src/view/rig'
import {Buoyancy,splashAge} from '../src/view/splashdown'

function approach(site='ocean',vehicle:'pl01'|'starship'='pl01'){
 const f=new Flight()
 assert.ok(placeSite(f,site,vehicle))
 const {s,d}=f
 s.onGround=false
 s.p.addScaledVector(d.n,.021)
 s.u.addScaledVector(d.n,-.82)
 f.d=instruments(s,f.e)
 return f
}
test('Splashdown inflates an indexed collar once, pauses and seeks in either direction',()=>{
 const f=approach(),hull=new Group(),recovery=new Recovery(hull),tape=new Tape()
 const dt=.05
 tape.record(f,dt,true)
 f.advance(dt);tape.record(f,dt,true)
 assert.ok(f.s.onGround&&f.splash&&f.splash.speed>.80)
 assert.equal(splashAge(f),0)
 recovery.update(f)
 const collar=hull.children[0],skin=collar.children[0] as Mesh
 const pos=skin.geometry.attributes.position
 const radius=()=>pos.getX(0)
 const folded=radius()
 assert.ok(folded>4.5&&folded<4.8)
 const samples:number[]=[folded]
 for(let i=1;i<=26;i++){
  f.advance(dt);tape.record(f,dt,true)
  recovery.update(f)
  assert.ok(radius()>=samples.at(-1)!)
  samples.push(radius())
  if(i===7){
   f.paused=true;f.advance(.48);recovery.update(f)
   assert.equal(radius(),samples[i])
   assert.ok(Math.abs(splashAge(f)-.35)<1e-8)
   f.paused=false
  }
 }
 assert.ok(Math.abs(radius()-7.04)<1e-5)
 for(const i of [25,6,0,20,10,26]){
  const frame=tape.sample(dt*(i+1))!
  recovery.update(frame)
  assert.equal(radius(),samples[i])
  assert.equal(skin.geometry.attributes.position,pos)
 }
 const before=tape.sample(0)!
 recovery.update(before)
 assert.ok(!before.splash&&!collar.visible)
})

test('Water reaction follows the local wave slope without changing navigation or pressure',()=>{
 const f=approach(),rock=new Buoyancy(),hull=new Group(),group=new Group()
 f.advance(.05)
 const {s,d}=f
 const p=s.p.clone(),q=s.q.clone(),air=d.air.pressure
 group.position.copy(d.n).multiplyScalar(-d.contact)
 group.quaternion.setFromUnitVectors(v(0,1),d.n)
 const sea={group,body:d.id,surfaceHeight:(x:number,z:number)=>.3+.04*x-.02*z}
 rock.pose(f,sea,hull)
 assert.ok(hull.position.length()<1e-6&&hull.quaternion.angleTo(q)<1e-6)
 f.clock+=.18
 rock.pose(f,sea,hull)
 assert.ok(hull.position.dot(d.n)<0)
 f.clock+=4
 rock.pose(f,sea,hull)
 const ring=v(0,0,d.contact).applyQuaternion(hull.quaternion).add(hull.position).sub(group.position)
 assert.ok(Math.abs(ring.dot(d.n)-.273)<.001)
 assert.ok(ring.clone().cross(d.n).length()<1e-6)
 const normal=v(0,0,-1).applyQuaternion(hull.quaternion).applyQuaternion(group.quaternion.clone().invert())
 assert.ok(normal.x<-.032&&normal.z>.015&&normal.y>.99)
 const pose=hull.position.clone()
 rock.pose(f,sea,hull)
 assert.ok(hull.position.equals(pose))
 assert.ok(s.p.equals(p)&&s.q.equals(q))
 assert.equal(f.d.air.pressure,air)
})

test('Portrait chase holds its horizon through water contact and freezes a mid-pan pause',()=>{
 const f=approach(),rig=new Rig(),dt=1/24
 const cam=rig.camera
 cam.aspect=320/625
 rig.update(f,dt)
 const before=cam.quaternion.clone()
 f.advance(dt);rig.update(f,dt)
 assert.ok(f.splash&&cam.quaternion.angleTo(before)<.002)
 for(let i=0;i<60;i++){
  const prior=cam.quaternion.clone()
  f.advance(dt);rig.update(f,dt)
  assert.ok(prior.angleTo(cam.quaternion)<.016)
  if(i===14){
   f.paused=true
   const held=cam.quaternion.clone(),position=cam.position.clone()
   for(let j=0;j<20;j++){f.advance(dt);rig.update(f,dt)}
   assert.ok(held.angleTo(cam.quaternion)<1e-6&&position.distanceTo(cam.position)<1e-6)
   f.paused=false
  }
 }
 assert.ok(before.angleTo(cam.quaternion)>.23)
})

test('Presets, journal and portable flights restore settled. Liftoff, land and other hulls stay clear',()=>{
 const f=approach(),j=new Journal(f)
 j.tick('','');f.advance(.05);j.tick('','')
 assert.ok(f.splash&&j.save())
 const id=j.saves[0].id,portable=j.file(id)
 assert.ok(portable&&j.offer(portable.data))
 assert.ok(!portable.data.includes('"splash"'))
 assert.equal(j.rows.filter(r=>r.text==='Made a splashdown').length,1)
 for(const key of ['file',id] as const){
  assert.ok(j.load(key))
  assert.ok(f.s.onGround&&f.d.water&&!f.splash&&splashAge(f)>6)
 }
 const titan=approach('mare')
 titan.advance(.05)
 assert.ok(titan.s.onGround&&titan.splash)
 titan.s.throttle=1;titan.advance(.1)
 assert.ok(!titan.s.onGround&&!titan.splash)
 for(const other of [approach('earth'),approach('ocean','starship')]){
  other.advance(.05)
  assert.ok(other.s.onGround&&!other.splash)
 }
 const incoming=approach()
 incoming.advance(.05)
 assert.ok(incoming.splash&&placeSite(incoming,'ocean'))
 assert.ok(!incoming.splash&&splashAge(incoming)>6)
})
