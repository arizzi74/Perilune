import assert from 'node:assert/strict'
import test from 'node:test'
import {mapOffset,pointJump,randomMapJump,validMapJump} from '../src/sim/map-jump'
import {v,cross,seeded,tangent} from '../src/sim/math'
import {B,circular,destinations,Ephemeris,limits} from '../src/sim/world'
import {JUNCTION} from '../src/sim/warp'
import {Flight} from '../src/sim/flight'

test('A tap on a rotated, tilted map selects the exact orbital-plane coordinates',()=>{
 const normal=v(.7,.12,-.9).normalize()
 const p=tangent(v(0,1),normal).multiplyScalar(B.earth.r+420000)
 for(const yaw of [-3,.02,.128,2,6]){
  for(const tilt of [-1.46,-.6,0,.2,1.46]){
   const right=tangent(v(0,0,1),normal).applyAxisAngle(normal,yaw)
   const up=cross(normal,right).applyAxisAngle(right,tilt)
   const offset=mapOffset(p.dot(right),p.dot(up),right,up,cross(right,up),normal)
   const point=pointJump('earth',offset,normal)
   assert.ok(p.distanceTo(point.p)<1e-6)
   assert.ok(cross(point.p,point.u).normalize().distanceTo(normal)<1e-9)
   assert.ok(validMapJump(point,new Ephemeris(),JUNCTION))
  }
 }
})

test('Random jump points vary in orbital phase, plane and altitude on every body',()=>{
 const e=new Ephemeris(),rand=seeded(4073)
 for(const id of destinations){
  const b=B[id],range=limits(id)
  let high=0,low=Infinity,forward=0,reverse=0
  for(let i=0;i<80;i++){
   const j=randomMapJump(id,e,JUNCTION,rand)
   assert.ok(j,id)
   assert.ok(validMapJump(j,e,JUNCTION),id)
   const r=j.p.length()
   assert.ok(r>=b.r+range.min*1000&&r<=b.r+range.max*1000,id)
   assert.ok(Math.abs(j.u.length()/circular(b,r)-1)<1e-10)
   high=Math.max(high,r);low=Math.min(low,r)
   if(cross(j.p,j.u).dot(b.pole)>0)forward++
   else reverse++
  }
  assert.ok(high>low&&forward>10&&reverse>10,id)
 }
})

test('The drive rejects unsafe bands, moving moons and non-orbital vectors',()=>{
 const e=new Ephemeris(),n=v(0,1)
 for(const h of [0,100e3,180000-1,100e6+1,NaN,Infinity]){
  assert.ok(!validMapJump(pointJump('earth',v(B.earth.r+h),n),e,JUNCTION))
 }
 const io=e.relative('io','jupiter',JUNCTION).p
 assert.ok(!validMapJump(pointJump('jupiter',io,n),e,JUNCTION))
 const j=pointJump('earth',v(B.earth.r+550000),n)
 for(const u of [v(),v(j.u.length()),v(NaN),j.u.clone().multiplyScalar(5)]){
  assert.ok(!validMapJump({...j,u},e,JUNCTION))
 }
})

test('A confirmed point is the drive arrival state in the same or another system',()=>{
 const rand=seeded(1914)
 for(const id of destinations){
  const f=new Flight('earth')
  const j=randomMapJump(id,f.e,JUNCTION,rand)!
  const p=j.p.clone(),u=j.u.clone(),fuel=f.s.prop
  f.navigate('warp',id,undefined,undefined,j)
  assert.ok(f.jump)
  // Changing an old preview must not redirect an active jump.
  j.p.negate();j.u.negate()
  for(let i=0;i<3;i++)f.advance(.5)
  assert.equal(f.s.primary,'earth')
  f.advance(JUNCTION-1.5)
  assert.equal(f.s.primary,id)
  assert.ok(f.s.p.equals(p)&&f.s.u.equals(u),id)
  for(let i=0;i<40&&f.jump;i++)f.advance(.1)
  assert.ok(!f.jump&&!f.ap&&!f.s.destroyed,id)
  assert.equal(f.s.prop,fuel)
 }
})
