import {otherGiant,giantThermal,OtherGiant} from './survey'
import {smooth} from './math'
import type {Key} from './catalog'

// 1 bar scale heights for the cloud volume and palettes. The dynamics
// integrate pressure separately, using the local acceleration with depth.
export const giantTypes:Record<string,[number,number]>={
 jupiter:[0,26.4],saturn:[1,59.5],uranus:[2,27.7],neptune:[3,19.1],
 kepler16b:[9,67],wasp12b:[4,940],hr8799b:[5,39],hr8799c:[6,27],
 hr8799d:[7,29],hr8799e:[8,25],toi700c:[3,100],cancrib:[11,150],cancric:[11,100],cancrid:[1,60],cancrif:[3,100],hd189733b:[10,240],betapicb:[5,40],betapicc:[6,40],betapicd:[7,40]
}
export const giantType=(id:Key)=>giantTypes[id]?.[0]??0
export const giantScale=(id:Key)=>(otherGiant(id)?giantThermal[id]!.scale/1000:giantTypes[id]?.[1]??26.4)/26.4

// Eastward speed relative to the bulk rotation, in m/s. These are the
// illustrative cloud-top jets used by giantWind in weather.frag. The
// latitude structure and vertical extent are unknown on these planets.
export function surveyWind(id:OtherGiant,lat:number){
 const type=giantType(id),a=Math.abs(lat)
 const jet=(width:number)=>Math.exp(-((a/width)**2))
 if(type===1)return 408*jet(.31)+73*Math.cos(lat*26)+34*Math.sin(lat*55)
 if(type===3)return -386+691*smooth(a,.14,1.11)+81*Math.sin(14*a)
 if(type===4)return 2850*jet(.61)+361*Math.cos(11*lat)
 if(type===10)return 2070*jet(.68)+344*Math.cos(17*lat)
 if(type===11)return 253*jet(.31)+83*Math.sin(lat*26)+51*Math.cos(lat*43)
 const k=type-4
 return 248*Math.cos(lat*(9+k)+k*.35)+87*Math.sin(lat*(24+k*3))+147*jet(.26)
}
