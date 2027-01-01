import {RAD,v,type V,mix,smooth,cross} from '../sim/math'
import type {Axes} from '../sim/terrain'

// The pad is fixed in the Moon's rotating map frame, on the western
// apron of a fictional spaceport. The height is the deck, in metres.
export const SELENE={lat:-.62,lon:95.35,deck:781.28,radius:1737400,hubX:200,hubZ:15} as const
const a=SELENE.lat*RAD,b=SELENE.lon*RAD,r=SELENE.radius
const normal=v(Math.cos(a)*Math.cos(b),Math.sin(a),Math.cos(a)*Math.sin(b))
const east=v(-Math.sin(b),0,Math.cos(b))
const south=v(Math.sin(a)*Math.cos(b),-Math.cos(a),Math.sin(a)*Math.sin(b))
function toWorld(n:V,axes:Axes){
 return axes.x.clone().multiplyScalar(n.x).addScaledVector(axes.y,n.y).addScaledVector(axes.z,n.z)
}
export function portFrame(axes:Axes){
 const y=toWorld(normal,axes),x=toWorld(east,axes),z=cross(x,y)
 return {x,y,z,center:y.clone().multiplyScalar(r+SELENE.deck)}
}
export function surfaceDistance(n:V){
 return normal.distanceTo(n)*r
}
export function basePosition(x:number,y:number,z:number){
 return {east:x*east.x+z*east.z,south:x*south.x+y*south.y+z*south.z}
}
export function overApron(x:number,y:number,z:number){
 if(Math.abs(x-normal.x*r)>1100||Math.abs(y-normal.y*r)>1100||Math.abs(z-normal.z*r)>1100)return false
 const p=basePosition(x,y,z)
 return (p.east-SELENE.hubX)**2+(p.south-SELENE.hubZ)**2<477**2
}
// Keep a level tangent plane in the excavated centre. A ragged rim and
// rockfall slopes transition continuously back to the original LOLA field.
export function portRelief(x:number,y:number,z:number,original:number,noise:(x:number,y:number,z:number)=>number){
 if(Math.abs(x-normal.x*r)>2600||Math.abs(y-normal.y*r)>2600||Math.abs(z-normal.z*r)>2600)return original
 const {east:u,south:w}=basePosition(x,y,z)
 const j=u-SELENE.hubX,k=w-SELENE.hubZ,d=Math.hypot(j,k)
 if(d>=2100)return original
 const h=SELENE.deck+(u*u+w*w)/(2*r)
 if(d<=452)return h
 const flutes=noise(13*j/d,7.41,13*k/d),scar=noise(u/116,11.76,w/116)
 const radius=d+58*(flutes-.5)+30*(scar-.5)
 // A low ejecta ramp falls away outside the bright lip. The inside has
 // an exposed scarp over debris fans, with a shallower graded floor.
 const talus=smooth(radius,458,589),lip=smooth(radius,548,610)
 const rubble=13*(noise(u/34,9,w/34)-.5)+6*(noise(u/11,5,w/11)-.5)
 const grooves=7*(noise(86*j/d,radius/210,86*k/d)-.5)
 const ridge=talus*20+lip*(31+21*flutes+13*scar)+7*smooth(radius,572,600)*(1-smooth(radius,616,680))
 const wall=h+ridge+smooth(radius,456,535)*(23*(scar-.5)+rubble+grooves)
 return mix(h,mix(wall,original,smooth(d,630,1510)),smooth(d,452,491))
}
