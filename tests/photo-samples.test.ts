import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Matrix4,Vector4} from 'three'
import {photoSamples,offsetProjection,photoSampling} from '../src/webgpu/photo-samples'
import type {FlightFrame} from '../src/webgpu/abi'

test('The still camera samples each pixel at eight balanced subpixel locations',()=>{
 assert.equal(photoSamples.length,8)
 for(const axis of [0,1]){
  const values=photoSamples.map(v=>v[axis])
  assert.deepEqual(values.sort((a,b)=>a-b),[-7,-5,-3,-1,1,3,5,7])
 }
 assert.equal(photoSamples.reduce<number>((s,[x,y])=>s+x*y,0),0)
})

test('Subpixel shifts preserve depth, shadow matrix and the off-axis perspective at every range',()=>{
 const width=3840,height=2400
 for(const projection of [new Matrix4().makePerspective(-.22,.13,.11,-.14,.1,1e6),new Matrix4().makeOrthographic(-9,6,6,-5,.1,1e6)]){
  projection.multiply(new Matrix4().makeRotationY(.27))
  const packed=new Float32Array(40).fill(13)
  packed.set(projection.elements,4)
  const base=new Matrix4().fromArray(packed,4)
  for(const sample of photoSamples){
   const b=packed.slice()
   offsetProjection(b,4,sample,width,height)
   const shifted=new Matrix4().fromArray(b,4)
   assert.ok([...b.slice(0,4),...b.slice(20)].every(n=>n===13))
   for(const z of [-1,-100,-1e5]){
    const a=new Vector4(.1,.2,z,1),p=a.clone().applyMatrix4(base),q=a.clone().applyMatrix4(shifted)
    assert.equal(q.w,p.w)
    assert.equal(q.z,p.z)
    assert.ok(Math.abs((q.x-p.x)*width/(2*p.w)-sample[0]/16)<.0001)
    assert.ok(Math.abs((q.y-p.y)*height/(2*p.w)-sample[1]/16)<.0001)
   }
  }
 }
})

test('Desktop photos alone use the linear accumulator and only when MSAA is unavailable',()=>{
 const frame={quality:'high',photograph:true} as FlightFrame
 for(const quality of ['high','auto','low'])for(const photograph of [false,true]){
  for(const mobile of [false,true])for(const samples of [1,4])for(const local of [false,true]){
   assert.equal(photoSampling({...frame,photograph,quality},mobile,samples,local),
    quality!=='low'&&photograph&&!mobile&&samples===1&&local)
  }
 }
})
