import test from 'node:test'
import assert from 'node:assert/strict'
import sharp from 'sharp'
import bounds from '../src/view/ring-bounds.json'
import {B} from '../src/sim/world'
import {saturnRingRisk} from '../src/sim/saturn-rings'
import {v,tangent,cross} from '../src/sim/math'

// The shader reads the red channel as face-on opacity and samples from
// inner to outer edge. Test the final packed profiles in physical units.
async function opacity(id:keyof typeof bounds){
 const [inner,outer]=bounds[id]
 assert.ok(inner>B[id].r/1000&&outer>inner)
 const {data,info}=await sharp('public/maps/'+id+'-rings.png').raw().toBuffer({resolveWithObject:true})
 assert.equal(info.height,1)
 assert.equal(info.channels,3)
 return (km:number)=>data[3*Math.floor(info.width*(km-inner)/(outer-inner))]/255
}

test('Saturn profile preserves the Cassini Division, Encke gap and F ring',async()=>{
 const sample=await opacity('saturn')
 assert.ok(sample(110000)>.6)
 assert.ok(sample(119300)<.08)
 assert.ok(sample(128000)>.22)
 assert.ok(sample(133580)<.02)
 assert.ok(sample(137000)<.01)
 assert.ok(sample(140220)>.13)
})

test('Thin ice-giant rings resolve individually and the Jovian dust band stays faint',async()=>{
 const uranus=await opacity('uranus'),neptune=await opacity('neptune'),jupiter=await opacity('jupiter')
 assert.ok(uranus(44718)>.1&&uranus(51149)>uranus(44718)&&uranus(48000)<.02)
 assert.ok(neptune(53200)>.1&&neptune(62933)>neptune(53200)&&neptune(57800)<.02)
 assert.ok(jupiter(127000)>jupiter(110000)&&jupiter(127000)<.03)
})

test('Circular Saturn previews distinguish inclined crossings from coplanar ring orbits',()=>{
 const pole=B.saturn.pole
 const n=tangent(v(1),pole),pro=cross(pole,n)
 const point=(km:number)=>n.clone().multiplyScalar(km*1000)
 const r=saturnRingRisk(point(104000),pro)
 assert.equal(r?.band,'B')
 assert.equal(r?.node,undefined)
 const crossing=saturnRingRisk(point(125000),pro.clone().applyAxisAngle(n,.52))
 assert.equal(crossing?.band,'A')
 assert.ok(crossing?.node)
 assert.ok(Math.abs(crossing.node.dot(pole))<1e-6)
 assert.ok(Math.abs(crossing.node.length()-125e6)<1e-6)
 assert.equal(saturnRingRisk(point(87510),pro)?.band,'C')
 for(const km of [65000,87399,119300,133580,137000,240000])assert.equal(saturnRingRisk(point(km),pro),undefined)
})
