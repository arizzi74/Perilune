import test from 'node:test'
import {strict as assert} from 'node:assert'
import {framePixelLimit,photoPixelLimit,photoSize} from '../src/expedition/optics/resolution'

test('Desktop 4K photographs preserve 16:9, 16:10, 3:2 and MacBook framing without WebGL fallback',()=>{
 const budget=photoPixelLimit(false)
 for(const [w,h] of [[3840,2160],[3840,2400],[3840,2560],[3840,2494]]){
  assert.deepEqual(photoSize(w/h,3840,8192,budget),{width:w,height:h})
  assert.deepEqual(photoSize(h/w,3840,8192,budget),{width:h,height:w})
 }
 assert.ok(3840*2400>framePixelLimit)
 assert.deepEqual(photoSize(1512/982,3840,4096,budget),{width:3840,height:2494})
})
test('Mobile and unusual viewport shapes fit both texture limits and area including pixel rounding',()=>{
 assert.equal(photoPixelLimit(true),framePixelLimit)
 for(const budget of [photoPixelLimit(true),photoPixelLimit(false)]){
  for(const max of [2048,4096])for(const requested of [1920,3840])for(let n=100;n<4010;n++){
   const aspect=n/1000
   const {width,height}=photoSize(aspect,requested,max,budget)
   assert.ok(width*height<=budget&&Math.max(width,height)<=Math.min(requested,max))
   assert.ok(Math.abs(width-height*aspect)<=Math.max(aspect,1)+.0001)
   const longest=Math.min(max,requested)
   if(longest**2*Math.min(aspect,1/aspect)<=budget)assert.equal(Math.max(width,height),longest)
  }
 }
 assert.throws(()=>photoSize(0,3840,4096,framePixelLimit))
})
