import {worldOf} from '../../imperium/orbits'
import {buildVernii} from './hall'
import {buildChart,chartBuffers,type ChartRequest} from './scenery-build'

self.onmessage=({data}:{data:ChartRequest|'vernii'})=>{
 try{
  const result=data==='vernii'?buildVernii(worldOf('ix')):buildChart(data)
  self.postMessage(result,{transfer:chartBuffers(result)})
 }catch{self.postMessage(null)}
}
