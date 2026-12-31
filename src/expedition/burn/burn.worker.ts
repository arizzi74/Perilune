import {terrainLayers} from '../../sim/geodata'
import {predictBurn,type BurnRequest} from './predict'

self.onmessage=async({data}:{data:BurnRequest})=>{
 try{
  // Lunar topography can be the first obstruction on a low pass.
  // Atmospheric predictions stop at entry, above Earth's terrain.
  if(data.seed.body.primary==='moon')await Promise.all(terrainLayers())
  self.postMessage(predictBurn(data))
 }catch{
  self.postMessage({id:data.id,error:'Could not calculate the trajectory. Reopen the planner from a steady orbit.'})
 }
}
