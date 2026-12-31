import test from 'node:test'
import assert from 'node:assert/strict'
import {localPilot} from '../src/ui/local-pilot'
import {B,destinations,frontierIds} from '../src/sim/world'
import {ids,validate} from '../src/shared/pilot.mjs'
import {ports} from '../src/sim/heighliner'

const earth=Object.freeze({primary:'earth',target:'moon',phase:'Orbit',altitudeKm:420,speedKmS:7.67,deltaVMS:7521,propellantKg:54000} as const)
const gargantua={primary:'gargantua',target:'gargantua',phase:'Orbit',orbitPeriodS:2050000,speedKmS:34388,camera:'chase'} as const
const fall={primary:'cygnus',phase:'Free fall',insideHorizon:false,properTimeS:.02,toHorizonS:.0005,tideMS2:12.3,playback:1} as const

test('The local computer resolves all quick commands without API or DOM access',()=>{
 assert.match(localPilot('Report status',earth).message,/Earth.*420 km.*7\.67 km\/s.*7\.521 km\/s/)
 assert.match(localPilot('Report status',fall).message,/Free fall.*0.0005 s/)
 assert.match(localPilot('Explain the tides',fall).message,/20 m.*12\.3 m\/s²/)
 assert.equal(localPilot('Pause',fall).action,'pause')
 for(const [text,act,dest] of [
  ['Orbit the Moon','orbit','moon'],['Jump to Cygnus X-1','jump','cygnus'],
  ['Watch orbit','watchOrbit',null],['Stop time-lapse','stopOrbit',null],
  ['Random jump point','randomPoint',null],['Enter horizon','horizon','gargantua'],
  ['Land on Miller','land','miller'],['Orbit Gargantua','orbit','gargantua']
 ] as const){
  const cmd=localPilot(text,gargantua)
  assert.equal(cmd.action,act,text)
  assert.equal(cmd.target,dest,text)
  assert.deepEqual(validate(cmd),cmd)
 }
 for(const id of frontierIds){
  const state={primary:id,target:'earth'} as const
  assert.equal(localPilot('Launch',state).action,'launch')
  assert.equal(localPilot('Land on '+B[id].name,state).target,id)
  assert.equal(localPilot('Enter the event horizon',state).target,'gargantua')
 }
})

test('All destination identifiers and catalog labels use the same command allowlist as voice',()=>{
 assert.deepEqual(ids,[...destinations])
 for(const id of destinations){
  for(const name of [id,B[id].name]){
   const c=localPilot('Set course for '+name,earth)
   assert.equal(c.action,'orbit',name)
   assert.equal(c.target,id,name)
   assert.equal(c.amount,null,name)
  }
 }
})

test('Typed routes respect the stated plane, units, mode and destination',()=>{
 for(const [text,action,target,km,inc] of [
  ['Computer, take me into a polar orbit at 240 km above Europa.','orbit','europa',240,90],
  ['Put me in a polar orbit 240 kilometers above Europa','orbit','europa',240,90],
  ['Set an orbit 240 kilometers above Europa.','orbit','europa',240,null],
  ['Orbit Earth at 35,786 km with 0 degrees inclination','orbit','earth',35786,0],
  ['Set inclination to 37.5°','orbit','earth',420,37.5],
  ['Enter the atmosphere of Kepler-16 b.','entry','kepler16b',null,null],
  ['Transfer to the Moon without warp','transfer','moon',null,null],
  ['Target the quasar','select','quasar',null,null],
  ['Splash down on Miller’s planet.','land','miller',null,null],
  ['Land on Draugr','land','draugr',null,null]
 ] as const){
  const c=localPilot(text,earth)
  assert.deepEqual([c.action,c.target,c.amount,c.inclination],[action,target,km,inc],text)
 }
 for(const target of ['quasar','gargantua'] as const){
  const orbit=localPilot('Orbit the '+B[target].name+' at 30 Schwarzschild radii',earth)
  assert.equal(orbit.target,target)
  assert.equal(orbit.amount,29*B[target].r/1000)
 }
 assert.equal(localPilot('Orbit the black hole at 30 Rₛ',{primary:'mann',target:'earth'}).target,'gargantua')
 assert.equal(localPilot('Return to Earth',{primary:'moon'}).action,'return')
})

