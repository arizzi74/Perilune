import {type Id,isFrontier,isGiant} from '../sim/world'
import {giantScale} from '../sim/giants'

// Same drawing boundary for the orbital and volumetric shaders in both
// backends. Altitude is in metres relative to the reference ellipsoid.
export function atmosphereRange(id:Id){
 return id==='earth'?110000:isGiant(id)?370000*giantScale(id):isFrontier(id)?40000:0
}

// Predict only a nearby crossing in the direction of travel. At high time
// compression bound the look-ahead so a remote orbit stays cheap.
export function approachingLayer(height:number,limit:number,vertical:number,rate:number){
 if(!limit||Math.abs(vertical)<1)return false
 const remaining=height-limit
 if(remaining>=0?vertical>=0:vertical<=0)return false
 const travel=Math.abs(vertical)*Math.max(1,rate)*12
 return Math.abs(remaining)<=Math.min(limit*1.25,Math.max(8500,travel))
}
