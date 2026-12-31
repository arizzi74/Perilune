import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {cloudSeed,seedSize} from '../src/view/cloud-seed'

test('the first storm frame already contains the same coherent banks as the fine cloud field',()=>{
 const abridged=cloudSeed(),fine=readFileSync(new URL('../public/maps/cells.bin',import.meta.url))
 assert.deepEqual(abridged,cloudSeed())
 assert.equal(abridged.length,2*seedSize**3)
 const texel=(i:number)=>Math.floor((i+.5)*96/seedSize)
 // Compare the cell centres in physical coordinates. The erosion channel
 // deliberately omits the smallest scale of the streamed volume.
 for(let c=0;c<2;c++){
  let a=0,b=0,aa=0,bb=0,ab=0
  for(let i=0;i<seedSize**3;i++){
   const x=texel(i%seedSize),y=texel(Math.floor(i/seedSize)%seedSize)
   const z=texel(Math.floor(i/(seedSize*seedSize)))
   const low=abridged[2*i+c],high=fine[2*(x+96*(y+96*z))+c]
   a+=low;b+=high;aa+=low*low;bb+=high*high;ab+=low*high
  }
  const n=seedSize**3
  const correlation=(ab-a*b/n)/Math.sqrt((aa-a*a/n)*(bb-b*b/n))
  assert.ok(correlation>(c===0?.97:.80))
  assert.ok(Math.abs(a-b)/n<4)
 }
})
