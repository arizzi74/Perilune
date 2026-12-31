import type {Flight} from '../../sim/flight'
import type {Prediction,Request} from '../../sim/forecast'
import type {Id} from '../../sim/world'
import {canLandVehicle} from '../../sim/vehicles'

export type Advice='ready'|'checking'|'caution'|'blocked'
export function landingRestriction(f:Flight,air:boolean){
 const {s}=f
 if(s.vehicle==='galactica')return 'Deploy PL-01 in orbit before landing.'
 if(!canLandVehicle(s.vehicle,air))return s.spec.name+(canLandVehicle(s.vehicle)?
  ' can land on airless bodies only.':' supports orbital operations only.')
 if(s.vehicle==='eagle'&&s.descent)return 'Eagle’s ascent stage has no landing gear.'
}

// Keep a predicted failed descent distinct from a possible one-way
// landing. Only the latter should offer a deliberate risk confirmation.
export function landingAdvice(p:Pick<Prediction,'error'|'advisory'>|null):[string,Advice]{
 if(!p||p.error==='Forecast horizon reached.'||p.error==='Unable to predict this flight.')
  return ['Forecast unavailable. Check Navigation before landing.','caution']
 if(p.error)return [p.error,'blocked']
 if(p.advisory.includes('launch'))return ['Landing may be one-way. Low launch reserve.','caution']
 if(p.advisory.includes('land'))return ['Insufficient fuel for landing.','blocked']
 if(p.advisory)return [p.advisory,'caution']
 return ['Landing and relaunch forecast clear.','ready']
}

// Verify the two legs against the live vehicle and the same forecast engine
// as Navigation. A remote landing request includes the dimensional jump.
export function checkSortie(f:Flight,id:Id,complete:(text:string,advice:Advice)=>void){
 let pending:Worker|undefined
 const cancel=()=>{
  clearTimeout(timer);clearTimeout(timeout)
  pending?.terminate()
 }
 const finish=(p:Prediction|null)=>{cancel();complete(...landingAdvice(p))}
 const timeout=window.setTimeout(()=>finish(null),20000)
 const timer=window.setTimeout(()=>{
  try{
   pending=new Worker(new URL('../../sim/forecast.worker.ts',import.meta.url),{type:'module'})
   pending.onmessage=({data}:{data:Prediction|null})=>finish(data)
   pending.onerror=()=>finish(null)
   // Zero requests the generated world's nominal parking altitude.
   const req:Request={seed:f.snapshot(),course:{mode:'land',target:id,km:0},trajectory:false}
   pending.postMessage(req)
  }catch{finish(null)}
 },390)
 return cancel
}
