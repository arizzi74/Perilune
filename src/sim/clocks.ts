import {FrontierId,companionRadii,GARGANTUA_SPIN_DEFICIT} from './catalog'

// Rate of a clock at infinity per second on a circular orbit in the
// spherical flight chart. Exclude the much smaller planet-local terms.
export function distantRate(world:FrontierId){
 return 1/Math.sqrt(1-1.5/companionRadii[world])
}

// Prograde equatorial circular geodesic in Kerr spacetime. The radius
// is the Boyer–Lindquist coordinate in GM/c², NOT chart units of 2GM/c².
// Factor y³ − 3y + 2a to retain precision very near the extremal limit.
export function kerrRate(radius:number,deficit=GARGANTUA_SPIN_DEFICIT){
 const y=Math.sqrt(radius),y3=y*y*y
 const d=(y-1)**2*(y+2)-2*deficit
 if(!(d>0&&radius>1+Math.sqrt(deficit*(2-deficit)))||deficit<0||deficit>1)
  throw new RangeError('No exterior prograde timelike orbit here')
 return (y3+1-deficit)/Math.sqrt(y3*d)
}

export const JULIAN_YEAR=365.25*86400
// Invert the idealized time ratio. For a* = 1 − 10⁻¹⁴ the inner end
// of this bracket is just outside the prograde ISCO at ~1.0000342.
function referenceRadius(){
 const goal=7*JULIAN_YEAR/3600
 let low=1.000035,high=1.001
 for(let i=0;i<48;i++){
  const mid=(low+high)/2
  if(kerrRate(mid)>goal)low=mid
  else high=mid
 }
 return (low+high)/2
}
export const KERR_REFERENCE_RADIUS=referenceRadius()
export const KERR_REFERENCE_RATE=kerrRate(KERR_REFERENCE_RADIUS)

