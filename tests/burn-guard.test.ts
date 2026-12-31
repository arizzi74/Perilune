import test from 'node:test'
import assert from 'node:assert/strict'
import {pilotIntent,validate} from '../src/shared/pilot.mjs'
import {burnPreview} from '../src/shared/exploration.mjs'

// Supply deliberately mismatched command suggestions locally. No voice
// service is needed to exercise the exact server-side safety boundary.
const suggestions=[
 {action:'throttle',amount:100},
 {action:'jump',target:'mars'},
 {action:'orbit',target:'earth'},
 {action:'entry',target:'earth'},
 {action:'attitude',mode:'retrograde'},
 {action:'deployLander'},
 {action:'explore',mode:'burnPlanner',message:'Plan a 50 m/s prograde burn'}
]
test('Ambiguous, malformed and mixed burn requests cannot become flight commands',()=>{
 for(const text of [
  'Do not simulate a 20 m/s normal burn',
  'Simulate a -20 m/s retrograde burn',
  'Computer, please plan a 20 m/s radial maneuver',
  'Set up a 20 m/s normal maneuver then land',
  'Preview a 20 m/s normal manoeuvre and jump to Mars',
  'Plan a 20 m/s retrograde maneuver if safe',
  'Calculate a 50 m/s retrograde maneuver?',
  'Prepare a 50m/s prograde burn in',
  'Plot a 30 m/s normal manoeuvre, not retrograde',
  'Do not burn prograde',
  'Don’t burn retrograde',
  'Never start the maneuver',
  'Would you burn prograde?',
  'Burn prograde, jump to Mars',
  'Burn normal; turn retrograde',
  'Preview a 20 meters per second normal',
  'Set up a 30 m/s prograde',
  'Open the burn planner or land on Mars'
 ]){
  for(const proposed of suggestions){
   const cmd=pilotIntent(proposed,text,'earth','moon')
   assert.equal(cmd.action,'answer',text+' / '+proposed.action)
   assert.equal(cmd.amount,null)
   assert.equal(cmd.mode,null)
   assert.equal(cmd.target,null)
  }
 }
})
test('A complete plan always opens a preview using only the pilot’s exact order',()=>{
 for(const text of [
  'Plan a 30 m/s retrograde burn in 25 seconds',
  'Preview a 30 m/s backwards maneuver in 25s',
  'Simulate a 30m/s retrograde manoeuvre in 25 seconds',
  'Set up a 30 meters per second backward burn in 25 secs',
  'Plot a 30 mps retrograde burn in 25 seconds',
  'Prepare a 30 metres per second retrograde burn in 25 seconds'
 ]){
  for(const proposed of suggestions){
   const cmd=pilotIntent(proposed,text,'earth','moon')
   assert.equal(cmd.action,'explore',text)
   assert.equal(cmd.mode,'burnPlanner')
   assert.equal(cmd.amount,null)
   assert.equal(cmd.target,null)
   assert.deepEqual(burnPreview(cmd.message),{delay:25,along:-30,radial:0,normal:0})
  }
 }
})
test('Direct attitude, thrust, cancellation and flight questions retain their meaning',()=>{
 for(const [text,model] of [
  ['prograde',{action:'attitude',mode:'prograde'}],
  ['burn prograde',{action:'throttle',amount:100}],
  ['Computer, burn retrograde at 30 percent.',{action:'throttle',amount:30}],
  ['cancel the maneuver',{action:'cancel'}],
  ['stop the burn',{action:'throttle',amount:0}],
  ['How much fuel would that maneuver cost?',{action:'answer',message:'Use the planner to estimate fuel.'}]
 ] as const)assert.deepEqual(pilotIntent(model,text,'earth','moon'),validate(model))
})
