import {integratedIds,frontierIds,type Id,type Key} from '../sim/world'

// The high-resolution mosaics are streamed only for an observed world.
// All other bodies use their own local surface or cloud shader.
export const primeMaps=[...integratedIds,'draugr','poltergeist','phobetor',...frontierIds]
export const newMaps=new Set<string>('mercury venus venusclouds mars pluto enceladus dione rhea iapetus tethys titan triton charon ceres vesta phobos'.split(' '))
export const mapped=(id:string)=>primeMaps.includes(id)||newMaps.has(id)

// The opening shows the destination before the ship reaches it. Start its
// texture request alongside the departure map. Open space has no surface.
export function flightMaps(primary:Key,target:Id|undefined,passage?:{frame:Key,crossed:boolean}){
 const frame=passage&&!passage.crossed?passage.frame:undefined
 const other=frame&&frame!=='sun'?frame:target
 if(primary==='sun')return frame&&frame!=='sun'?{body:frame}:undefined
 return {body:primary,other:other===primary?undefined:other}
}
