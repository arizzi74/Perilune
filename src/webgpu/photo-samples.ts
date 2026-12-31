import type {FlightFrame} from './abi'

// Eight symmetric strata with one sample in each row and column of an
// 8x8 grid. The axes have equal variance and zero cross correlation.
export const photoSamples=[
 [-7,-1],[-5,5],[-3,-7],[-1,3],[1,-3],[3,7],[5,-5],[7,1]
] as const
export type PhotoOffset=typeof photoSamples[number]
export type PhotoBlend=(encoder:GPUCommandEncoder,first:boolean)=>void

export function photoSampling(frame:FlightFrame,mobile:boolean,samples:number,visible:boolean){
 // Only for a deliberate large still. Keep mobile memory bounded, and
 // leave interactive rendering and the hardware MSAA path unchanged.
 return !!frame.photograph&&!mobile&&samples===1&&visible&&frame.quality!=='low'
}

// Translate the projected location by a fraction of a pixel after the
// perspective divide. Apply to a private copy of the packed matrix so
// neither the camera, the shadow map nor the frozen sky can move.
export function offsetProjection(block:Float32Array,index:number,offset:PhotoOffset,width:number,height:number){
 const x=offset[0]/(8*width),y=offset[1]/(8*height)
 for(let i=index;i<index+16;i+=4){
  const w=block[i+3]
  block[i]+=w*x
  block[i+1]+=w*y
 }
}
