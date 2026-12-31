import test from 'node:test'
import assert from 'node:assert/strict'
import {Group,Mesh,Texture} from 'three'
import {Flight} from '../src/sim/flight'
import {v} from '../src/sim/math'
import {B} from '../src/sim/world'
import {patchAxis} from '../src/view/ground-profile'
import {Field,SurfaceWeather} from '../src/expedition/surface/field'
import {SurfaceScene} from '../src/expedition/surface/scene'
import {seaSwell} from '../src/expedition/surface/swell'

test('Approach and landing retain the same terrain rings out to the skyline',()=>{
 for(const r of [B.mars.r,B.titan.r,B.enceladus.r,52000]){
  const a=patchAxis(r,1),b=patchAxis(r,0),high=patchAxis(r,2,true)
  let previous=-Infinity
  for(let i=-100;i<=100;i++){
   const u=i/100,x=a.axis(u)
   assert.ok(x>previous)
   previous=x
   assert.ok(Math.abs(x-b.axis(u))<1e-8)
   if(Math.abs(x)<6000)assert.ok(Math.abs(x-high.axis(u))<1e-8)
  }
  assert.ok(a.edge===b.edge&&Math.abs(a.axis(1)-a.edge)<1e-8)
 }
})

test('Wave groups break up across a crest without losing the underlying swell',()=>{
 // Sample one wavelength across the prevailing swell direction. A single
 // infinite crest would give identical time series at the two points.
 let a=0,b=0,cross=0
 const distance=46
 for(let i=0;i<600;i++){
  const t=i*.21
  const origin=seaSwell(0,0,0,t,.16)
  const across=seaSwell(-.36*distance,.933*distance,distance,t,.16)
  a+=origin*origin;b+=across*across;cross+=origin*across
 }
 assert.ok(Math.sqrt(a/600)>.15&&Math.sqrt(b/600)>.15)
 assert.ok(Math.abs(cross/Math.sqrt(a*b))<.5)
})

test('Parachute drift and terrain refinement preserve forest roots and street bearings',()=>{
 const f=new Flight('earth'),texture=new Texture(),field=new Field()
 const scene=new SurfaceScene(texture,field,new SurfaceWeather())
 const terrain={body:'earth' as const,localAnchor:v(B.earth.r),level:2,water:false,group:new Group(),
  localN:v(1),localE:v(0,0,1),localS:v(0,-1)}
 f.d.water=false;f.d.height=6610;f.d.horizontal=39
 scene.rebuild(f,terrain,()=>42,true,texture)
 assert.equal(scene.needsSurvey(f),false)
 assert.equal(field.sites.length,0)
 f.d.height=3280;f.d.horizontal=2.2
 assert.equal(scene.needsSurvey(f),true)
 // Re-sample the hillside with a different near-flat gradient to catch
 // rotations of a whole settlement when its terrain grid is replaced.
 const sample=(drift:number,level:number)=>{
  terrain.localAnchor.z=drift;terrain.level=level
  f.d.height=level===2?3280:level===1?892:68
  f.d.horizontal=level===2?2.2:.013
  field.clear()
  scene.rebuild(f,terrain,(x,z)=>42+.003*(level===2?x:-z),true,texture)
  const points=(name:string,attr:string,minimum:number)=>{
   const mesh=scene.group.getObjectByName(name)
   assert.ok(mesh instanceof Mesh)
   const p=mesh.geometry.getAttribute(attr)
   const positions:number[]=[]
   for(let i=0;i<p.count;i++){
    const x=p.getX(i)+drift,z=p.getZ(i)
    if(Math.hypot(x,z)>minimum)positions.push(x,z)
   }
   return positions
  }
  const village=field.sites.find(p=>p.id==='village')
  assert.ok(village)
  return {x:village.x+drift,trees:points('Wooded slopes','rooted',0),
   hamlets:points('Landforms and instruments','position',501)}
 }
 const start=sample(0,2)
 assert.ok(start.trees.length>2000&&start.hamlets.length>500)
 for(const next of [sample(5.5,1),sample(5.875,0),sample(5.75,1)]){
  assert.ok(Math.abs(next.x-start.x)<.001)
  for(const key of ['trees','hamlets'] as const){
   assert.equal(next[key].length,start[key].length)
   assert.ok(next[key].every((n,i)=>Math.abs(n-start[key][i])<.001))
  }
 }
})
