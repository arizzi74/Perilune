import type {ImperiumId} from '../../imperium/worlds'
import type {Flight} from '../../sim/flight'
import {Ephemeris} from '../../sim/world'
import {siteFrame} from '../../imperium/approach'
import {lightEpoch,type LocalLight} from '../../imperium/sun'
import type {ChartData,ChartRequest} from './scenery-build'
import type {SunDirection} from './site'

function localSun(e:Ephemeris,id:ImperiumId){
 const {x,y,z}=e.sunDir(id).applyQuaternion(siteFrame(e,id).invert())
 return {x,y,z}
}
function separation(a:SunDirection,b:SunDirection){
 return Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z)
}

// One pending chart at most. A cancelled approach, a new destination,
// or a large change in solar angle must never install stale city shadows.
// Normal synchronous construction is always available as a fallback.
export class PortLoader{
 private worker?:Worker
 private request?:ChartRequest
 private result?:ChartData
 private timer?:number
 private expiration?:number
 private failed=false
 get ready(){return this.result?.id}
 private clear(){
  this.worker?.terminate()
  this.worker=undefined;this.request=undefined;this.result=undefined
  window.clearTimeout(this.expiration)
 }
 private generate(request:ChartRequest){
  if(this.failed||typeof Worker==='undefined')return
  const last=this.request
  if(last&&request.id===last.id&&request.low===last.low){
   if(this.worker||separation(request.sun,last.sun)<.014)return
  }
  this.clear()
  this.request=request
  try{
   const pending=this.worker=new Worker(new URL('./scenery.worker.ts',import.meta.url),{type:'module'})
   const failed=()=>{
    if(pending!==this.worker)return
    this.clear();this.failed=true
   }
   pending.onerror=event=>{event.preventDefault();failed()}
   pending.onmessageerror=failed
   pending.onmessage=({data}:{data:ChartData|null})=>{
    if(pending!==this.worker)return
    if(!data||data.id!==request.id){failed();return}
    pending.terminate()
    this.worker=undefined
    this.result=data
    this.expiration=window.setTimeout(()=>this.clear(),90000)
   }
   pending.postMessage(request)
  }catch{this.clear();this.failed=true}
 }
 preview(id:ImperiumId,low:boolean,light:LocalLight){
  window.clearTimeout(this.timer)
  this.timer=window.setTimeout(()=>{
   // The atlas can preview a different epoch while the actual flight
   // remains paused. Do not advance its ephemeris for a thumbnail.
   const e=new Ephemeris()
   e.at(lightEpoch(id,light))
   this.generate({id,low,sun:localSun(e,id)})
  },420)
 }
 cancelPreview(){
  window.clearTimeout(this.timer)
  window.clearTimeout(this.expiration)
  this.expiration=window.setTimeout(()=>this.clear(),2000)
 }
 approach(f:Flight,low:boolean){
  const approach=f.guidance?.arrival
  if(!approach||approach.dropping||f.d.alt>155000||approach.range>350000||f.d.vr>=0||f.paused)return
  const id=approach.id
  this.generate({id,low,sun:localSun(f.e,id)})
 }
 consume(f:Flight,id:ImperiumId,low:boolean){
  const chart=this.result
  this.clear()
  if(chart&&chart.id===id&&chart.low===low&&separation(chart.sun,localSun(f.e,id))<.021)return chart
 }
}
