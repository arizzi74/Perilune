import {districtFor,type DistrictId} from './districts'
import type {ImperiumId} from './worlds'
import {worldOf} from './orbits'
import {siteFrame} from './approach'
import {v,cross,tangent,clamp,smooth,orient,Q} from '../sim/math'
import type {Ephemeris} from '../sim/world'
import type {Craft,Thrust} from '../sim/ship'
import {aero,type Instruments} from '../sim/telemetry'

// A powered, vectored-suspensor arrival. The approach fix is attached to
// the moving ground. Guide to the fix in spherical coordinates so that
// even the far side of the planet is accessible without cutting through it.
export class ImperialArrival {
 ready=false
 rate=100
 status=''
 attitude=new Q()
 range=Infinity
 private phase:'start'|'drop'|'sync'|'descent'='start'
 private deadline=0
 get dropping(){return this.phase==='drop'}
 constructor(readonly id:ImperiumId,readonly district:DistrictId='shield'){}
 get site(){return this.id==='arrakis'?districtFor(this.id,this.district).name:worldOf(this.id).site}
 direct(s:Craft,d:Instruments,e:Ephemeris):Thrust{
  const {n,r,base,hor,horizontal,vr,b,alt}=d,frame=siteFrame(e,this.id)
  const target=v(districtFor(this.id,this.district).x,base,4640).normalize().applyQuaternion(frame)
  const arc=Math.atan2(cross(n,target).length(),clamp(n.dot(target),-1,1))
  const range=this.range=r*arc
  const heading=tangent(target,n)
  // A Heighliner exits at over six planetary radii. Use energy and
  // angular momentum to lower periapsis, coast and re-check the aim
  // against the moving moon and star, avoiding hours of powered hovering.
  const orbit=base+b.orbit
  if(this.phase==='start')this.phase=r>orbit*1.35?'drop':'sync'
  if(this.phase==='drop'){
   if(r>orbit*1.075){
    const vt=Math.sqrt((2*b.mu*(1/orbit-1/r)+vr*vr)/((r/orbit)**2-1))
    const error=vt-d.tangential
    const dv=Math.abs(error)
    const dir=d.pro.clone().multiplyScalar(error>0?1:-1)
    this.attitude.copy(orient(d.pro,n))
    this.rate=dv>15?80:Math.min(3000,Math.max(300,(r-orbit)/Math.max(d.ve,-vr)*.8))
    this.status=dv>15?'Lowering periapsis':'Coasting to '+b.name
    s.gearDown=false
    return {dir,up:n,acc:dv>.6?Math.min(s.available*.94,dv*.52):0}
   }
   this.phase='sync'
  }
  // Release from a stable, nearly equatorial orbit ahead of the site.
  // Position the ship for forward braking instead of reversing its orbit.
  if(this.phase==='sync'){
   if(!this.deadline)this.deadline=e.time+10*r/d.ve
   const nearEquator=d.normal.dot(b.pole)>.89
   const aligned=arc>.84&&arc<1.55&&heading.dot(d.pro)>.8
   const low=alt<.6*b.orbit||d.tangential<.65*d.ve
   if(aligned||!nearEquator||low||e.time>this.deadline)this.phase='descent'
   else{
    const correction=b.orbit-alt
    const rise=Math.sign(correction)*Math.min(Math.sqrt(16*Math.abs(correction)),.185*Math.abs(correction))
    const thrust=n.clone().multiplyScalar(clamp((rise-vr)*.26,-9,14)-d.tangential**2/r)
    thrust.addScaledVector(d.pro,clamp((d.ve-d.tangential)*.27,-20,20)+vr*d.tangential/r)
    thrust.sub(e.gravity(this.id,s.p,s.u))
    const acc=thrust.length()
    this.attitude.copy(orient(d.pro,n))
    this.rate=acc>1?240:950
    this.status=acc>1?'Matching orbit':'Coasting to '+this.site
    s.gearDown=false
    return {dir:acc>1e-8?thrust.divideScalar(acc):n,acc,up:n}
   }
  }
  // Hold a high arc until both downrange distance and the stopping
  // distance permit descent. Reserve most of the braking impulse above
  // the weather and keep the path clear of rock near the threshold.
  const ceiling=Math.max(.034*base,b.atmos*1.14+24000,42000)
  const slope=b.atmos?clamp(b.atmos/520000,.27,.54):.14
  const corridor=Math.min(ceiling,1780+slope*Math.max(range,horizontal**2/19))
  const error=corridor-alt
  const gain=.14+.36*(1-smooth(range,80,4800))
  const qmax=s.vehicle==='ornithopter'?3400:s.vehicle==='ixian'?7600:16500
  const weather=Math.sqrt(2*qmax/Math.max(1e-10,d.air.density))
  const vertical=Math.sign(error)*Math.min(Math.sqrt(Math.abs(error)*10),Math.abs(error)*.42,weather*.72,16000)
  const azimuth=heading.dot(d.spin)
  const cruise=Math.max(.5*d.ve,.965*d.ve-azimuth)
  const speed=Math.min(cruise,Math.sqrt(19*range),range*.38,weather*.92)
  // Desired derivative of horizontal ground velocity. The centripetal
  // and rotating-frame terms are added explicitly, then the actual local
  // gravity and modeled air resistance are removed from the demand.
  const a=heading.clone().multiplyScalar(speed).sub(hor).multiplyScalar(gain).clampLength(0,19)
  a.addScaledVector(hor,vr/r)
  a.addScaledVector(n,clamp((vertical-vr)*gain,-8,11)-horizontal**2/r)
  a.addScaledVector(cross(b.pole,d.rel.clone().multiplyScalar(2).add(d.spin)),b.spin)
  a.sub(e.gravity(this.id,s.p,s.u))
  a.sub(aero(s,d,true))
  const acc=a.length(),dir=acc>1e-7?a.divideScalar(acc):n
  this.rate=alt>3e6?1000:alt>70000?260:alt>18000?90:alt>6000?35:range>900?12:5
  this.status=(alt>Math.max(160000,b.atmos)?'Intercept':range>25000?'Braking':'Aligning')+' · '+this.site
  s.gearDown=alt<8000
  // As the undercarriage deploys the suspensor pivots through 90°
  // while the hull follows the approach heading. Near the fix, align
  // with the apron instead of swinging around as the range goes to zero.
  const q=orient(horizontal>80?hor.clone().normalize():heading,n)
  q.slerp(frame,1-smooth(range,1750,15000))
  this.attitude.copy(q).multiply(new Q().setFromAxisAngle(v(1),Math.PI*.5*s.gear))
  this.ready=range<110&&Math.abs(alt-1780)<125&&d.rel.length()<55&&s.gear>.999
  return {dir,up:n,acc}
 }
}