test('Local questions are answered from telemetry and never initiate maneuvers',()=>{
 assert.match(localPilot('What is my remaining delta-v?',earth).message,/7\.521 km\/s/)
 assert.match(localPilot('When is the next wave?',{primary:'miller',nextCrestS:73.3}).message,/74 s/)
 assert.match(localPilot('Report pressure',{...earth,pressurePa:9000,airspeedMS:400,mach:1.32}).message,/9,000 Pa.*400 m\/s.*1.32/)
 assert.match(localPilot('What is the peak heating?',{...earth,heatFluxKW:30,peakHeatFluxKW:145.123,hullK:900}).message,/145.12 kW\/m²/)
 assert.match(localPilot('Why am I not moving?',gargantua).message,/23\.7 days.*Watch orbit/)
 for(const text of ['Do not launch','Never land on Mann','Land on the Moon?','Should we enter the horizon','If I land on Io then launch','Could you enter the atmosphere?','What is my orbit?','Land on Io and pause','Do not enter the atmosphere of Kepler-16 b','Choose Mars','Go to the Moon if safe','Fly to Earth or Europa','Orbit Earth at -42 km','Orbit the Moon at 20 degrees inclination with 40 degrees inclination','Set inclination to 190 degrees','Land on Jupiter','Land on Phobetor','Launch to the Moon','Begin self destruct','Confirm the jump','Confirm horizon crossing','Orbit some unrecognized place','Throttle 110%','Set speed to 100000×']){
  assert.equal(localPilot(text,earth).action,'answer',text)
 }
})

test('The local camera, map, control and data commands use existing simulator actions',()=>{
 for(const [text,action,mode,amount] of [
  ['Switch to cockpit','camera','cockpit',null],['Free camera','camera','orbit',null],
  ['Show me Jupiter’s weather','camera','weather',null],
  ['Open atlas','atlas',null,null],['Show the orbital map','map',null,null],
  ['Show me the entry chart.','entryData',null,null],['Show flight data','telemetry',null,null],
  ['Face retrograde','attitude','retrograde',null],['Deploy the heat shield','shield','on',null],
  ['Deploy the parachutes','chute','on',null],['Cut the chutes','chute','off',null],
  ['Lower the landing gear','gear','on',null],['Set throttle to 44%','throttle',null,44],
  ['Cut the engines','throttle',null,0],['Resume','resume',null,null],
  ['Set simulation speed to 100×','rate',null,100],['Disengage autopilot','cancel',null,null]
 ] as const){
  const c=localPilot(text,earth)
  assert.deepEqual([c.action,c.mode,c.amount],[action,mode,amount],text)
 }
 assert.equal(localPilot('Playback 0.5x',fall).amount,.5)
 assert.equal(localPilot('Playback 500x',fall).action,'answer')
 assert.equal(localPilot('Compare clocks on Miller',gargantua).target,'miller')
 assert.equal(localPilot('Look at Gargantua',{primary:'miller'}).target,'gargantua')
 assert.equal(localPilot('Pick a random spot around Io',earth).target,'io')
 assert.equal(localPilot('Begin one-way descent',gargantua).action,'horizon')
 assert.equal(localPilot('Gear up',earth).mode,'off')
 assert.equal(localPilot('Heat shield on',earth).mode,'on')
 assert.equal(localPilot('Retract parachutes',earth).action,'answer')
 assert.equal(localPilot('Land',earth).action,'answer')
 assert.equal(localPilot('Land here',earth).target,'earth')
})

test('Typed Heighliner commands select a port without entering the voice command allowlist',()=>{
 for(const [text,target] of [
  ['Open Heighliners',null],['Open Heighliner routes',null],
  ['Computer, please open the Heighliner routes.',null],['Heighliner to Saturn','saturn'],
  ...ports.map(id=>['Heighliner to '+B[id].name,id] as const),
 ] as const){
  const command=localPilot(text,earth)
  assert.equal(command.action,'heighliner',text)
  assert.equal(command.target,target,text)
  assert.throws(()=>validate(command),/Invalid command/)
 }
 for(const text of ['Heighliner to Pluto','Heighliner to the Moon','Heighliner to Mars?',
  'Can you open Heighliner routes','Do not open Heighliner routes','Open Heighliner routes and fly',
  'Heighliner to Mars then start autopilot','Stage at the Heighliner','Link Heighliner to Mars',
  'Heighliner to Mars/auto','Open Heighliner routes with autopilot']){
  assert.equal(localPilot(text,earth).action,'answer',text)
 }
})
