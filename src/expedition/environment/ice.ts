import {V,v,tangent,cross,smooth,TAU} from '../../sim/math'
import {B,circular} from '../../sim/world'
import {saturnBandAt} from '../../sim/saturn-rings'

// Camera-local sample of Saturn's A, B and C rings. Cassini found a
// typical thickness of order 10 m. These are representative particles,
// not individual measured or colliding objects.
// https://science.nasa.gov/mission/cassini/science/rings/
const tiers=[
 {pitch:.66,small:.031,big:.232,radius:29},
 {pitch:2.08,small:.183,big:.74,radius:107},
 {pitch:7.8,small:.57,big:2.76,radius:397},
 {pitch:32,small:1.75,big:6.4,radius:1800}
]
const mix32=(x:number)=>{
 x=Math.imul(x^x>>>16,0x7feb352d)
 x=Math.imul(x^x>>>15,0x846ca68b)
 return (x^x>>>16)>>>0
}
const signed=1/4294967296
export const ringPole=B.saturn.pole
export const ringNode=tangent(v(1,0,0),ringPole)
export const ringEast=cross(ringPole,ringNode)
export const angularRate=(r:number)=>circular(B.saturn,r)/r
// Include the reach of the outermost particle tier at each ring edge.
export function withinIceField(radius:number,altitude:number){
 return Math.abs(altitude)<=1806&&radius>=74488e3&&radius<=136773e3
}
export function coverage(r:number){
 const band=saturnBandAt(r/1000)
 if(!band)return 0
 const density=band.name==='B'?.94:band.name==='A'?.72:.29
 return density*(.901+.058*Math.sin(r*.0000159)+.041*Math.sin(r*.000229))
}

// Rows have a fixed orbital radius and wrap exactly around Saturn. The
// angular phase travels with local circular speed including J2. The CPU
// resolves indices in double precision before the GPU sees metre offsets.
export type ParticleSink=(x:number,y:number,z:number,radius:number,seed:number)=>void
export function sampleIce(radius:number,angle:number,alt:number,t:number,low:boolean,emit:ParticleSink){
 if(!withinIceField(radius,alt))return
 for(let tier=0;tier<tiers.length;tier++){
  const {pitch,small,big,radius:reach}=tiers[tier]
  const extent=reach*(low?.69:1)
  if(Math.abs(alt)>extent+6)continue
  const square=extent*extent
  const center=Math.floor(radius/pitch),span=Math.ceil(extent/pitch)
  for(let i=center-span;i<=center+span;i++){
   const k=mix32(i^Math.imul(tier+1,0x591db531))
   const r=(i+.13+.74*k*signed)*pitch
   const density=coverage(r)
   if(!density)continue
   const dr=r-radius
   const dy=Math.max(0,Math.abs(alt)-6)
   const range=square-dr*dr-dy*dy
   if(range<=0)continue
   const count=Math.round(TAU*r/pitch),spacing=TAU*r/count
   const rate=angularRate(r),phase=(rate*t)%TAU
   const az=((angle-phase)/TAU%1+1)%1*count
   const rows=Math.ceil(Math.sqrt(range)/spacing)
   const cell=Math.floor(az)
   const sin=Math.sin(phase),cos=Math.cos(phase)
   for(let j=cell-rows;j<=cell+rows;j++){
    const wrapped=j>=count?j-count:j<0?j+count:j
    const a=mix32(k^Math.imul(wrapped,0x8bef5ced))
    if(a*signed>density)continue
    const b=mix32(a+0x9e3779b9),c=mix32(b+0x56b19d55)
    const z=(j-az+.09+.82*(b&65535)/65536)*spacing
    const y=4.4*(sin*((c&65535)/32768-1)+cos*((c>>>16)/32768-1))-alt
    const d2=dr*dr+y*y+z*z
    if(d2>=square)continue
    const size=(small+(big-small)*((b>>>16)/65536)**2)*smooth(d2,square,.63*square)
    if(size<.005)continue
    // Second-order radial displacement of a point on the circumference.
    emit(dr-.5*z*z/r,y,z,size,a*signed)
   }
  }
 }
}

export function radialFrame(eye:V){
 const altitude=eye.dot(ringPole)
 const radial=eye.clone().addScaledVector(ringPole,-altitude)
 const radius=radial.length()
 radial.normalize()
 const angle=Math.atan2(radial.dot(ringEast),radial.dot(ringNode))
 return {altitude,radius,radial,east:cross(ringPole,radial),angle}
}
