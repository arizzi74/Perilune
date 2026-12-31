import {Flight} from '../../sim/flight'
import {RAD,clamp,tangent} from '../../sim/math'
import {instruments} from '../../sim/telemetry'
import {B,type Ephemeris} from '../../sim/world'
import type {World} from '../galaxy/model'

// A telescope orbit used only inside the atlas. The sample starts at the
// pilot's current epoch, with a lit limb and a view of the terminator.
// Navigation always computes its own safe parking insertion at arrival.
export class Globe{
 private longitude=54
 private latitude=17
 readonly distance=3.25
 constructor(readonly body:World,private sample:Flight,ephemeris:ReturnType<Ephemeris['snapshot']>){
  sample.reset(body.id,'pl01')
  sample.e.restore(ephemeris)
  sample.target=body.id
  this.orbit(0,0)
 }
 orbit(x:number,y:number){
  this.longitude=(this.longitude-x)%360
  this.latitude=clamp(this.latitude+y,-89.5,89.5)
  const {sample:f,body:b}=this
  const pole=B[b.id].pole
  const altitude=this.latitude*RAD
  const ray=tangent(f.e.sunDir(b.id),pole).applyAxisAngle(pole,this.longitude*RAD)
   .multiplyScalar(Math.cos(altitude)).addScaledVector(pole,Math.sin(altitude)).normalize()
  const r=b.radius*this.distance
  f.s.p.copy(ray).multiplyScalar(r)
  f.s.u.crossVectors(pole,ray).setLength(Math.sqrt(b.mu/r))
  f.d=instruments(f.s,f.e)
 }
 // Size is measured on the shorter side of the live preview, separately
 // from the aspect ratio of the display or the overlaid controls.
 get halfSpan(){return 1.31/Math.sqrt(this.distance*this.distance-1)}
}
