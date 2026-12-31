import {hasAir,isGiant,AirId} from './catalog'
import type {Instruments} from './telemetry'
import type {Craft} from './ship'

export type EntryPoint={
 t:number,alt:number,air:number,mach:number,vr:number,load:number,heat:number,
 pressure:number,dynamic:number,temp:number,hull:number,density:number,chute:number,wind:number
}

// Flight-local atmospheric data only. Keep extrema from the actual integration
// steps even when downsampling a long coast through the upper atmosphere.
export class EntryRecord{
 world?:AirId
 start=0
 interval=.5
 private rows:EntryPoint[]=[]
 hottest?:EntryPoint
 heaviest?:EntryPoint
 active=false
 private last=-Infinity
 get count(){return this.rows.length}
 observe(time:number,d:Instruments,s:Craft,final=false){
  if(!hasAir(d.id)||d.alt>(d.id==='jupiter'?1028600:d.b.atmos)+.001){
   this.active=false
   return
  }
  // Keep the most recent descent available through liftoff.
  if(!isGiant(d.id)&&!this.active&&d.vr-d.surfaceRate>=-.05)return
  if(!this.active||this.world!==d.id){
   this.world=d.id;this.start=time;this.rows=[];this.interval=.5;this.active=true
   this.hottest=this.heaviest=undefined;this.last=-Infinity
  }
  const t=time-this.start
  const heat=!this.hottest||d.heat>this.hottest.heat
  const load=!this.heaviest||s.load>this.heaviest.load
  const keep=final||t-this.last>=this.interval||this.rows.at(-1)?.chute!==s.chuteStage
  if(!keep&&!heat&&!load)return
  const point={t,alt:d.alt,air:d.airspeed,mach:d.mach,vr:d.vr,load:s.load,heat:d.heat,
   pressure:d.air.pressure,dynamic:d.pressure,temp:d.air.temperature,hull:s.skin,density:d.air.density,chute:s.chuteStage,wind:d.wind}
  if(heat)this.hottest=point
  if(load)this.heaviest=point
  if(keep){
   if(t>this.last)this.rows.push(point)
   this.last=t
   if(this.rows.length>6400){
    // Do not lose brief pilot chute deployments on multi-hour descents.
    this.rows=this.rows.filter((point,i,rows)=>!(i%2)||i===rows.length-1||point.chute!==rows[i-1].chute)
    this.interval*=2
   }
  }
  if(final)this.active=false
 }
 series(){
  const output=this.rows.slice()
  for(const p of [this.hottest,this.heaviest]){
   if(!p)continue
   let left=0,right=output.length
   while(left<right){
    const i=(left+right)>>1
    if(output[i].t<p.t)left=i+1
    else right=i
   }
   if(output[left]?.t!==p.t)output.splice(left,0,p)
  }
  return output
 }
 csv(){
  const header='world,mission_time_s,entry_time_s,altitude_m,airspeed_m_s,mach,radial_m_s,load_g,heat_flux_W_m2,static_pressure_Pa,dynamic_pressure_Pa,air_K,skin_K,density_kg_m3,chute_stage,east_wind_m_s'
  const lines=this.series().map(p=>this.world+','+[this.start+p.t,p.t,p.alt,p.air,p.mach,p.vr,p.load,p.heat,p.pressure,p.dynamic,p.temp,p.hull,p.density,p.chute,p.wind].map(n=>Number(n.toPrecision(10))).join(','))
  return [header,...lines].join('\r\n')+'\r\n'
 }
}
