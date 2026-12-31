import assert from 'node:assert/strict'
import {test} from 'node:test'
import {linerOuterProfile,linerSweep} from '../src/sim/heighliner'
import {v} from '../src/sim/math'
import {forgeHull} from '../src/view/heighliner-art/hull'

function shellRadius(z:number){
 const station=Math.abs(z)
 for(let i=1;i<linerOuterProfile.length;i++){
  const [end,outer]=linerOuterProfile[i],[start,inner]=linerOuterProfile[i-1]
  if(station<=end)return inner+(outer-inner)*(station-start)/(end-start)
 }
 return -Infinity
}

test('the tapered collision profile contains every outer hull triangle',()=>{
 const geometry=forgeHull(),points=geometry.getAttribute('position'),indices=geometry.getIndex()!
 let overshoot=-Infinity
 const check=(x:number,y:number,r:number)=>{
  overshoot=Math.max(overshoot,Math.hypot(x,y)-r)
 }
 for(let i=0;i<points.count;i++){
  check(points.getX(i),points.getY(i),shellRadius(points.getZ(i)))
 }
 // The envelope can dip between vertices. Clip every triangle edge at
 // each profile station. Between stations both the radius bound and each
 // edge are linear, and the disk at a fixed station is convex.
 for(let i=0;i<indices.count;i+=3)for(let j=0;j<3;j++){
  const a=indices.getX(i+j),b=indices.getX(i+(j+1)%3)
  const za=points.getZ(a),zb=points.getZ(b)
  if(za===zb)continue
  const xa=points.getX(a),ya=points.getY(a),dx=points.getX(b)-xa,dy=points.getY(b)-ya
  for(const [z,r] of linerOuterProfile)for(const side of [-1,1]){
   const t=(z*side-za)/(zb-za)
   if(t>0&&t<1)check(xa+t*dx,ya+t*dy,r)
  }
 }
 assert.ok(overshoot<=.001,`The mesh exceeds the collision profile by ${overshoot} m`)
})

test('oblique flights miss the tapered lip or hit it according to the entire sweep',()=>{
 for(const side of [-1,1]){
  const local=(x:number,y:number,z:number)=>v(x,y,z*side)
  assert.equal(linerSweep(local(6000,0,12300),local(6000,0,11500),15),'clear')
  assert.equal(linerSweep(local(6500,500,11870),local(6000,-500,11700),15),'clear')
  assert.equal(linerSweep(local(6100,0,12200),local(4900,0,11650),20),'wall')
  assert.equal(linerSweep(local(5700,-710,11686),local(5500,1430,11800),0),'wall')
  assert.equal(linerSweep(local(5700,-710,11686),local(5700,-710,11686),0),'clear')
  assert.equal(linerSweep(local(5500,1430,11800),local(5500,1430,11800),0),'clear')
  assert.equal(linerSweep(local(250,-360,-13300),local(480,600,15700),100),'pass')
 }
})

test('a ship pad can touch the sloping mouth before its center enters the axial slab',()=>{
 const z=11970,r=shellRadius(z),pad=60
 const slope=(shellRadius(12000)-shellRadius(11925))/75
 const normal=Math.hypot(1,slope)
 const center=v(r+(pad-.01)/normal,0,z-(pad-.01)*slope/normal)
 assert.ok(center.z>12000)
 assert.equal(linerSweep(center,center,0),'clear')
 assert.equal(linerSweep(center,center,pad),'wall')
 center.x+=10
 assert.equal(linerSweep(center,center,pad),'clear')
})
