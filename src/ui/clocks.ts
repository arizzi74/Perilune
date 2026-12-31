import {Flight} from '../sim/flight'
import {B,FrontierId,frontierIds,isFrontier,companionRadii} from '../sim/world'
import {distantRate,JULIAN_YEAR,KERR_REFERENCE_RATE,KERR_REFERENCE_RADIUS} from '../sim/clocks'
import {elapsed,fmt,icon,$} from './icons'
import {thumb} from './layout'

function duration(value:number){
 // Round to the nearest millisecond before separating out Julian years.
 const seconds=Math.round(value*1000)/1000,years=Math.floor(seconds/JULIAN_YEAR)
 const remainder=seconds-years*JULIAN_YEAR
 if(!years)return elapsed(remainder)+'.'+String(Math.round(remainder*1000)%1000).padStart(3,'0')
 return fmt(years)+(years===1?' year':' years')+(remainder>=1?' '+elapsed(remainder):'')
}
const intervals=[['live','Live'],['1','1 sec'],['60','1 min'],['3600','1 hour']]
export class Clocks{
 private site:FrontierId='miller'
 private start=0
 private preset='live'
 private next=0
 open(f:Flight){
  this.site=isFrontier(f.d.id)?f.d.id:'miller'
  this.start=f.elapsed;this.preset='live'
 }
 select(f:Flight,setting:string){
  const site=frontierIds.find(id=>id===setting)
  if(site)this.site=site
  else if(intervals.some(([key])=>key===setting)){
   this.preset=setting
   if(setting==='live')this.start=f.elapsed
  }
 }
 html(){
  const site=this.site,rate=distantRate(site)
  const button=(key:string,label:string,selected:boolean)=>
   '<button data-action="compare/'+key+'" aria-pressed="'+selected+'">'+label+'</button>'
  return '<div class="clock-sites" role="group" aria-label="Reference planet">'+frontierIds.map(id=>
   button(id,'<img src="'+thumb(id)+'" alt="">'+B[id].name,id===site)).join('')+'</div>'+
   '<div class="clock-card">'+
    '<div class="clock-line"><small>'+B[site].name+' · local interval</small><span>'+companionRadii[site]+' Rₛ</span></div>'+
    '<output id="local-clock"></output>'+
    '<div class="clock-line"><small>Distant observer</small><span>'+fmt(rate,5)+'×</span></div>'+
    '<output id="distant-clock"></output></div>'+
   '<div class="clock-presets" role="group" aria-label="Local time interval">'+intervals.map(([key,label])=>
    button(key,key==='live'?icon('RotateCcw',14)+' Live':label,key===this.preset)).join('')+'</div>'+
   '<p>Live starts a stopwatch at the simulation speed. Choose an interval to compare clocks without advancing your flight.</p>'+
   '<div class="clock-card extreme"><div class="clock-line"><small>Extreme spin · comparison</small><span>'+fmt(KERR_REFERENCE_RATE)+'×</span></div>'+
   '<output id="kerr-clock"></output><div class="clock-legend">Distant time for the same local interval</div></div>'+
   '<p>One hour would equal seven years for a separate orbit at '+fmt(KERR_REFERENCE_RADIUS,7)+' GM/c² around a nearly maximally spinning black hole. The flight chart uses a spherical model and places the three planets farther out.</p>'+
   '<p>Both estimates use circular orbits and ignore the planet’s own gravity and rotation.</p>'
 }
 update(f:Flight,force=false){
  if(!force&&(this.preset!=='live'||performance.now()<this.next))return
  this.next=performance.now()+95
  const t=this.preset==='live'?Math.max(0,f.elapsed-this.start):Number(this.preset)
  for(const [id,value] of [['local-clock',t],['distant-clock',t*distantRate(this.site)],['kerr-clock',t*KERR_REFERENCE_RATE]] as const){
   const el=$('#'+id),str=duration(value)
   if(el&&el.textContent!==str)el.textContent=str
  }
 }
}
