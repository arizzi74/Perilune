import {pole,v} from '../../sim/math'
import {LIGHT_YEAR} from '../../sim/catalog'
import {fromInertial} from '../galaxy/spatial'

// Approximate field centers from ESA/Hubble, with the nominal object
// distances used by NASA's Hubble Messier pages. The colorized gas and
// individual nearby stars are schematic, not reconstructed survey data.
export const clouds={
 orion:{name:'Orion Nebula',messier:'M42',ra:83.8269,dec:-5.4056,distance:1500,field:'opo9410a',tint:'#ffae9f',radius:8},
 eagle:{name:'Pillars of Creation',messier:'M16',ra:274.711,dec:-13.831,distance:7000,field:'opo9544a',tint:'#f9c373',radius:2.5},
 crab:{name:'Crab Nebula',messier:'M1',ra:83.6335,dec:22.0287,distance:6500,field:'opo9622a2',tint:'#9be4ff',radius:3}
} as const
export type CloudId=keyof typeof clouds
export const isCloud=(id:string):id is CloudId=>Object.hasOwn(clouds,id)
export const cloudIds=Object.keys(clouds) as CloudId[]
export function galacticCenter(id:CloudId){
 const {ra,dec,distance}=clouds[id]
 return fromInertial(pole(ra,dec).multiplyScalar(distance*LIGHT_YEAR))
}
export function cameraPath(id:CloudId,t:number,other:boolean){
 const target=v()
 let eye
 if(other){
  const angle=(t-.5)*Math.PI*1.6
  eye=v(3.12*Math.sin(angle),.27+.54*Math.cos(angle*.73),3.12*Math.cos(angle))
 }else{
  const deep=id!=='eagle'
  const z=deep?3.62-4.34*t:3.85-2.27*t
  const x=id==='eagle'?1.36-2.56*t:id==='crab'?-.48+.82*t:.83-1.24*t
  eye=v(x,(deep?.218:.39)*Math.cos(Math.PI*t)+.06,z)
  if(!deep)target.set(.28-.48*t,.135*(t-.5),0)
 }
 return {eye,target}
}

// Orthonormal frame at the field center. The image plane puts north up
// and increasing right ascension to the left when viewed from Sol.
export function cloudAxes(id:CloudId){
 const {ra,dec}=clouds[id]
 const z=pole(ra,dec).negate()
 const x=v(0,1,0).cross(z).normalize(),y=z.clone().cross(x)
 return {x,y,z}
}

export type CloudLens={yaw:number,pitch:number,other:boolean,offset?:ReturnType<typeof v>}
export function flightCamera(id:CloudId,t:number,lens:CloudLens){
 const {eye,target}=cameraPath(id,t,lens.other)
 const face=target.sub(eye).normalize()
 const yaw=lens.yaw+Math.atan2(face.x,-face.z)
 const pitch=Math.asin(face.y)+lens.pitch
 const right=v(Math.cos(yaw),0,Math.sin(yaw))
 const forward=v(Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),-Math.cos(yaw)*Math.cos(pitch))
 if(lens.offset)eye.add(lens.offset)
 return {eye,forward,right,up:right.clone().cross(forward)}
}
