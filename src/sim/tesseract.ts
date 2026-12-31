import {clamp,RAD,smooth,v,V} from './math'

// A separate, fictional continuation. This clock never advances the physical
// ephemeris or assigns a ship position beyond the last point of the geodesic.
export const echoes=['earth','miller','mann','edmunds'] as const
const norm=(a:number)=>(a%360+360)%360
export class Tesseract{
 age=0
 angle=0
 inside=false
 travel=0
 private selection?:{at:number,from:number,delta:number}
 get echo(){return Math.round(this.angle/90)%4}
 get turning(){return this.selection!==undefined}
 get introduced(){return this.age>=5}
 toggleView(paused=false){
  this.inside=!this.inside
  if(paused){
   this.age=Math.max(5,this.age)
   this.travel=+this.inside
  }
 }
 seek(value:number){
  if(!Number.isFinite(value))return
  this.angle=clamp(value,0,360)
  this.selection=undefined
  this.age=Math.max(5,this.age)
 }
 select(index:number,paused=false){
  if(!Number.isInteger(index)||!echoes[index])return
  if(paused){this.seek(90*index);return}
  const delta=norm(index*90-this.angle+180)-180
  this.selection={at:this.age,from:this.angle,delta}
 }
 advance(dt:number){
  if(!(dt>0&&Number.isFinite(dt)))return
  const was=this.age
  this.age+=dt
  this.travel=clamp(this.travel+(this.inside?1:-1)*dt/2.65)
  const to=this.selection
  if(to){
   const t=this.age-to.at,travel=.55+Math.abs(to.delta)/100
   this.angle=norm(to.from+to.delta*smooth(t,0,travel))
   if(t>=travel+3)this.selection=undefined
  }else if(this.introduced){
   this.angle=norm(this.angle+5*(this.age-Math.max(was,5)))
  }
 }
}

// Vertices are indexed by the sign bits of (x,y,z,w). One flipped bit is
// an edge, two independent flips span a square. See MathWorld, Tesseract.
export const hyperEdges:[number,number,number][]=[]
export const hyperFaces:[number,number,number,number][]=[]
for(let i=0;i<16;i++){
 for(const a of [1,2,4,8]){
  if(i&a)continue
  hyperEdges.push([i,i|a,a])
  for(const b of [1,2,4,8])if(b>a&&!(i&b))hyperFaces.push([i,i|a,i|b,i|a|b])
 }
}
export function projectTesseract(degrees:number,points:V[]=Array.from({length:16},()=>v())){
 // Two perpendicular-plane rotations in R4 and perspective projection
 // from w=2.62. Every point has norm 2 so the denominator stays positive.
 const phi=degrees*RAD,theta=.19*Math.sin(2*phi)
 const c=Math.cos(phi),s=Math.sin(phi),ct=Math.cos(theta),st=Math.sin(theta)
 for(let i=0;i<16;i++){
  const x=i&1?1:-1,y=i&2?1:-1,z=i&4?1:-1,w=i&8?1:-1
  const u=x*s+w*c
  points[i].set(x*c-w*s,y*ct-u*st,z).multiplyScalar(2.62/(2.62-y*st-u*ct))
 }
 return points
}

