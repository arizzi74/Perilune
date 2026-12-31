import {G0,clamp,smooth} from '../../sim/math'

export const limit=9*G0
// Geodesic deviation in a freely falling radial frame is (2,−1,−1) GM/r³.
// For E=1 and s = proper time remaining, GM/r³ = 2/(9s²).
// Both separations have zero relative velocity at release, q=s/s_release.
export function deviation(q:number){
 const root=Math.cbrt(clamp(q,1e-8,1))
 return {radial:(root**4+4/root)/5,lateral:root*(2-root)}
}
export function breakUp(tidal:number){
 const ratio=Math.max(0,tidal/limit)
 const elapsed=Math.log10(Math.max(1,ratio))
 // Pre-fracture flex and tumbling are visual. The 9 g material threshold
 // is a game rule. After release the centers follow the deviations above.
 const flex=.036*clamp(ratio)**1.5
 const {radial,lateral}=deviation(1/Math.sqrt(Math.max(1,ratio)))
 const spin=smooth(elapsed,0,2.4),visibility=1-smooth(elapsed,2.78,4.23)
 const track=smooth(elapsed,0,2)*visibility
 return {radial,lateral,flex,spin,visibility,track,phase:elapsed}
}
