// The 16:9 UHD canvas is 8.29 MP. On desktop WebGPU, a sequentially sampled
// photograph can also accommodate a full 3840 × 2560 image at 3:2. Keep
// the normal animation and mobile budgets unchanged.
export const framePixelLimit=8550000
export const photoPixelLimit=(mobile:boolean)=>mobile?framePixelLimit:3840*2560

export function photoSize(aspect:number,requested:number,maxTexture:number,area:number){
 if(!Number.isFinite(aspect)||aspect<=0||Math.min(requested,maxTexture,area)<2)throw Error('Invalid photograph size')
 const short=Math.min(aspect,1/aspect)
 const longest=Math.floor(Math.min(maxTexture,requested,Math.sqrt(area/short)))
 const other=Math.min(Math.round(longest*short),Math.floor(area/longest))
 if(other<2)throw Error('Invalid photograph aspect')
 return aspect>=1?{width:longest,height:other}:{width:other,height:longest}
}
