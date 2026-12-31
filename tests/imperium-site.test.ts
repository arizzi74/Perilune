import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import {imperiumById} from '../src/imperium/worlds'
import {signature} from '../src/imperium/orbits'
import {Site} from '../src/view/imperium/site'
import {portWeather} from '../src/view/imperium/weather'
import {ImperiumSite} from '../src/view/imperium'
import {Forms} from '../src/view/imperium/forms'
import {bakeOcclusion} from '../src/view/imperium/occlusion'

test('The port roof map and the terrain light map use the same local metres',()=>{
 const forms=new Forms()
 forms.block(0x888888,-172,-16,-541,120,316,110)
 const mesh=new T.Mesh(forms.geometry(1),new T.MeshStandardMaterial())
 const light=new Uint8Array(1024*1024)
 const roof=bakeOcclusion([mesh],light)
 assert.equal(roof(-172,-541),300)
 assert.equal(roof(223,-440),-Infinity)
 const u=Math.round(1024*.45+(-172+300*1.84)/4)
 const v=Math.round(1024*.72+(-541-300*1.84)/4)
 assert.equal(light[v*1024+u],75)
 assert.equal(light[0],0)
 mesh.geometry.dispose();mesh.material.dispose()
})

test('Arrakeen, Vernii and Wallach IX keep the runway clear and animate independently of the simulation step',()=>{
 for(const id of ['arrakis','ix','wallach']){
  const site=new ImperiumSite(imperiumById.get(id)!)
  try{
   assert.equal(site.sunDepth.length,1024*1024)
   assert.ok(site.sunDepth.some(d=>d>42))
   assert.ok(site.landmark.z< -142)
   for(let z=0;z<3610;z+=50){
    for(let x=-214;x<=214;x+=17)assert.equal(site.heightAt(x,z),-Infinity)
   }
   for(const name of ['stone','alloy','rock','trees','Thermal pools']){
    const mesh=site.group.getObjectByName(name)
    if(!(mesh instanceof T.Mesh))continue
    const p=mesh.geometry.attributes.position
    for(let i=0;i<p.count;i++){
     if(p.getY(i)<1)continue
     const x=p.getX(i),z=p.getZ(i)
     if(x*x+z*z<142**2||z>=0&&Math.abs(x)<220)assert.fail(id+' has a blocked flight corridor')
    }
   }
   const eye=new T.Vector3(0,40,317)
   const craft=site.group.getObjectByName(id==='wallach'?'Quarry courier':'Cargo lighter')!
   site.update(2,eye,false)
   site.group.updateMatrixWorld(true)
   const start=craft.matrixWorld.clone()
   site.update(26,eye,false)
   site.group.updateMatrixWorld(true)
   assert.ok(!start.equals(craft.matrixWorld))
   site.update(2,eye,true)
   site.group.updateMatrixWorld(true)
   assert.ok(start.equals(craft.matrixWorld))
  }finally{site.dispose()}
  assert.equal(site.group.children.length,0)
 }
})

