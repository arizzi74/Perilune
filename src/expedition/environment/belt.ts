import {AU,B,circular,systems} from '../../sim/world'
import {TAU,clamp,cross,pole,v,type V} from '../../sim/math'
import type {MapJump} from '../../sim/map-jump'

// A sparse visual population. NASA Dawn estimates ~2 million objects of
// order one mile across, separated by millions of km on average.
// https://science.nasa.gov/mission/dawn/faq/
// Each radial cell has one inclined circular track, jittered radius and
// irregularly spaced phases. Dimensions and inertial coordinates are SI.
export const beltTracks=32768,perTrack=64
const inner=2.2*AU,width=AU/beltTracks,arc=TAU/perTrack
export const ecliptic=pole(270,66.56071),x=v(1),y=cross(ecliptic,x).normalize()
const hash=(k:number,salt:number)=>{
 k=(k^Math.imul(salt,0x68e31da4))|0
 k=Math.imul(k^(k>>>16),0x7feb352d)
 k=Math.imul(k^(k>>>15),0x846ca68b)
 return ((k^(k>>>16))>>>0)/4294967296
}
// Reserve depleted regions close to three Jupiter period resonances.
// Their widths in this circular model are illustrative. In the actual
// main belt these are deficits in semimajor axis, not empty corridors.
// https://science.nasa.gov/learn/basics-of-space-flight/chapter1-3/
export const resonances=[1/3,2/5,3/7].map((fraction,i)=>({
 center:5.2044*AU*fraction**(2/3),extent:.056*AU,strength:[.29,.21,.156][i]
}))
function remap(radius:number,inverse=false){
 for(const {center,extent,strength} of resonances){
  const u=(radius-center)/extent
  if(Math.abs(u)>=1)continue
  const w=inverse?Math.max(0,Math.abs(u)-strength)/(1-strength):strength+(1-strength)*Math.abs(u)
  return center+(u<0?-w:w)*extent
 }
 return radius
}
export const passTrack=Math.floor(.47*beltTracks)
const representative=15
export function trackOrbit(row:number){
 const r=remap(inner+(row+.12+hash(row,0)*.76)*width)
 const node=hash(row,1)*TAU
 const inc=Math.min(.57,.118*Math.sqrt(-2*Math.log(.000001+.999999*hash(row,2))))
 const line=x.clone().multiplyScalar(Math.cos(node)).addScaledVector(y,Math.sin(node))
 const n=ecliptic.clone().applyAxisAngle(line,inc)
 const m=cross(n,line)
 const rate=circular(B.sun,r)/r,phase=hash(row,3)*TAU
 return {row,r,n,line,m,rate,phase}
}
type Track=ReturnType<typeof trackOrbit>
export function beltRock(track:Track,j:number,time:number){
 const slot=(j%perTrack+perTrack)%perTrack,k=slot+perTrack*track.row
 const {r,line,m,n,phase,rate}=track
 const a=(rate*time)%TAU+phase+(slot+.37*(hash(k,4)*2-1))*arc
 const radial=line.clone().multiplyScalar(Math.cos(a)).addScaledVector(m,Math.sin(a))
 const size=track.row===passTrack&&slot===representative?1410:Math.min(12600,810/Math.sqrt(.0004+hash(k,5)))
 return {key:k,p:radial.clone().multiplyScalar(r),u:cross(n,radial).multiplyScalar(rate*r),n,radius:size,
  axis:pole(360*hash(k,6),Math.asin(hash(k,7)*2-1)*360/TAU),spin:TAU/((3.11+hash(k,8)*14)*3600)}
}
export type BeltRock=ReturnType<typeof beltRock>
export const passRock=(time:number)=>beltRock(trackOrbit(passTrack),representative,time)

// The lower bound on radial separation between tracks is 0.17 widths
// (~778 km), so a near-field camera can see at most one. A radial
// lookup and a phase lookup replace iterating over 2,097,152 objects.
export function nearbyRock(eye:V,time:number,reach=205000):BeltRock|undefined{
 const r=eye.length()
 if(r<inner-reach||r>inner+AU+reach||Math.abs(eye.dot(ecliptic))>r*.55)return
 const lo=clamp(Math.floor((remap(r-reach,true)-inner)/width),0,beltTracks-1)
 const hi=clamp(Math.floor((remap(r+reach,true)-inner)/width),0,beltTracks-1)
 for(let row=lo;row<=hi;row++){
  const track=trackOrbit(row)
  if(Math.abs(r-track.r)>reach||Math.abs(track.n.dot(eye))>reach)continue
  const theta=Math.atan2(eye.dot(track.m),eye.dot(track.line))
  const slot=Math.round((theta-track.phase-(time*track.rate)%TAU)/arc)
  const rock=beltRock(track,slot,time)
  if(rock.p.distanceToSquared(eye)<reach*reach)return rock
 }
}

// A Sun-centered circular insertion outside the representative body's
// bounding sphere. A slight plane crossing gives a slow, sunlit pass.
// The ordinary junction and safety checks still apply at confirmation.
export function beltPass(time:number):MapJump{
 const rock=passRock(time),r=rock.radius
 const p=rock.p.clone().addScaledVector(rock.p,-1.86*r/rock.p.length())
  .addScaledVector(rock.n,.53*r).addScaledVector(rock.u,-3.46*r/rock.u.length())
 const dir=p.clone().normalize()
 const u=rock.u.clone().addScaledVector(rock.n,-10.7)
 u.addScaledVector(dir,-u.dot(dir)).setLength(circular(B.sun,p.length()))
 return {target:systems.sol.main,frame:'sun',p,u}
}
