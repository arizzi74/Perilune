// Identify the source shared by the two renderers. Only the small integer
// variant key is recomputed when the active atmosphere changes in flight.
const sources=new Map()
function sourceID(s){
 let cached=sources.get(s)
 if(cached!==undefined)return cached
 let x=0x811c9dc5
 for(let i=0;i<s.length;i++)x=Math.imul(x^s.charCodeAt(i),0x01000193)
 cached=s.length.toString(36)+'-'+(x>>>0).toString(36)
 sources.set(s,cached)
 return cached
}
export function signature(vertex,fragment,defines,points){
 const state=Object.keys(defines).sort().map(k=>k+'='+defines[k]).join(',')
 return [sourceID(vertex),sourceID(fragment),state,points?1:0].join(':')
}
