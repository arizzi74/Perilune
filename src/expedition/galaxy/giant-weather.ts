import {TAU} from '../../sim/math'
import {surveyWind} from '../../sim/giants'
import {galaxyPlanets,knownGiant} from './registry'

// An illustrative oval embedded in its own latitude's jet. The same
// center drives the cloud shader and the daylight camera, including at
// the longitude seam and during independent weather time-lapse.
export function stormCenter(id:string,time:number){
 if(!knownGiant(id))return
 const p=galaxyPlanets.get(id)!
 const lat=(p.cloud<-.005?-1:1)*(.19+.49*p.tint)
 const rate=surveyWind(id,lat)/(TAU*p.radius*Math.cos(lat))
 const u=p.cover+time*rate
 return {u:u-Math.floor(u),v:.5+lat/Math.PI,size:.023+.021*p.cover,temperature:p.temperature}
}
