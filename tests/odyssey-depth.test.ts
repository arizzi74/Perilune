import assert from 'node:assert/strict'
import {test} from 'node:test'
import {Vector3,Vector4} from 'three'
import {catalogueOrder,foregroundDisc,solarOrder} from '../src/view/sky-depth'

test('Jovian passes stay behind a foreground planet and ahead of the star catalogue',()=>{
 for(const d of [384400e3,71492e3*4.12,12e9,50e9])assert.equal(solarOrder(d),-d/1e9)
 const ranges=[50e9-1,50e9,50e9+1,90e9,100e9,120e9,750e9,900e9,4.5e12,1e13,1e15,1e17]
 for(let i=1;i<ranges.length;i++){
  const order=solarOrder(ranges[i])
  assert.ok(order>catalogueOrder)
  assert.ok(order<solarOrder(ranges[i-1]))
 }
 // Telescope conjunction with Earth at 120 Gm, well beyond the old
 // catalogue cutoff. Each extra layer is painted just after Jupiter.
 const jupiter=solarOrder(900e9),earth=solarOrder(120e9)
 for(const offset of [0,5e-9,1e-8,2e-8,4e-8])assert.ok(jupiter+offset<earth)
})

test('the foreground Sun follows the sightline and clears when the observer passes Jupiter',()=>{
 const disc=new Vector4(),ray=new Vector3(3,-4,0).normalize()
 const sun={r:120e9,ray,size:695700e3/120e9}
 foregroundDisc(disc,sun,900e9)
 assert.deepEqual(disc.toArray(),[ray.x,ray.y,ray.z,sun.size])
 for(const distance of [120e9,71492e3*4.12]){
  foregroundDisc(disc,sun,distance)
  assert.deepEqual(disc.toArray(),[0,0,0,0])
 }
 foregroundDisc(disc,sun,900e9)
 foregroundDisc(disc,undefined,900e9)
 assert.deepEqual(disc.toArray(),[0,0,0,0])
})
