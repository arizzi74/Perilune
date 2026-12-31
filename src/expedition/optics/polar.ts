import {B,Ephemeris} from '../../sim/world'
import {v,V,clamp,RAD} from '../../sim/math'
import type {Flight} from '../../sim/flight'

// Approximate dipole obliquities and emitting shells, not a reconstruction
// of an observed epoch. The meridians, widths and false colors are illustrative.
// Height in km above the reference spheroid, half-width is a radiance scale.
export const poles={
 jupiter:{tilt:9.6,azimuth:158,oval:15.7,height:350,width:135,band:'UV',title:'Satellite footprints'},
 saturn:{tilt:.01,azimuth:74,oval:15.1,height:1100,width:345,band:'UV',title:'Polar arcs'},
 uranus:{tilt:59,azimuth:128,oval:19,height:900,width:340,band:'UV',title:'Offset polar spots'},
 neptune:{tilt:47,azimuth:39,oval:20,height:880,width:330,band:'IR',title:'Midlatitude emission'}
} as const
export type PolarId=keyof typeof poles
export const polarTarget=(key:string):key is PolarId=>Object.hasOwn(poles,key)
export const footprintIds=['io','europa','ganymede','callisto'] as const
export function magneticFrame(id:PolarId){
 const {tilt,azimuth}=poles[id],a=tilt*RAD,b=azimuth*RAD
 return {
  axis:v(Math.sin(a)*Math.cos(b),Math.cos(a),Math.sin(a)*Math.sin(b)),
  meridian:v(Math.cos(a)*Math.cos(b),-Math.sin(a),Math.cos(a)*Math.sin(b)),
  east:v(-Math.sin(b),0,Math.cos(b))
 }
}
const jovian=magneticFrame('jupiter')
const rJ=B.jupiter.r
const flatten=rJ/B.jupiter.b
// r = L sin²(theta) along a centered dipole, with theta measured from its
// axis. Refine both intersections against the oblate UV shell. Ignore
// propagation delay, field distortion, current sheet and magnetic lead.
export function jovianFootprints(e:Ephemeris){
 const {axis}=jovian,{x,y,z}=e.axes('jupiter')
 const center=e.get('jupiter').p
 return footprintIds.map(id=>{
  const offset=e.get(id).p.clone().sub(center)
  const d=offset.length()/rJ
  const p=v(offset.dot(x),offset.dot(y),offset.dot(z)).normalize()
  const u=p.dot(axis),L=d/(1-u*u)
  const line=p.addScaledVector(axis,-u).normalize()
  const at=(sign:number)=>{
   let r=1
   const n=v()
   for(let i=0;i<5;i++){
    const a=clamp(r/L,0,1)
    n.copy(line).multiplyScalar(Math.sqrt(a)).addScaledVector(axis,sign*Math.sqrt(1-a))
    r=1/Math.sqrt(1+n.y*n.y*(flatten*flatten-1))+poles.jupiter.height*1000/rJ
   }
   return n.multiplyScalar(r)
  }
  return {id,L,north:at(1),south:at(-1)}
 })
}

type Clock=Pick<Flight,'e'|'time'|'startCount'>
export class PolarCamera{
 readonly frame
 south=false
 selection=-1
 // A private ephemeris for the time-lapse. Neither its orbital samples nor
 // a camera speed change can affect the pilot's orbit or mission clock.
 private prediction?:Ephemeris
 private origin?:{t:number,weather:number,flight:number}
 time=0
 footprints:ReturnType<typeof jovianFootprints>=[]
 constructor(public readonly id:PolarId){this.frame=magneticFrame(id)}
 update(f:Clock,weather:number){
  const origin=this.origin
  const stamp=origin?origin.t+(weather-origin.weather):f.time
  if(!origin||origin.flight!==f.startCount||stamp<this.time-1e-6||stamp-this.time>86400){
   this.origin={t:f.time,weather,flight:f.startCount}
   this.prediction=undefined
   this.time=f.time
  }else this.time=Math.max(this.time,stamp)
  if(this.id!=='jupiter')return
  let e=f.e
  if(this.time>f.time+.0001){
   if(!this.prediction){
    this.prediction=new Ephemeris()
    this.prediction.restore(f.e.snapshot())
   }
   e=this.prediction
   e.at(this.time)
  }
  this.footprints=jovianFootprints(e)
 }
 get pointing(){
  const p=poles[this.id]
  const oblique=this.id==='jupiter'?30:this.id==='saturn'?23:13
  return {lon:p.azimuth*RAD+(this.south?Math.PI:0),lat:(this.south?-1:1)*(90-p.tilt-oblique)*RAD}
 }
 get focus(){return this.footprints[this.selection]}
 // Project a real point on the moving emission layer into the same
 // perspective volume as the planet. Reject spots behind the limb.
 marker(eye:V,right:V,up:V,look:V,halfW:number,halfH:number){
  if(!this.focus)return
  const p=this.south?this.focus.south:this.focus.north
  const q=p.clone().sub(eye)
  const z=look.dot(q)
  if(z<=0)return
  const x=right.dot(q)/(halfW*z),y=up.dot(q)/(halfH*z)
  if(Math.abs(x)>1||Math.abs(y)>1)return
  const a=eye.clone();a.y*=flatten;q.y*=flatten
  const t=clamp(-a.dot(q)/q.lengthSq(),0,1)
  if(a.addScaledVector(q,t).lengthSq()<1)return
  return {x:(x+1)*.5,y:(1-y)*.5}
 }
}
