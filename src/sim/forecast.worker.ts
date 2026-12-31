import {forecast,Request} from './forecast'
import {terrainLayers} from './geodata'
import {coastTrack,type CoastRequest} from './coast-map'
self.onmessage=async({data}:{data:Request|CoastRequest})=>{
 try{
  // Only terrestrial relief and the Moon use the raster height maps.
  // Local and interstellar flight plans elsewhere are fully procedural.
  const {seed:{body:{primary}}}=data
  const target='coast' in data?primary:data.course.target
  if(primary==='earth'||primary==='moon'||target==='earth'||target==='moon')await Promise.all(terrainLayers())
  self.postMessage('coast' in data?coastTrack(data.seed):forecast(data))
 }catch{
  self.postMessage(null)
 }
}
