import test from 'node:test'
import assert from 'node:assert/strict'
import {context,validate,history,pilotIntent} from '../src/ai/planner.mjs'

test('Command model cannot execute an arbitrary operation',()=>{
 assert.throws(()=>validate({action:'invalid'}))
 assert.equal(validate({action:'orbit',target:'mars'}).target,'mars')
 assert.throws(()=>validate({action:'orbit',target:'atlantis'}))
 assert.throws(()=>validate({action:'camera',mode:'remote'}))
 const order=validate({action:'orbit',target:'io',message:'Fly',amount:1e10,other:'field'})
 assert.deepEqual(order,{action:'orbit',target:'io',message:'Fly',mode:null,amount:1800000,inclination:null})
})
test('Limit client state and conversation before sending to models',()=>{
 const state=context({phase:'Entry',foo:'test',speedKmS:12,altitudeKm:Infinity})
 assert.deepEqual(state,{phase:'Entry',speedKmS:12})
 const prev=history(Array(10).fill({role:'system',content:'x'.repeat(1000)}))
 assert.equal(prev.length,6)
 assert.equal(prev[0].role,'assistant')
 assert.equal(prev[0].content.length,350)
})
test('Inclination is a separate, bounded orbital field',()=>{
 assert.equal(validate({action:'orbit',target:'europa',inclination:0}).inclination,0)
 assert.equal(validate({action:'orbit',target:'io',inclination:90}).inclination,90)
 assert.throws(()=>validate({action:'orbit',target:'io',inclination:-1}))
 assert.throws(()=>validate({action:'orbit',target:'io',inclination:181}))
 assert.throws(()=>validate({action:'throttle',inclination:30}))
})

test('An unspecified arrival plane never inherits a departure measurement',()=>{
 const base={action:'orbit',target:'moon',amount:100,inclination:27.6}
 const request='Computer, take me into a low orbit around the Moon.'
 for(const inclinationSource of [undefined,null,'27.6','low orbit','Moon']){
  assert.equal(pilotIntent({...base,inclinationSource},request).inclination,null)
 }
 assert.equal(pilotIntent({...base,inclinationSource:'27.6 degrees'},'Orbit at 27.6 degrees').inclination,27.6)
 for(const [text,deg] of [['Set a polar orbit',90],['Geostationary orbit around Earth',0],['Orbita polare su Europa',90],['Inclinazione di trentadue gradi',32],['我想要赤道轨道',0]] as const){
  assert.equal(pilotIntent({...base,inclination:deg,inclinationSource:text},text).inclination,deg)
 }
})

test('The computer can request canopy operation and read the measured heat peak',()=>{
 assert.equal(validate({action:'chute',mode:'on'}).mode,'on')
 assert.equal(validate({action:'entryData'}).action,'entryData')
 assert.deepEqual(context({peakHeatFluxKW:445.5,unknown:20}),{peakHeatFluxKW:445.5})
})

test('An explicit atmosphere request resolves on the named planet, including spoken names',()=>{
 const command={action:'answer',target:null,amount:16}
 for(const text of ['Enter the atmosphere of Kepler-16 b.','Dive into Kepler-16b’s atmosphere!','Computer, descend into Kepler sixteen bee atmosphere','Start atmospheric entry at Kepler 16 B']){
  const result=pilotIntent(command,text)
  assert.equal(result.target,'kepler16b')
  assert.equal(result.action,'entry')
  assert.equal(result.amount,null)
 }
 assert.equal(pilotIntent(command,'Enter the atmosphere of Earth').target,'earth')
 assert.equal(pilotIntent(command,'Enter Jupiter’s atmosphere').target,'jupiter')
 assert.equal(pilotIntent(command,'Enter the atmosphere','kepler16b').target,'kepler16b')
 for(const text of ['Enter the atmosphere of Kepler-16 b?','Never enter Jupiter’s atmosphere','Do not enter the atmosphere of Earth','Could we land on Draugr?','If I enter Jupiter what would happen?']){
  assert.equal(pilotIntent({action:'entry',target:'earth'},text).action,'answer')
 }
})

test('Questions and negations cannot trigger actuators or a maneuver proposed by the model',()=>{
 for(const data of [{action:'land',target:'moon'},{action:'throttle',amount:75},{action:'gear',mode:'on'}]){
  for(const sentence of ['Can you briefly explain the orbit?', 'Please describe the landing sequence.',
   'Could you tell me my current altitude?', 'Would you recommend lowering my landing gear?',
   'Why did we slow down', 'When should I adjust the throttle', 'Please do not land', 'Could you avoid landing?']){
   assert.equal(pilotIntent(data,sentence).action,'answer',sentence)
  }
 }
 assert.equal(pilotIntent({action:'orbit',target:'moon'},'Could you orbit the Moon?').action,'orbit')
})
