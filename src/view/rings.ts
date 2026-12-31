import {TextureLoader,Vector2,type IUniform} from 'three'
import {B,Id} from '../sim/world'
import bounds from './ring-bounds.json'

// Only the four ringed systems need an extra sampler. A trilinear
// one-row texture filters radial structure over each pixel's footprint.
type RingId=keyof typeof bounds
const ringed=(id:Id):id is RingId=>Object.hasOwn(bounds,id)
export const ringExtent=(id:Id)=>ringed(id)?bounds[id][1]*1000/B[id].r:1
export function ringUniforms(id:Id):Record<string,IUniform>{
 if(!ringed(id))return {}
 const [inner,outer]=bounds[id]
 const limits=new Vector2(inner,outer).multiplyScalar(1000/B[id].r)
 const profile=new TextureLoader().load(import.meta.env.BASE_URL+'maps/'+id+'-rings.png')
 return {ringLimits:{value:limits},ringProfile:{value:profile}}
}
