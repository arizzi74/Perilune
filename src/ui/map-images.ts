import {isGalaxyBody} from '../expedition/galaxy/ids'
import {imperialBody} from '../imperium/orbits'
import type {Id} from '../sim/world'

// Generated systems have up to two stars and seven planets. Leave room
// for both ends of a route and several recent thumbnail pages. At the
// largest sizes (144 and 576 px), these slots use at most 30 MiB of RGBA.
export const chartImageLimits={thumbnail:48,globe:20} as const

// Only on-demand systems count against the budget. The default
// catalog can be drawn together on one chart without evicting itself.
export class ChartImages<T=HTMLImageElement> extends Map<Id,T>{
 private recent=new Set<Id>()
 constructor(private limit:number){super()}
 override get(id:Id){
  if(this.recent.delete(id))this.recent.add(id)
  return super.get(id)
 }
 override set(id:Id,image:T){
  if(isGalaxyBody(id)||imperialBody(id)){
   this.recent.delete(id)
   this.recent.add(id)
   if(this.recent.size>this.limit)this.delete(this.recent.values().next().value!)
  }
  return super.set(id,image)
 }
 override delete(id:Id){
  this.recent.delete(id)
  return super.delete(id)
 }
 override clear(){
  this.recent.clear()
  super.clear()
 }
}
