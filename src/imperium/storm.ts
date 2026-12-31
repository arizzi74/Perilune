import {clamp,smooth} from '../sim/math'

// A fictional desert squall with a rolling head and a lower trailing
// shelf. Distances are local metres, elapsed is time since release
// from the approach fix. The visual pass uses the same moving frame.
export const stormSpeed=112
export const stormShear=.187
export const stormDepth=2360
export const stormHeight=3140
export const frontPosition=(time:number,origin:number)=>time*stormSpeed-3370-origin*stormShear
export function stormOpacity(time:number,origin:number,x:number,y:number,z:number){
 const depth=frontPosition(time,origin)+x*stormShear-z
 return smooth(depth,-510,242)*(1-smooth(depth,stormDepth-810,stormDepth+480))*(1-smooth(y,500,stormHeight))
}
export function stormWind(time:number,origin:number,x:number,y:number,z:number){
 const density=stormOpacity(time,origin,x,y,z)
 const eddy=1+.088*Math.sin(1.9*time+.013*x)+.126*Math.cos(.44*time+.04*z)
 return clamp(density*eddy,0,1.22)*79
}
// A flash inside the dust looks diffuse even close to the discharge.
// No high frequency flicker and no flash at all under reduced motion.
export function stormLightning(t:number){
 const pulse=(k:number)=>Math.exp(-Math.abs(t-k)*5.8)
 return .68*pulse(4.6)+.91*pulse(13.45)+.53*pulse(23.1)+.67*pulse(31.8)+.39*pulse(43.2)
}
