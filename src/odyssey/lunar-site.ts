import {RAD,v,type V} from '../sim/math'
import {relief,type Axes} from '../sim/terrain'
import {B} from '../sim/world'
import type {Flight} from '../sim/flight'

// Selenographic coordinates in the simulation's rotating lunar frame. The
// landing patch is clear of the long morning shadow and the ejecta apron.
export const LUNAR_SITE={
 lat:-78.136,lon:45.57,epoch:0,
 monolithLat:-78.1347536571,monolithLon:45.5576091228,
 height:52,width:21.8,depth:4.7,surveyRadius:20
} as const

const lat=LUNAR_SITE.monolithLat*RAD,lon=LUNAR_SITE.monolithLon*RAD
const normal=v(Math.cos(lat)*Math.cos(lon),Math.sin(lat),Math.cos(lat)*Math.sin(lon))
const east=v(-Math.sin(lon),0,Math.cos(lon))
const south=v(Math.sin(lat)*Math.cos(lon),-Math.cos(lat),Math.sin(lat)*Math.sin(lon))
const bearing=42*RAD
const face=east.clone().multiplyScalar(Math.sin(bearing)).addScaledVector(south,Math.cos(bearing))
export const LUNAR_ECLIPSE={x:-1.29,y:9.2,z:LUNAR_SITE.depth*.5+3.94} as const

// EVA markers target an eye point one metre above the selected floor.
// Aim at the apparition itself, keeping its centre in a narrow portrait view.
export function lunarFocusOffset(side:1|-1=1,yaw=bearing){
 const {x,y,z}=LUNAR_ECLIPSE
 return v(x,y-1,z*side).applyAxisAngle(v(0,1),yaw)
}
function fromMoon(n:V,a:Axes){
 return a.x.clone().multiplyScalar(n.x).addScaledVector(a.y,n.y).addScaledVector(a.z,n.z)
}

// Distance measured along the crust. A tangent projection alone would put
// a duplicate monument directly underneath an observer at the antipode.
export function lunarDistance(f:Flight){
 if(f.d.id!=='moon')return Infinity
 const chord=fromMoon(normal,f.e.axes('moon')).distanceTo(f.d.n)
 return 2*B.moon.r*Math.asin(Math.min(1,.5*chord))
}

// Ship-relative metres in the inertial display frame. The LOLA raster may
// arrive after scene setup, so its contribution must not be cached here.
export function lunarTarget(f:Flight){
 if(f.d.id!=='moon')return
 const r=B.moon.r
 const elevation=relief('moon',r*normal.x,r*normal.y,r*normal.z)
 return fromMoon(normal,f.e.axes('moon')).multiplyScalar(r+elevation).sub(f.s.p)
}

// In the landing frame +x is east and +z is south. The suit can walk
// round the slab, so use its actual offset at the instant of the pulse.
export function rearOfMonolith(f:Flight,offset?:Pick<V,'x'|'z'>){
 if(f.d.id!=='moon')return false
 const direction=fromMoon(face,f.e.axes('moon'))
 if(offset)return offset.x*direction.dot(f.d.east)-offset.z*direction.dot(f.d.north)<0
 return lunarTarget(f)!.dot(direction)>0
}

// In the local mesh the grid itself is projected on the reference sphere.
// Always sample its exact rendered triangle for the final contact height.
export function lunarFootprint(axes:Axes){
 const distance=B.moon.r*normal.distanceTo(axes.y)
 if(distance>28000)return
 return {
  x:B.moon.r*normal.dot(axes.x),z:B.moon.r*normal.dot(axes.z),
  yaw:Math.atan2(face.dot(axes.x),face.dot(axes.z)),distance
 }
}
