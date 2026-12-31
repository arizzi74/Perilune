import {type Flight} from '../../sim/flight'
import {orient,v} from '../../sim/math'
import {parkingAltitude} from '../../sim/carrier'
import {instruments} from '../../sim/telemetry'
import {type MapJump} from '../../sim/map-jump'
import {type Id,orbitHeight,systems} from '../../sim/world'
import {Jump} from '../../sim/warp'
import {lightYear} from '../galaxy/spatial'
import {isContact,copyDeep,deepPosition,deepSeparation,validDeep,withContactExchange,type DeepState,type WarpFactor} from './model'
import {galaxyDistance} from './plot'

// Only fresh flights may start at a bookmark. Navigation during a flight
// always goes through Flight.navigate, with its normal departure interlocks.
export function startDeep(f:Flight,d:DeepState){
 if(!validDeep(d,true))return false
 const s=f.s
 s.place('sun',deepPosition(d),v(),orient(v(...d.focus),v(0,1)))
 s.deep=copyDeep(d);s.deep.entered=f.time;s.control='hold'
 if(isContact(d.id))s.fieldLevel=0
 f.d=instruments(s,f.e)
 f.target='earth'
 f.events=[]
 return true
}
export function deepJump(data:DeepState,factor:WarpFactor=5):MapJump{
 return {target:systems.sol.main,frame:'sun',p:deepPosition(data),u:v(),deep:copyDeep(data),factor}
}
export function flyDeep(f:Flight,d:DeepState,factor:WarpFactor=5){
 const point=deepJump(withContactExchange(f.s.deep,d,f.time),factor)
 return f.navigate('warp',point.target,undefined,undefined,point)
}

export function atlasWarpDistance(f:Flight,destination:Id|DeepState,factor:WarpFactor){
 const {s,e}=f
 if(typeof destination==='string'){
  const altitude=s.vehicle==='pl01'?orbitHeight(destination,undefined):parkingAltitude(destination,s.vehicle)
  return new Jump(s,e,destination,altitude,undefined,undefined,factor).distance
 }
 const from=s.deep
 return from?deepSeparation(from,destination):galaxyDistance(f,destination)*lightYear
}
