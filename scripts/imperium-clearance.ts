// Run from the repository root with npx tsx scripts/imperium-clearance.ts
// To isolate a flight, append --ship lighter --site palace --flight launch.
// No browser or rendered screenshots are needed. The real port geometry,
// vehicle mechanisms, guidance computer and camera run at fixed intervals.
import assert from 'node:assert/strict'
import {parseArgs} from 'node:util'
import * as T from 'three'
import {MeshBVH} from 'three-mesh-bvh'
import {Flight} from '../src/sim/flight'
import {duneVehicles,type DuneVehicle} from '../src/sim/vehicles'
import {districts,nearestDistrict,type District} from '../src/imperium/districts'
import {worldOf} from '../src/imperium/orbits'
import {stagePort,siteEye,type PortFlight} from '../src/imperium/approach'
import {imperialCamera} from '../src/imperium/camera'
import {groundHeight,padRadius} from '../src/imperium/terrain'
import {ImperiumSite} from '../src/view/imperium'
import {ImperialVessel} from '../src/view/imperium/vessel'
import {Rig} from '../src/view/rig'

const profiles=['auto','manual','forward','dive','launch','lift','transfer'] as const
type Profile=typeof profiles[number]
const {values}=parseArgs({options:{
 ship:{type:'string'},site:{type:'string'},flight:{type:'string'},help:{type:'boolean'}
}})
if(values.help){
 console.log('npx tsx scripts/imperium-clearance.ts [--ship '+duneVehicles.join('|')+'] [--site '+
  districts.map(d=>d.id).join('|')+'] [--flight '+profiles.join('|')+']')
 process.exit(0)
}
function choose<T extends string>(list:readonly T[],value?:string){
 const selected=list.filter(item=>value===undefined||value===item)
 assert.ok(selected.length,'Expected one of '+list.join(', '))
 return selected
}
const ships=choose(duneVehicles,values.ship)
const zones=choose(districts.map(d=>d.id),values.site)
const flights=choose(profiles,values.flight)
const dt=.1,zero=new T.Vector3(),world=worldOf('arrakis')

// Trees use crossed cards. A ray through a transparent corner of one of
// those cards does not block the camera. Sample its bilinear alpha mask.
function opaque(material:T.MeshStandardMaterial,hit:T.Intersection){
 const map=material.map
 if(!hit.uv||!(map instanceof T.DataTexture))return true
 const uv=map.transformUv(hit.uv.clone())
 const {width,height,data}=map.image
 if(!data)return true
 const x=uv.x*width-.5,y=uv.y*height-.5,i=Math.floor(x),j=Math.floor(y)
 const alpha=(u:number,v:number)=>{
  const column=T.MathUtils.clamp(u,0,width-1),row=T.MathUtils.clamp(v,0,height-1)
  return data[(row*width+column)*4+3]/255
 }
 const row=(v:number)=>T.MathUtils.lerp(alpha(i,v),alpha(i+1,v),x-i)
 return T.MathUtils.lerp(row(j),row(j+1),y-j)>=material.alphaTest
}
// Match ImperialLanding's choice of local frame. Both the district offset
// and planetary curvature matter, especially for the two outer pads.
function build(district:District){
 const site=new ImperiumSite(world,undefined,district.id)
 site.group.updateMatrixWorld(true)
 const inverse=site.group.matrixWorld.clone().invert()
 const obstructions=site.group.children.flatMap(mesh=>{
  if(!(mesh instanceof T.Mesh)||!mesh.receiveShadow)return []
  const mask=mesh.material instanceof T.MeshStandardMaterial&&mesh.material.alphaTest>0?mesh.material:undefined
  return [{name:mesh.name,bvh:new MeshBVH(mesh.geometry,{indirect:true}),mask}]
 })
 assert.ok(obstructions.length,'No static geometry at '+district.name)
 return {site,inverse,obstructions}
}
const terrain=new Map(districts.map(d=>[d.x,build(d)]))
const nearest=(x:number)=>terrain.get(nearestDistrict('arrakis',x).x)!
const heightAt=(x:number,z:number)=>{
 const {site}=nearest(x)
 return site.heightAt(x-site.offset,z)
}
const lenses=['desktop','phone','cockpit','orbit','flyby','flyby-phone'].map(name=>{
 const rig=new Rig()
 const flyby=name.startsWith('flyby')
 rig.change(name==='orbit'||flyby?'orbit':name==='cockpit'?'cockpit':'chase')
 rig.trackingApproach=flyby
 rig.camera.aspect=name.endsWith('phone')?390/844:16/9
 return {name,rig}
})

// Check actual moving parts against architecture, including the ornithopter
// wing sweep. Lights and exhaust with no depth writes are not obstacles.
function vehicle(id:DuneVehicle){
 const model=new ImperialVessel(id)
 const parts:T.Mesh[]=[]
 model.group.traverse(o=>{
  if(!(o instanceof T.Mesh))return
  const materials:T.Material[]=Array.isArray(o.material)?o.material:[o.material]
  if(materials.every(m=>!m.depthWrite||m.transparent))return
  o.geometry.boundsTree??=new MeshBVH(o.geometry,{indirect:true})
  parts.push(o)
 })
 assert.ok(parts.length,'No physical hull on '+id)
 return {model,parts}
}
type Vehicle=ReturnType<typeof vehicle>

