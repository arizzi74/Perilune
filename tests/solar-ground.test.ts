import test from 'node:test'
import assert from 'node:assert/strict'
import {Flight} from '../src/sim/flight'
import {B,addedIds,integratedIds,frontierIds,solid} from '../src/sim/world'
import {candidates} from '../src/sim/survey'
import {v,cross,tangent} from '../src/sim/math'
import {instruments} from '../src/sim/telemetry'
import {irregular,relief,titanLake} from '../src/sim/terrain'
import {groundProfile,patchAxis,patchSampler,surfaceLight} from '../src/view/ground-profile'

test('Ground materials stay independent of destination order',()=>{
 for(const [i,id] of integratedIds.entries())assert.equal(groundProfile(id).kind,i)
 for(const [i,id] of frontierIds.entries())assert.equal(groundProfile(id).kind,i+11)
 for(const id of [...addedIds,...candidates]){
  if(!solid(id)){
   assert.equal(surfaceLight(id),undefined,id)
   continue
  }
  const {kind,fog}=groundProfile(id)
  assert.ok(kind>=20,id)
  assert.equal(fog>0,B[id].atmos>0,id)
  assert.ok(surfaceLight(id),id)
 }
 const distinctive=['venus','mars','titan','pluto','triton','psyche','enceladus','phobos',
  'trappiste','trappistg','proximab','cancrie'] as const
 assert.equal(new Set(distinctive.map(id=>groundProfile(id).kind)).size,distinctive.length)
})

test('Every solid body has a bounded terrain grid matching radar from the equator to the pole',()=>{
 for(const id of addedIds.filter(solid)){
  const b=B[id]
  for(const n of [v(1,0,0),v(0,1,0),v(.7,-.6,.41).normalize()]){
   const x=tangent(v(0,0,1),n),z=cross(x,n)
   const base=b.r/Math.sqrt(1+n.y*n.y*((b.r/b.b)**2-1))
   const expected=relief(id,n.x*base,n.y*base,n.z*base)
   const sample=patchSampler(id,{x,y:n,z})
   assert.ok(Math.abs(sample(0,0).height-expected)<1e-6,id)
   for(let level=0;level<4;level++){
    const {edge,axis}=patchAxis(b.r,level)
    assert.ok(edge<b.r/Math.SQRT2&&axis(-.3)<axis(0)&&axis(0)<axis(.3),id)
    for(const a of [-1,.6,1])for(const c of [-1,.4,1]){
     const dx=axis(a),dz=axis(c)
     const {height,datum}=sample(dx,dz)
     assert.ok(Number.isFinite(height+datum),id)
     if(irregular(id)&&Math.hypot(dx,dz)<edge){
      assert.ok(Math.abs(Math.hypot(dx,dz,base+height)-b.r-datum)<1e-6,id)
     }
    }
   }
  }
 }
})

test('Titan shorelines use one datum for local relief, lake shading and float contact',()=>{
 const f=new Flight('titan'),axes=f.e.axes('titan'),r=B.titan.r
 let polar=0,equator=0
 for(const y of [0,.9]){
  for(let i=0;i<80;i++){
   const q=Math.sqrt(1-y*y)
   const x=q*Math.cos(i*.51),z=q*Math.sin(i*.51)
   const wet=titanLake(x*r,y*r,z*r)
   const h=relief('titan',x*r,y*r,z*r)
   assert.equal(h===0,wet)
   if(wet){if(y)polar++;else equator++}
   f.s.p.copy(axes.x).multiplyScalar(x).addScaledVector(axes.y,y).addScaledVector(axes.z,z).setLength(r+h+17)
   const d=instruments(f.s,f.e)
   assert.equal(d.water,wet)
   assert.ok(Math.abs(d.ground-h)<1e-6)
  }
 }
 assert.ok(polar>equator&&equator<20)
})
