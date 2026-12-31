import {Flight} from '../../sim/flight'
import {elements} from '../../sim/orbit'
import {instruments} from '../../sim/telemetry'
import {B} from '../../sim/world'
import {vehicles} from '../../sim/vehicles'
import {configure,serviceShip,updateServices} from '../survival'
import {canRelaunch} from './relaunch'
import type {LaunchPhysics} from './physics'

// Commit only a completed, bound ascent. Assemble the new ship separately
// so rejecting an interrupted launch leaves the pilot's old flight intact.
type Handoff={ok:true}|{ok:false,reason:string}
const invalid:Handoff={ok:false,reason:'Orbit could not be transferred. Your previous flight is intact.'}
export function flyOrbit(f:Flight,state:LaunchPhysics,returning=false):Handoff{
 if(state.stage!=='orbit'||!state.separated||state.error||state.throttle!==0)return invalid
 const {p,u,q,time,epoch,prop,clockLag,skin,ablation,peakHeat,peakLoad,impulse,recovery}=state
 if(recovery&&(!canRelaunch(f)||f.s!==recovery.hull||f.s.vehicle!==recovery.vehicle||
  f.startCount!==recovery.serial||f.time!==epoch))return invalid
 if(!Number.isFinite(time+epoch+state.e.time+prop+q.length()+clockLag+skin+ablation+peakHeat+peakLoad+impulse)||
   Math.abs(state.e.time-(epoch+10+time))>1e-6||time<=0||clockLag<0||clockLag>time||
   skin<=0||skin>1510||ablation<0||ablation>=1)return invalid
 const next=new Flight('earth',recovery?.vehicle??'starship'),s=next.s
 if(prop<0||prop>vehicles.starship.propellant||Math.abs(1-q.length())>.001)return invalid
 next.e.restore(state.e.snapshot())
 s.place('earth',p,u,q)
 if(state.payload){
  // The cradle ejects the serviced PL-01 along the upper stage's axis.
  // Its tanks and heat shield stayed sealed inside the fairing.
  const axis=s.forward
  s.p.addScaledVector(axis,13.2);s.u.addScaledVector(axis,.45)
 }else{
  s.prop=prop;s.skin=skin;s.ablation=ablation
  s.peakHeat=peakHeat
 }
 const {pe,ap}=elements(B.earth,s.p,s.u)
 if(!(pe>=180000&&ap+B.earth.r<B.earth.soi))return invalid
 s.peakG=peakLoad;s.impulse=impulse
 if(!state.auto)s.control='hold'
 next.d=instruments(s,next.e)
 s.heat=next.d.heat
 if(recovery){
  const old=f.s
  s.peakG=Math.max(old.peakG,peakLoad)
  s.peakHeat=Math.max(old.peakHeat,s.peakHeat)
  s.impulse+=old.impulse;s.offloaded=old.offloaded;s.rescued=old.rescued
  if(old.services){
   s.services={...old.services,health:[...old.services.health]}
   serviceShip(s)
  }
 }else if(f.s.services?.enabled)configure(s,true)
 // Debit the ascent using insertion illumination for the power budget.
 if(s.services?.enabled&&updateServices(next,time+(recovery?10:0)))return invalid
 const snapshot=next.snapshot()
 snapshot.began=epoch+10
 snapshot.shipTime=time-clockLag
 snapshot.clockLag=clockLag
 // A valid orbit can still use up the fuel for landing. Run the same
 // navigation checks on an isolated ship before replacing the held flight.
 // A forecast branch would skip these checks for marginal fuel reserves.
 if(returning){
  const trial=new Flight()
  if(!trial.resumeSnapshot(snapshot))return invalid
  const reason=trial.navigate('entry','earth')
  if(!trial.ap)return {ok:false,reason:reason+' Previous flight still on hold.'}
 }
 if(recovery){
  f.rejoinAscent(next,clockLag)
  return {ok:true}
 }
 // Preserve Flight callbacks, reset navigation and make the injected
 // position the reference for lap counters just like any other restart.
 if(!f.resumeSnapshot(snapshot))return invalid
 f.paused=false
 return {ok:true}
}
