import {test} from 'node:test'
import assert from 'node:assert/strict'
import {atmosphereRange,approachingLayer} from '../src/view/atmosphere-range'
import {giantScale} from '../src/sim/giants'

test('cloud lighting retains the flight renderer’s atmosphere boundaries',()=>{
 assert.equal(atmosphereRange('earth'),110000)
 for(const id of ['jupiter','saturn','uranus','neptune','kepler16b'] as const){
  assert.equal(atmosphereRange(id),370000*giantScale(id))
 }
 for(const id of ['miller','mann','edmunds'] as const)assert.equal(atmosphereRange(id),40000)
 assert.equal(atmosphereRange('io'),0)
 assert.equal(atmosphereRange('moon'),0)
})

test('warm the next cloud shader in either direction without warming distant or stable orbits',()=>{
 assert.equal(approachingLayer(116e3,110e3,-180,1),true)
 assert.equal(approachingLayer(116e3,110e3,180,1),false)
 assert.equal(approachingLayer(104e3,110e3,180,1),true)
 assert.equal(approachingLayer(104e3,110e3,-180,1),false)
 assert.equal(approachingLayer(109e3,110e3,-.25,1),false)
 assert.equal(approachingLayer(160e3,110e3,-200,50),true)
 assert.equal(approachingLayer(420e3,110e3,-200,50000),false)
 assert.equal(approachingLayer(640e3,370e3,-49800,1),true)
 assert.equal(approachingLayer(8,0,-15,1),false)
})
