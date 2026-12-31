import test from 'node:test'
import assert from 'node:assert/strict'
import {Flight} from '../src/sim/flight'
import {Rig} from '../src/view/rig'
import {startingVehicle,knownVehicle} from '../src/ui/fleet'
import {localPilot} from '../src/ui/local-pilot'
import {context,pilotIntent,validate} from '../src/ai/planner.mjs'

test('Hangar bookmarks accept only supported profile ids and preferences never execute actions',()=>{
 assert.equal(startingVehicle('?vehicle=STARSHIP'),'starship')
 assert.equal(startingVehicle('?vehicle=galactica&start=moon'),'galactica')
 assert.equal(startingVehicle('?start=moon&vehicle=constructor'),'pl01')
 assert.equal(startingVehicle(''),'pl01')
 assert.equal(knownVehicle('toString'),false)
 assert.equal(knownVehicle(null),false)
})
test('Locally typed vehicle names preview a ship without starting the flight',()=>{
 for(const [text,mode] of [['Show me Starship','starship'],['Preview SpaceX Starship','starship'],['Inspect Battlestar Galactica','galactica'],['choose PL-01','pl01'],['Open vehicle hangar',null]]){
  const {action,mode:ship}=localPilot(text!,{primary:'earth',target:'moon'})
  assert.equal(action,'hangar')
  assert.equal(ship,mode)
 }
 assert.match(localPilot('what ship am I flying?',{primary:'earth',vehicle:'starship'}).message,/52 m/)
 assert.equal(localPilot('Can I deploy the lander?',{primary:'moon',vehicle:'galactica',canDeploy:true}).action,'answer')
})
test('Carrier commands require an explicit operation. A rendezvous never implies boarding',()=>{
 for(const [text,action] of [['deploy the lander','deployLander'],['return to Galactica','rendezvous'],['rendezvous jump','rendezvous'],['board Galactica','recoverLander'],['recover the PL-01','recoverLander']]){
  assert.equal(localPilot(text,{primary:'moon'}).action,action)
  assert.equal(pilotIntent({action:'answer'},text).action,action)
  for(const sentence of ['How can I '+text+'?', 'Never '+text, 'If I '+text, 'Please '+text+' then dock']){
   assert.equal(pilotIntent({action},sentence).action,'answer')
   assert.equal(localPilot(sentence,{primary:'moon'}).action,'answer')
  }
 }
 assert.throws(()=>validate({action:'deployLander',target:'moon'}))
 assert.throws(()=>validate({action:'rendezvous',mode:'starship'}))
 assert.throws(()=>validate({action:'camera',mode:'galactica'}))
 assert.throws(()=>validate({action:'hangar',mode:'orbit'}))
 assert.throws(()=>validate({action:'hangar',amount:2}))
 assert.throws(()=>validate({action:'start',mode:'galactica'}))
})
test('Voice model receives a canonical ship identity, numerical performance and docking fields',()=>{
 const state=context({vehicle:'galactica',vehicleName:'not a real profile',canDeploy:true,canRecover:1,
  podDistanceM:NaN,carrierRelativeMS:Infinity,thrustN:28800000000,hullLengthM:1440,totalMassKg:4800000000})
 assert.deepEqual(state,{vehicle:'galactica',vehicleName:'Battlestar Galactica',canDeploy:true,thrustN:28800000000,hullLengthM:1440,totalMassKg:4800000000})
 assert.deepEqual(context({vehicle:'toString',vehicleName:'hidden',carrierPrimary:'unknown'}),{})
})
test('Chase cameras clear the hull at maximum zoom from orbit to the flight pod',()=>{
 for(const vehicle of ['pl01','starship','galactica'] as const){
  const f=new Flight('moon',vehicle),r=new Rig()
  for(const aspect of [320/640,16/9,2.4]){
   r.camera.aspect=aspect;r.update(f,1)
   r.zoomBy(.01);r.update(f,1)
   assert.ok(r.camera.position.length()>f.s.spec.length*.6)
   assert.ok(r.camera.far>r.camera.position.length()+f.s.spec.length)
  }
  if(vehicle==='galactica'){
   f.deployLander();r.update(f,1)
   assert.equal(r.trackingCarrier,true)
   assert.ok(r.camera.position.length()<75)
   f.recoverLander();r.update(f,1)
   assert.equal(r.trackingCarrier,false)
   assert.ok(r.camera.position.length()>1000)
  }
 }
})
