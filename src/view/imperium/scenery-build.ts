import type {ImperiumId} from '../../imperium/worlds'
import {worldOf} from '../../imperium/orbits'
import {districts} from '../../imperium/districts'
import {ImperiumSite} from './index'
import {takeWeathering,type SunDirection} from './site'
import {cityBuffers,type City} from './scenery'
import {buildRelief} from './terrain-grid'

export type ChartRequest={id:ImperiumId,low:boolean,sun:SunDirection}
export type ChartData=ReturnType<typeof buildChart>

// All the large arrays are transferred, never copied. Release each
// district's non-static props before constructing the next scene.
export function buildChart({id,low,sun}:ChartRequest){
 const world=worldOf(id),cities:City[]=[]
 for(const place of id==='arrakis'?districts:districts.slice(0,1)){
  const site=new ImperiumSite(world,sun,place.id)
  cities.push(cityBuffers(site.group,site.sunDepth,site.roof))
  site.dispose()
 }
 return {id,sun,low,cities,grid:buildRelief(world,low),textures:takeWeathering()}
}

export function chartBuffers(packet:ChartData|City){
 const transfers=new Set<ArrayBuffer>()
 function visit(value:unknown){
  if(ArrayBuffer.isView(value))transfers.add(value.buffer as ArrayBuffer)
  else if(value&&typeof value==='object')for(const v of Object.values(value))visit(v)
 }
 visit(packet)
 return [...transfers]
}
