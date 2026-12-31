import test from 'node:test'
import assert from 'node:assert/strict'
import {PerspectiveCamera,Vector3} from 'three'
import {placeSurface} from '../src/expedition/sites'
import {Flight} from '../src/sim/flight'
import {heightAt} from '../src/sim/terrain'
import {RAD} from '../src/sim/math'
import {europaCamera,onEuropa,stageEuropa} from '../src/odyssey/europa'
import {SECOND_SUN,swarmAge} from '../src/odyssey/state'

test('Europa epilogue opens at rest on the ice with two suns above the horizon',()=>{
 const f=new Flight('earth')
 assert.equal(onEuropa(f),false)
 assert.ok(stageEuropa(f))
 assert.ok(onEuropa(f))
 assert.equal(f.target,'jupiter')
 assert.equal(swarmAge(f),SECOND_SUN)
 assert.equal(f.elapsed,0)
 assert.ok(f.s.gearDown&&!f.s.throttle&&!f.d.water)
 assert.ok(f.d.horizontal<1e-6&&Math.abs(f.d.height)<.001)
 const angle=(id:'sun'|'jupiter')=>Math.asin(f.s.relative(f.e,id).normalize().dot(f.d.n))/RAD
 assert.ok(angle('jupiter')>10&&angle('jupiter')<15)
 assert.ok(angle('sun')>3&&angle('sun')<8)
 const restored=new Flight()
 assert.ok(restored.resumeSnapshot(f.snapshot()))
 assert.ok(onEuropa(restored))
 assert.equal(restored.target,'jupiter')
 assert.equal(swarmAge(restored),SECOND_SUN)
})

test('The landed camera keeps the star and the vehicle inside portrait and landscape frames',()=>{
 const f=new Flight()
 stageEuropa(f)
 for(const aspect of [.45,.75,1,1.33,1.78,2.2]){
  const cam=new PerspectiveCamera(50,aspect)
  assert.ok(europaCamera(cam,f))
  const star=f.s.relative(f.e,'jupiter').project(cam),sun=f.s.relative(f.e,'sun').project(cam)
  assert.ok(star.x>0&&star.x<.68&&star.y>0&&star.y<.63)
  assert.ok(sun.x>-.98&&sun.x<star.x&&Math.abs(sun.y)<.64)
  for(const h of [-f.d.contact,f.s.spec.length-f.d.contact]){
   const point=f.d.n.clone().multiplyScalar(h).project(cam)
   assert.ok(point.x<0&&point.x>-.85&&Math.abs(point.y)<.9)
  }
 }
})

test('the smaller sun clears upright landers as the two bearings cross on square screens',()=>{
 for(const id of ['pl01','starship','eagle'] as const){
  const f=new Flight(),cam=new PerspectiveCamera()
  assert.ok(stageEuropa(f,id))
  const nose=f.d.n.clone().multiplyScalar(f.s.spec.length-f.d.contact)
  const feet=f.d.n.clone().multiplyScalar(-f.d.contact)
  for(const aspect of [1.05,1.1,1.15,1.2,1.23]){
   cam.aspect=aspect
   for(const time of [0,8,19]){
    f.odyssey!.since=f.time-SECOND_SUN-time
    assert.ok(europaCamera(cam,f))
    const sun=f.s.relative(f.e,'sun').project(cam),star=f.s.relative(f.e,'jupiter').project(cam)
    const pose=[id,aspect,time].join(' ')
    assert.ok(sun.y>nose.clone().project(cam).y+.02,pose)
    assert.ok(star.y<.63&&feet.clone().project(cam).y>-.8,pose)
   }
  }
 }
})

test('Ordinary Europa landings retain their normal camera and ship selection follows landing rules',()=>{
 const f=new Flight(),cam=new PerspectiveCamera()
 assert.ok(placeSurface(f,'europa',69,-53))
 assert.equal(onEuropa(f),false)
 assert.equal(europaCamera(cam,f),false)
 assert.ok(stageEuropa(f,'nuclear'))
 assert.equal(f.s.vehicle,'pl01')
 assert.ok(europaCamera(cam,f))
})

test('Dragging and zooming preserve terrain clearance without moving the lander',()=>{
 const f=new Flight()
 stageEuropa(f,'starship')
 const cam=new PerspectiveCamera(50,1.7)
 const original=f.s.p.clone()
 assert.ok(europaCamera(cam,f,true))
 const rest=cam.position.clone()
 f.odyssey!.since-=20
 assert.ok(europaCamera(cam,f,true))
 assert.ok(rest.equals(cam.position))
 assert.ok(europaCamera(cam,f))
 assert.ok(rest.distanceTo(cam.position)>1)
 for(const yaw of [-2.7,-.3,1,3.8])for(const pitch of [-1.34,.3,1.34])for(const zoom of [.49,1,3.35]){
  assert.ok(europaCamera(cam,f,false,yaw,pitch,zoom))
  const eye=cam.position.clone().add(f.s.p)
  const ground=heightAt('europa',eye.clone().normalize(),f.d.base,f.e.axes('europa'),f.time)
  assert.ok(eye.length()-ground-f.d.base>2.9)
  const ship=new Vector3().project(cam)
  assert.ok(Number.isFinite(ship.x+ship.y+ship.z))
 }
 assert.ok(original.equals(f.s.p))
 f.odyssey!.guided=false
 assert.ok(onEuropa(f))
 assert.equal(europaCamera(cam,f),false)
 f.odyssey!.guided=true
 f.navigate('launch','europa')
 assert.equal(europaCamera(cam,f),false)
 for(let i=0;i<80&&f.s.onGround;i++)f.advance(.1)
 assert.equal(onEuropa(f),false)
})
