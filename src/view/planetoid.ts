import {climates,terrainSeed} from '../sim/climates'
import * as T from 'three'
import {Id,B,isAdded} from '../sim/world'
import {candidate,isSurveyPlanet,surveyTemperatures} from '../sim/survey'
import {shapeHeight} from '../sim/terrain'
import {knownPlanet,galaxyPlanets} from '../expedition/galaxy/registry'

export function geology(id:Id){
 const water=candidate(id)
 const world=knownPlanet(id)?galaxyPlanets.get(id):undefined
 const cls=id==='mars'?1:id==='venus'?2:id==='titan'?3:id==='pluto'?4:id==='triton'?5:id==='cancrie'||world?.kind==='volcanic'?6:water?7:0
 const ice=isAdded(id)&&['enceladus','rhea','tethys','dione','ariel','miranda','titania','mimas','charon','eris','haumea','hiiaka'].includes(id)
 const brightness=world?.kind==='ice'?1.26:world?.kind==='iron'?.85:id==='enceladus'?1.66:ice?1.34:id==='vesta'?1.6:id==='iapetus'?.99:id==='ceres'?.82:1
 const temperature=isSurveyPlanet(id)?surveyTemperatures[id]:0
 const c=water?climates[id]:null
 return {cls,params:new T.Vector4(terrainSeed(id),brightness,c?.ice??.12,temperature),
  coast:c?new T.Vector4(c.sunX,c.sunZ,c.sea,c.cloud):new T.Vector4()}
}

// Build a body-fixed mesh, using the same continuous radial field as the
// altimeter. Reuse a few recently visited meshes to bound mobile GPU memory.
export class SmallBodies{
 private loaded=new Map<Id,T.BufferGeometry>()
 acquire(id:Id){
  let geometry=this.loaded.get(id)
  if(geometry){this.loaded.delete(id);this.loaded.set(id,geometry);return geometry}
  geometry=new T.SphereGeometry(1,192,112)
  const pos=geometry.getAttribute('position')
  for(let i=0;i<pos.count;i++){
   const x=pos.getX(i),y=pos.getY(i),z=pos.getZ(i)
   const k=1+shapeHeight(id,x,y,z)/B[id].r
   pos.setXYZ(i,k*x,k*y,k*z)
  }
  geometry.computeVertexNormals()
  const normal=geometry.getAttribute('normal')
  // Smooth the longitude wrap and the degenerate triangles at both poles.
  for(let j=0;j<=112;j++){
   const a=j*193,b=a+192
   const k=new T.Vector3().fromBufferAttribute(normal,a).add(new T.Vector3().fromBufferAttribute(normal,b)).normalize()
   normal.setXYZ(a,k.x,k.y,k.z);normal.setXYZ(b,k.x,k.y,k.z)
   if(j===0||j===112)for(let i=a;i<=b;i++)normal.setXYZ(i,k.x,k.y,k.z)
  }
  this.loaded.set(id,geometry)
  return geometry
 }
 evict(visible:Set<Id>,drop:(id:Id)=>void){
  for(const [id,geometry] of this.loaded){
   if(this.loaded.size<=4)return
   if(visible.has(id))continue
   this.loaded.delete(id);drop(id);geometry.dispose()
  }
 }
}
