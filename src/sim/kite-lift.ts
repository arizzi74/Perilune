import type {Craft} from './ship'
import {clamp,smooth,TAU,v,type Q,type V} from './math'
import {sections,kiteSpan,strokeAngle,bladeScale,type KiteMotion} from './kite-flight'

// Integrate the actual eight tapered foils once. The second radial moment
// weights the lift of a swinging section, and the third weights profile
// power. Three-point Gauss quadrature is exact for each linear taper.
function bladeGeometry(){
 let area=0,second=0,third=0
 const g=Math.sqrt(.6)
 const points=[[-g,5/9],[0,8/9],[g,5/9]]
 for(let pair=0;pair<4;pair++){
  const scale=bladeScale(pair)
  for(let i=1;i<sections.length;i++){
   const [x0,l0,t0]=sections[i-1],[x1,l1,t1]=sections[i]
   for(const [a,w] of points){
    const t=(1+a)/2,r=(x0*(1-t)+x1*t)*scale
    const chord=(t0-l0)*(1-t)+(t1-l1)*t
    // The port and starboard foils cancel the half-interval factor.
    const dA=chord*(x1-x0)*scale*w
    area+=dA;second+=dA*r*r;third+=dA*r*r*r
   }
  }
 }
 return {area,second,third,aspect:(2*kiteSpan)**2/area}
}
export const kitePlanform=bladeGeometry()

// Quasi-steady forces in the local port frame. Resolve a complete cycle
// analytically so lift does not depend on frame rate or shutter phase.
// Coefficients and drive rating are estimates for this fictional aircraft.
export function foilForces(mass:number,density:number,flow:V,pose:Q,m:KiteMotion,vertical:number){
 const passive=v(),powered=v()
 const spread=1-smooth(m.fold,.03,.58)
 if(spread<=0||density<=0||vertical<=0)return {passive,powered,shaft:0}
 const {area,second,third,aspect}=kitePlanform
 const normal=v(0,1).applyQuaternion(pose)
 const chordwise=-flow.dot(v(0,0,1).applyQuaternion(pose))
 const upwash=flow.dot(normal)
 // The flight controller trims foil incidence for the requested load.
 // Forward lift is normal to the relative wind. At high incidence the
 // foils stall and the suspensors must carry the missing load.
 if(chordwise>1){
  const wind=flow.clone().normalize()
  const direction=normal.clone().addScaledVector(wind,-wind.dot(normal)).normalize()
  if(direction.y>.2){
   const reserve=1-smooth(Math.abs(upwash)/chordwise,.17,.60)
   const qS=.5*density*chordwise**2*area*spread
   const force=Math.min(qS*.82*reserve,vertical*mass/direction.y)
   const induced=force*force/(qS*Math.PI*aspect*.68)
   passive.addScaledVector(direction,force/mass).addScaledVector(wind,-induced/mass)
  }
 }
 // The sign of incidence alternates with the stroke. Average the normal
 // component using mean(cos²)=1/2. Paired blades cancel the oscillatory
 // load in this approximation. Rotor wake interaction is not resolved.
 const omega=TAU*m.hz*strokeAngle*m.amplitude
 if(omega<=0||normal.y<=.1)return {passive,powered,shaft:0}
 const capacity=.25*density*second*omega*omega*.245
 const lift=clamp((vertical-passive.y)*mass/normal.y,0,capacity)
 powered.copy(normal).multiplyScalar(lift/mass)
 // Hover induced power plus blade profile work, mean(|cos|³)=4/(3π).
 // A nominal common 100 MW drive supplies both shafts and suspensors.
 const induced=lift*Math.sqrt(lift/(2*density*area))/.68
 const profile=.5*density*third*omega**3*.017*4/(3*Math.PI)
 return {passive,powered,shaft:induced+profile}
}

export type FoilLoad=ReturnType<typeof foilForces>
// The controller supplies only the remaining acceleration. Charge motor
// work against the same finite power and fuel budget as the suspensors.
// Return the share of the requested upward force supplied by the foils.
export function applyFoilLoad(s:Craft,demand:V,forces:FoilLoad,dt:number,turn:number){
 const {passive,powered,shaft}=forces,vertical=demand.y
 const lift=passive.clone().add(powered)
 demand.sub(lift)
 // In a bank let part of the lateral component carry a manual turn.
 // Automatic landings trim it out to hold the commanded ground track.
 if(turn>0){
  demand.x+=lift.x*turn
  demand.z+=lift.z*turn
 }
 const cost=demand.length()+shaft/100e6*s.spec.thrust/s.mass
 const dv=s.impulseFor(cost,dt)
 const ratio=cost>1e-8?Math.min(1,dv/(cost*dt)):0
 demand.add(powered).multiplyScalar(ratio).add(passive)
 return vertical>.01?clamp((passive.y+powered.y*ratio)/vertical):0
}
