import {V,clamp,cross} from './math'
import {slot,tidalParking} from './warp'
import type {Craft} from './ship'
import type {Instruments} from './telemetry'
import type {Ephemeris,Id} from './world'

type Pass={time:number,n:V,pro:V,axis:V}
// Conservative terrain envelopes in metres, including local roughness.
const relief:Partial<Record<Id,number>>={phobos:765,deimos:765,amalthea:5300,mimas:2200,proteus:2200,dimorphos:18}

// A retrograde orbit at an arbitrary longitude is still unsafe in these
// moons' tidal fields. Fly to a point on the moving parent–moon line (or
// its quadrature), then release at the same velocity used for a jump.
// Guidance only requests thrust. The normal steering, gravity, terrain
// contact and propellant models continue to run throughout the climb.
export class RetroLaunch{
 private pass?:Pass
 private started=NaN
 complete=false
 error=''
 stage:'launch'|'insert'|'circular'='launch'
 rate=3
 private constructor(readonly id:Id,readonly height:number,readonly floor:number,readonly factor:number){}
 static plan(d:Instruments,h:number,inc?:number){
  const {id}=d
  if(inc!=null||id==='sun')return
  const floor=relief[id],parking=tidalParking(id,h)
  if(floor!==undefined&&parking)return new RetroLaunch(id,h,floor,parking.factor)
 }
 private aim(d:Instruments,e:Ephemeris,time:number):Pass{
  // Either end of the line works on the larger moons. On Dimorphos the
  // two sides have different tides, so use the precise branch from slot.
  const {p:n,u:pro}=slot(this.id,this.height,e,time)
  n.normalize();pro.normalize()
  if(this.id!=='dimorphos'&&n.dot(d.n)<0){n.negate();pro.negate()}
  return {time,n,pro,axis:cross(n,pro)}
 }
 direct(s:Craft,d:Instruments,e:Ephemeris){
  const {n,vr,r,ve,alt,height}=d,carrier=s.vehicle==='galactica'
  const error=this.height-alt,cap=Math.min(4,s.available*.52)
  const horizontal=s.u.clone().addScaledVector(n,-vr)
  const speed=ve*this.factor
  if(!Number.isFinite(this.started))this.started=e.time
  if(e.time-this.started>10000)this.error='Retrograde insertion timed out.'
  // Climb clear of the tallest relief before flying across the surface.
  const vertical=!this.pass&&alt<this.floor+s.spec.gearHeight+1
  s.gearDown=vertical&&height<65
  this.rate=height<100?3:vertical?14:20
  this.stage=vertical?'launch':'insert'
  // A carrier takes 72 seconds to turn through 180°. Let it slew before
  // reversing thrust to avoid chasing successive altitude crossings.
  const climb=Math.sign(error)*Math.min(.46*Math.sqrt(Math.abs(error)),Math.abs(error)/(carrier?125:11))
  const radial=clamp((carrier?.026:.36)*(climb-vr),-cap,cap)
  const acc=e.gravity(d.id,s.p,s.u).negate().addScaledVector(n,radial-horizontal.lengthSq()/r)
  if(vertical)return acc
  if(!this.pass){
   const now=this.aim(d,e,e.time)
   const arc=now.n.angleTo(n)*(d.b.r+this.height)
   const dv=horizontal.distanceTo(now.pro.clone().multiplyScalar(speed))
   // Allow time for the engine to reverse and for the radial loop to
   // settle. A slower traverse limits both centripetal thrust and fuel.
   const a=Math.max(.02,Math.min(1.6,s.available*.34))
   const duration=Math.max(carrier?850:d.id==='dimorphos'?45:90,Math.sqrt(10*arc/a),arc/Math.sqrt(.16*r),
    4*dv/a,5.1*Math.sqrt(Math.abs(error)),12/s.spec.slew)
   if(arc<r*.001&&Math.abs(error)<1&&dv<ve*.001)this.pass=now
   else{
    this.pass=this.aim(d,e,e.time+duration)
    // Arrive short of the insertion line. Allow about three radial
    // response times for the carrier to settle as it tracks across it.
    const advance=-(carrier?380:d.id==='dimorphos'?20:9)*(speed/(d.b.r+this.height)+Math.abs(d.b.spin))
    this.pass.n.applyAxisAngle(this.pass.axis,advance)
    this.pass.pro.applyAxisAngle(this.pass.axis,advance)
   }
  }
  const pass=this.pass,left=pass.time-e.time
  if(left>4){
   // Cubic endpoint guidance on the local tangent plane. Parallel
   // transport the desired terminal velocity along the shortest arc
   // before solving for the acceleration, then replan at every step.
   const axis=cross(n,pass.n),length=axis.length(),angle=Math.atan2(length,n.dot(pass.n))
   if(length<1e-10)axis.copy(pass.axis)
   else axis.divideScalar(length)
   const end=pass.pro.clone().applyAxisAngle(axis,-angle)
   const along=cross(axis,n).multiplyScalar(6*r*angle/(left*left))
    .addScaledVector(horizontal,2*vr/r-4/left)
    .addScaledVector(end,-2*speed/left)
   return acc.add(along.clampLength(0,cap))
  }
  this.stage='circular'
  this.rate=carrier?20:6
  const pro=cross(pass.axis,n).normalize()
  const change=pro.multiplyScalar(speed).sub(horizontal)
  const tolerance=ve*(carrier?.001:d.id==='dimorphos'?.001:.0006)
  if(Math.abs(error)<this.height*.001&&Math.abs(vr)<tolerance&&change.length()<tolerance){
   const current=this.aim(d,e,e.time)
   // The carrier cannot reverse promptly for a second approach. Keep
   // tracking at this altitude until the line comes around again.
   if(n.dot(current.n)>Math.cos(carrier?.004:.013))this.complete=true
   else if(!carrier)this.pass=undefined
  }
  return acc.addScaledVector(change,carrier?.045:.45).addScaledVector(horizontal,vr/r)
 }
}