function inspect(f:Flight,p:PortFlight,ship:Vehicle,previous:T.Vector3){
 const {site,inverse,obstructions}=nearest(p.p.x)
 const center=siteEye(f.s,zero,p.frame,p.r)
 const local=center.clone().applyMatrix4(inverse)
 const old=previous.clone().applyMatrix4(inverse)
 const ray=new T.Ray()
 function clear(a:T.Vector3,b:T.Vector3,segment:string){
  const length=a.distanceTo(b)
  if(length<.001)return
  ray.origin.copy(a)
  ray.direction.subVectors(b,a).normalize()
  for(const {bvh,name,mask} of obstructions){
   const hit=mask?bvh.raycast(ray,T.DoubleSide,0,length).find(hit=>opaque(mask,hit)):
    bvh.raycastFirst(ray,T.DoubleSide,0,length)
   if(hit)throw Error(segment+' intersects '+name+' at '+hit.distance.toFixed(2)+' m')
  }
 }
 clear(old,local,'Flight path')
 previous.copy(center)

 const spec=f.s.spec
 const radius=Math.hypot(spec.length,spec.beam)*.88
 // Skids intentionally make contact with flush metal markings on the pad.
 const contact=p.range<padRadius-Math.max(spec.length*.54,spec.beam*.5)&&p.p.y<=spec.gearHeight+.2
 const sphere=new T.Sphere(local,radius)
 let posed=false
 for(const {bvh,name} of obstructions){
  if(contact||!bvh.intersectsSphere(sphere))continue
  if(!posed){
   ship.model.update(f)
   const {group}=ship.model
   group.quaternion.premultiply(p.frame.clone().invert())
   group.position.copy(center)
   group.updateMatrixWorld(true)
   posed=true
  }
  const matrix=new T.Matrix4()
  for(const part of ship.parts){
   if(!part.visible||!part.parent?.visible)continue
   matrix.multiplyMatrices(inverse,part.matrixWorld)
   if(bvh.intersectsGeometry(part.geometry,matrix)){
    throw Error((part.name||part.parent.name||ship.model.id)+' intersects '+name)
   }
  }
 }

 // The camera can be behind a parapet even when both endpoints clear it.
 for(const {name,rig} of lenses){
  assert.ok(imperialCamera(rig,f,dt))
  const eye=siteEye(f.s,rig.camera.position,p.frame,p.r).applyMatrix4(inverse)
  assert.ok(eye.y>groundHeight(eye.x+site.offset,eye.z,world),name+' camera below terrain')
  clear(eye,local,name+' sight line')
 }
}

function fly(ship:Vehicle,d:District,profile:Profile){
 const id=ship.model.id
 const f=new Flight('earth',id)
 stagePort(f,'arrakis',id,'day',d.id)
 const p=f.port!
 p.heightAt=heightAt
 const previous=siteEye(f.s,zero,p.frame,p.r)
 const departing=profile==='launch'||profile==='lift'||profile==='transfer'
 let launched=false,elapsed=0,excursion=0
 if(profile==='auto'||departing)p.guide()
 else{
  f.setThrottle(1)
  if(profile==='manual'||profile==='dive')f.axes.x=-1
 }
 try{
  for(let n=0;n<1800;n++){
   if(departing&&!launched&&p.landed){
    elapsed=0
    launched=true
    if(profile==='transfer'){
     const destination=d.id==='shield'?'ruins':d.id==='ruins'?'palace':'shield'
     assert.ok(p.transfer(destination))
     p.write(f.s,f.e)
    }else if(profile==='lift')p.liftoff()
    else f.setThrottle(1)
   }
   if(profile==='lift'&&launched&&elapsed===80)f.setThrottle(1)
   // Hold forward thrust and descend together, brake over the pad and
   // keep descending by hand. The other passes deliberately overshoot.
   if(profile==='manual'&&elapsed===202)f.setThrottle(0)
   if(profile==='forward'&&elapsed===240||profile==='dive'&&elapsed===260||
      launched&&profile==='launch'&&elapsed===130||launched&&profile==='lift'&&elapsed===210){
    f.setThrottle(0);f.axes.setScalar(0);p.guide()
   }
   const before=p.p.clone()
   f.advance(dt)
   elapsed++
   if(launched)excursion=Math.max(excursion,Math.hypot(p.p.x-d.x,p.p.z))
   assert.ok(f.port===p&&!f.s.destroyed,f.s.destroyed||'Left the port')
   assert.ok(Number.isFinite(p.p.length()+p.u.length()+f.s.prop),'Invalid telemetry')
   const drift=before.addScaledVector(p.u,dt).distanceTo(p.p)
   assert.ok(drift<1.3,'Unexpected position correction of '+drift.toFixed(2)+' m')
   inspect(f,p,ship,previous)
   if(p.landed&&(!departing||launched)){
    if(departing)assert.ok(excursion>padRadius,'Never cleared the original pad')
    assert.ok(p.range<padRadius&&p.touchdown<4,'Touchdown outside pad or too hard')
    assert.ok(Math.abs(p.p.y-f.s.spec.gearHeight)<.02)
    return
   }
  }
  throw Error('No touchdown within 180 seconds')
 }catch(error){
  const at=p.p.toArray().map(n=>n.toFixed(1)).join(', ')
  throw Error((error as Error).message+' at '+(elapsed*dt).toFixed(1)+' s, position ('+at+')')
 }
}

let passed=0,failed=0
for(const id of ships){
 const ship=vehicle(id)
 for(const d of districts)if(zones.includes(d.id)){
  for(const profile of flights){
   try{
    fly(ship,d,profile)
    passed++
   }catch(error){
    failed++
    console.error(id,d.id,profile,(error as Error).message)
   }
  }
 }
}
for(const {site} of terrain.values())site.dispose()
console.log('Arrakis clearance',passed,'passed,',failed,'failed')
if(failed)process.exitCode=1
