import * as T from 'three'
import {Forms,polar,randomSequence,tau} from './forms'
import type {Site} from './site'

const gilt=0xc39862,umber=0x5e4936,bronze=0x84613d,graphite=0x312922
const measure=128
const ringAt=(r:number,y:number)=>Math.sqrt(Math.max(0,r*r-y*y))

// Chased metal, not a uniformly golden globe. Each gore has individual
// joints and a slightly different anneal. The normals remain continuous
// over every panel, so the specular crescent moves as the observer flies.
function mantle(){
 const random=randomSequence(830)
 const g=new T.SphereGeometry(measure,112,62,0,tau,0,Math.acos(-.771)).toNonIndexed()
 const p=g.attributes.position
 const paint=new Float32Array(p.count*3)
 const tint=new T.Color(),light=new T.Color(0xe4c18c),shadow=new T.Color(0x644324)
 for(let i=0;i<p.count;i+=3){
  const tone=1+.096*(random()-.5)
  for(let j=i;j<i+3;j++){
   const h=p.getY(j)/measure
   // The underside picks up the olive ground colour through the haze.
   const haze=.235*Math.exp(-((h+.075)**2)*99)
   tint.copy(shadow).lerp(light,.31+.34*Math.tanh(h*2.7+.18)+.21+haze)
   tint.multiplyScalar(tone).toArray(paint,j*3)
  }
 }
 g.setAttribute('color',new T.BufferAttribute(paint,3))
 const m=new T.MeshStandardMaterial({vertexColors:true,roughness:.229,metalness:.69,envMapIntensity:3.4})
 const shell=new T.Mesh(g,m)
 shell.name='Court vessel · chased mantle'
 return shell
}

// The vessel floats above an empty stretch of eastern sky. Its rotating
// collar surrounds a recessed hangar lined with retractable shutters.
export function procession(s:Site){
 const group=new T.Group(),rim=new Forms(),lights=new Forms(),band=new Forms()
 group.name='Court vessel'
 group.add(mantle())
 const r=measure
 for(const y of [-93,-90,-71,-22,-19,-16,8,79,115]){
  const h=y===-19?1.7:y===8?.35:.57
  const raised=y===-19?2.45:.66
  rim.turn(y===-19?graphite:y===-71?bronze:gilt,0,0,0,[[y-h,ringAt(r,y-h)-.9],[y-h,ringAt(r,y-h)+raised],[y+h,ringAt(r,y+h)+raised],[y+h,ringAt(r,y+h)-.9]],128)
 }
 for(let i=0;i<32;i++){
  const arc=i*tau/32
  const point=(h:number)=>polar(arc,ringAt(r+.34,h),h)
  const station=[-93,-80,-66,-51,-36,-20,1,18,34,51,66,79,90,100,109,115]
  if(i%4===0)for(let k=1;k<station.length;k++)rim.rod(bronze,point(station[k-1]),point(station[k]),.53,.39,4)
  rim.turn(graphite,0,0,0,[[-70,107.8],[-68,109.24],[-68,107]],4,1,false,arc,.086)
  if(i%2===0)lights.turn(0xffe7b6,0,0,0,[[-69.5,108.63,2.1],[-69,109.04,2.1]],4,1,false,arc+.007,.056)
 }
 const neck=ringAt(r,-.771*r)
 rim.turn(umber,0,0,0,[[-82,83,.49],[-100,neck-9],[-102,neck-5],[-102,neck],[-98,neck+2],[-94,neck+3]],96)
 rim.turn(gilt,0,0,0,[[-100,neck-2],[-103,neck-4],[-103,neck+1],[-101,neck+1],[-100,neck-2]],96)
 rim.turn(graphite,0,0,0,[[-76,0,.24],[-76,68,.32],[-100,68],[-100,74]],96)
 for(let j=0;j<52;j++){
  const a=tau*j/52
  band.turn(j%3?bronze:umber,0,0,0,[[-83,43,.67],[-94,57],[-101,68],[-99,70],[-91,58],[-82,45]],3,1,false,a,.101)
  if(j%2===1)lights.turn(0xffcf84,0,0,0,[[-99,62,5.3],[-99,64,5.3]],4,1,false,a+.03,.043)
 }
 rim.turn(gilt,0,0,0,[[-88,35],[-88,41],[-78,45],[-77,56]],60)
 rim.turn(0x41392a,0,0,0,[[-80,0],[-80,36],[-88,36],[-88,38]],60)
 lights.turn(0xf7dfbe,0,0,0,[[-81,29,2.2],[-81,32,1.9]],56)
 s.mount(rim,s.materials.alloy,'Suspension rims',group,33)
 s.mount(lights,s.materials.lamps,'Hangar apertures',group)
 const gate=s.mount(band,s.materials.alloy,'Moving shutters',group,21)
 s.group.add(group)
 s.animate.push(time=>{
  const t=s.reduced?.matches?0:time
  group.position.set(563+36*Math.sin(t*.023),414+7*Math.cos(t*.081),-611+47*Math.sin(t*.031))
  group.rotation.set(-.34,Math.sin(.034*t)*.46,.15)
  gate.rotation.y=t*.043
 })
 // Preserve a margin under the loitering vessel on manual approaches.
 s.shadow(564,-505,209,187,.36)
}

export function courtClearance(x:number,z:number){
 const ax=Math.max(Math.abs(x-563)-36,0),az=Math.max(Math.abs(z+611)-47,0)
 const d=132**2-ax*ax-az*az
 return d>=0?421+Math.sqrt(d):-Infinity
}

