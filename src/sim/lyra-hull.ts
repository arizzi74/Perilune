import {clamp,mix} from './math'

// Body-space cross sections shared by the rendered loft and its work deck.
export const lyraHull:Array<[z:number,x:number,y:number,width:number,height:number]>=[
 [-102,0,1,1.3,1.65],[-93,0,1,9,6.1],[-81,0,4,14,9.3],[-66,0,6,16,10.5],
 [-50,0,6,17.4,11.3],[-29,0,3,18.3,10.4],[-3,0,0,16.3,13.3],[25,0,0,17.4,14.4],
 [47,0,-2,18.3,14.5],[66,0,-3,14.1,12.3],[88,0,-3,10,9]
]
export const lyraFacets=16

// Follow the flat panels of the upper shell, including the ridge on which
// the rescue collar sits. Interpolate between adjacent longitudinal frames.
export function lyraRoof(x:number,z:number){
 let i=1
 while(i<lyraHull.length-1&&lyraHull[i][0]<z)i++
 const a=lyraHull[i-1],b=lyraHull[i],t=clamp((z-a[0])/(b[0]-a[0]))
 const y=mix(a[2],b[2],t),w=mix(a[3],b[3],t),h=mix(a[4],b[4],t)
 const u=clamp(Math.abs(x)/w),step=2*Math.PI/lyraFacets
 const mid=(Math.min(lyraFacets/4-1,Math.floor(Math.asin(u)/step))+.5)*step
 return y+h*(Math.cos(step*.5)-u*Math.sin(mid))/Math.cos(mid)
}
