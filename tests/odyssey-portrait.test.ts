import {test} from 'node:test'
import assert from 'node:assert/strict'
import {jovianDiameter,jovianPortrait,paintJovianDisc} from '../src/odyssey/portrait'
import {ENCLOSURE,SECOND_SUN} from '../src/odyssey/state'

const frame=(age:number,guided=false)=>jovianPortrait({
 time:146000+age,odyssey:{since:146000,chapter:'jupiter',guided}
})

test('Jupiter’s portrait follows the saved encounter clock and restores the ordinary globe',()=>{
 assert.equal(jovianPortrait({time:146000}),undefined)
 assert.equal(jovianPortrait({time:146000,odyssey:{since:0,chapter:'moon',guided:true}}),undefined)
 assert.equal(frame(0),undefined)
 assert.equal(frame(28)?.phase,'swarm')
 assert.deepEqual(frame(28),frame(28,true))
 assert.equal(frame(ENCLOSURE-1)?.phase,'eclipse')
 assert.equal(frame(ENCLOSURE)?.phase,'ignition')
 assert.equal(frame(SECOND_SUN)?.phase,'star')
 assert.deepEqual(frame(SECOND_SUN),frame(1e8))
})

test('The colony covers the disc before a luminous flash and a settled golden photosphere',()=>{
 const render=(age:number)=>{
  const pixels=new Uint8ClampedArray(jovianDiameter**2*4)
  paintJovianDisc(frame(age)!.frame,pixels)
  let r=0,g=0,b=0,a=0
  for(let i=0;i<pixels.length;i+=4){
   r+=pixels[i];g+=pixels[i+1];b+=pixels[i+2];a+=pixels[i+3]
  }
  assert.equal(pixels[3],0)
  assert.equal(pixels.at(-1),0)
  return {r,g,b,a}
 }
 const start=render(17),middle=render(28),dark=render(ENCLOSURE-1)
 const flash=render(ENCLOSURE+4),star=render(SECOND_SUN)
 assert.ok(start.a<middle.a&&middle.a<dark.a)
 assert.ok(dark.a>255*jovianDiameter**2*.75)
 assert.equal(dark.a,star.a)
 assert.ok(flash.b>2*star.b&&star.g>4*dark.g)
 assert.ok(star.r>star.g&&star.g>star.b)
 assert.deepEqual(middle,render(28))
})