test('Local precipitation respects pause, reduced motion and the mobile budget',()=>{
 const world=imperiumById.get('salusa')!
 const site=new Site(world)
 const reduced={matches:false}
 Object.defineProperty(site,'reduced',{value:reduced})
 portWeather(site)
 const rain=site.group.getObjectByName('Driving rain') as T.InstancedMesh<T.PlaneGeometry,T.MeshBasicMaterial>
 const glow=site.group.getObjectByName('Cloud discharge') as T.InstancedMesh
 const mist=site.group.getObjectByName('Valley mist') as T.InstancedMesh
 const flash=11.09+1.42-signature(world.id)*5
 const eye=new T.Vector3(7,29,148)
 let cleaned=0
 rain.material.map!.addEventListener('dispose',()=>cleaned++)
 rain.geometry.addEventListener('dispose',()=>cleaned++)
 rain.material.addEventListener('dispose',()=>cleaned++)
 rain.addEventListener('dispose',()=>cleaned++)
 try{
  site.update(flash,eye,false)
  const count=rain.count
  assert.ok(glow.visible&&rain.visible&&mist.visible)
  assert.ok(count>0)
  const version=rain.instanceMatrix.version
  const centre=new T.Vector3().fromArray(rain.instanceMatrix.array,12)
  site.update(flash,eye,false)
  assert.equal(rain.instanceMatrix.version,version)
  site.update(flash,eye.clone().addScalar(.0001),false)
  assert.ok(rain.instanceMatrix.version>version)
  // Reorient for the camera, retaining the positions in the world frame.
  assert.ok(centre.distanceTo(new T.Vector3().fromArray(rain.instanceMatrix.array,12))<1e-4)
  site.update(flash,eye,true)
  assert.ok(rain.count>0&&rain.count<count*.5)
  site.update(flash+1,eye,false)
  assert.equal(glow.visible,false)
  const day=rain.material.color.r
  site.update(flash+1,eye,false,0)
  assert.ok(rain.material.color.r<day*.2)
  reduced.matches=true
  site.update(flash,eye,false)
  assert.equal(glow.visible,false)
  assert.equal(rain.visible,false)
  const frozen=mist.instanceMatrix.version
  site.update(flash+1,eye,false)
  assert.equal(mist.instanceMatrix.version,frozen)
  reduced.matches=false
  site.update(flash,eye,false)
  assert.ok(rain.visible)
  assert.equal(rain.count,count)
  assert.ok(centre.equals(new T.Vector3().fromArray(rain.instanceMatrix.array,12)))
 }finally{site.dispose()}
 assert.equal(cleaned,4)
})

test('Surface weather follows atmosphere and height above the ground',()=>{
 for(const [id,name] of [['arrakis','Airborne spice'],['lankiveil','Snow flurries'],['caladan','Valley mist']]){
  const world=imperiumById.get(id)!
  const site=new Site(world)
  try{
   portWeather(site)
   const weather=site.group.getObjectByName(name) as T.InstancedMesh
   site.update(3,new T.Vector3(0,12,100),false)
   assert.ok(weather.visible)
   if(id==='arrakis'){
    const banks=site.group.getObjectByName('Blowing sand') as T.InstancedMesh
    const hot=banks.count
    site.update(3,new T.Vector3(0,12,100),false,0)
    assert.ok(banks.count<hot)
   }
   site.update(3,new T.Vector3(0,320,100),false)
   assert.equal(weather.visible,id!=='arrakis')
  }finally{site.dispose()}
  const dry=new Site({...world,pressure:0})
  portWeather(dry)
  assert.equal(dry.group.children.length,0)
  dry.dispose()
 }
})

test('Sun projection rotates with local time and fades at the horizon without changing collision',()=>{
 function sample(x:number,y:number,receiver=80){
  const sun=new T.Vector3(x,y,0).normalize()
  const site=new Site(imperiumById.get('ix')!,sun)
  try{
   site.stone.block(0xeeeeee,0,0,-420,96,100,96)
   site.stone.block(0xeeeeee,receiver,0,-420,24,20,24)
   site.bake()
   const mesh=site.group.getObjectByName('stone') as T.Mesh
   const samples=mesh.geometry.getAttribute('color')
   const corners=[]
   for(let i=40;i<44;i++)corners.push(samples.getX(i))
   const slope=site.sunSlope.x
   const u=Math.round(1024*.45+100*slope/4)
   const v=Math.round(1024*.72-420/4)
   assert.equal(site.heightAt(0,-420),100)
   assert.equal(site.heightAt(receiver,-420),20)
   return {slope,depth:site.sunDepth[v*1024+u],lit:Math.min(...corners)}
  }finally{site.dispose()}
 }
 const east=sample(1,1),west=sample(-1,1)
 assert.equal(east.slope,-1)
 assert.equal(west.slope,1)
 assert.equal(east.depth,25)
 assert.equal(west.depth,25)
 assert.ok(west.lit<east.lit*.4)
 const grazing=sample(-1,.16,500),dawn=sample(-1,.045,560),night=sample(-1,-.01,560)
 assert.ok(Math.abs(grazing.slope-6.25)<1e-6)
 assert.equal(dawn.slope,7)
 assert.ok(grazing.lit<dawn.lit&&dawn.lit<night.lit)
 assert.equal(night.depth,0)
 assert.equal(night.slope,0)
 const noon=sample(0,1)
 assert.equal(noon.depth,25)
 assert.equal(Math.abs(noon.slope),0)
})
