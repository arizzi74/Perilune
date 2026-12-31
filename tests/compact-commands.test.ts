import assert from 'node:assert/strict'
import test from 'node:test'
import {context,pilotIntent,validate,orbitExplanation} from '../src/ai/planner.mjs'

test('Apparent orbital motion is explained using the current insertion, observer and clock',()=>{
 const state={primary:'quasar',phase:'Orbit',orbitPeriodS:23542348,speedKmS:34388.55,camera:'chase',timeFactor:1}
 for(const prompt of ['Why do I feel stationary orbiting 3C 273?','Why in orbit on 3C 273 I seem not to be moving…','Are we still moving?']){
  const result=orbitExplanation(prompt,state)
  assert.equal(result?.action,'answer')
  assert.match(result!.message,/34,389 km\/s.*272\.5 days.*0\.055°.*Chase.*Watch orbit/)
 }
 const remote=orbitExplanation('Why do we move so slowly?',{...state,paused:true,camera:'orbit',orbitPeriodS:86400000})
 assert.match(remote!.message,/paused.*1000\.0 days/)
 assert.doesNotMatch(remote!.message,/Chase/)
 const active=orbitExplanation('Why is the ship moving?',{...state,timeFactor:392000,watchingOrbit:true})
 assert.match(active!.message,/6\.0° per second.*Map/)
 assert.equal(orbitExplanation('Why is the jet moving?',state),undefined)
 assert.equal(orbitExplanation('Why is Earth moving?',state),undefined)
 assert.equal(orbitExplanation('Am I stationary?',{...state,phase:'Free fall'}),undefined)
 assert.equal(orbitExplanation('Watch orbit',state),undefined)
})

test('A horizon request opens a preview and resolves named, local, selected and default holes in that order',()=>{
 const proposed={action:'jump',target:'cygnus',amount:273,inclination:90}
 for(const [text,primary,selected,expected] of [
  ['Enter the event horizon of 3C 273.','cygnus','io','quasar'],
  ['Cross Cygnus X‑1’s event horizon','quasar','quasar','cygnus'],
  ['Computer, take me through the event horizon of three C two seven three.','earth','io','quasar'],
  ['Preview the quasar’s event horizon','earth','moon','quasar'],
  ['Dive into Cygnus X One','quasar','moon','cygnus'],
  ['Jump into 3C273','cygnus','io','quasar'],
  ['Start an event horizon crossing.','quasar','cygnus','quasar'],
  ['Begin one-way descent.','quasar','moon','quasar'],
  ['Enter the event horizon','quasar','cygnus','quasar'],
  ['Fly into the black hole','earth','quasar','quasar'],
  ['Please cross the horizon!','earth','moon','cygnus']
 ]){
  const command=pilotIntent(proposed,text,primary,selected)
  assert.equal(command.action,'horizon',text)
  assert.equal(command.target,expected,text)
  assert.equal(command.amount,null)
  assert.equal(command.inclination,null)
 }
})

test('Jump, orbit and selection of black holes stay distinct from free fall',()=>{
 for(const [text,action,target] of [
  ['Jump to the black hole','jump','cygnus'],
  ['Go to 3C 273','orbit','quasar'],
  ['Target Cygnus X-1','select','cygnus'],
  ['Enter orbit around the quasar','orbit','quasar']
 ]){
  const cmd=pilotIntent({action:'horizon',target:'quasar'},text,'cygnus')
  assert.equal(cmd.action,action,text)
  assert.equal(cmd.target,target,text)
 }
})

test('Random jump commands open a map preview and only name a body on request',()=>{
 for(const [text,target] of [
  ['Jump to a random spot on the orbital map',null],
  ['Jump in a random spot using the orbital map',null],
  ['Choose a random jump point',null],
  ['Random',null],
  ['Warp somewhere random.',null],
  ['Pick a random location around Europa','europa'],
  ['Plot a random point near Kepler-16 b','kepler16b'],
  ['Preview a random jump destination at 3C 273','quasar']
 ] as const){
  const cmd=pilotIntent({action:'jump',target:'moon'},text,'earth','moon')
  assert.equal(cmd.action,'randomPoint',text)
  assert.equal(cmd.target,target)
 }
})

test('Orbit time-lapse commands do not change navigation',()=>{
 for(const value of ['Watch orbit','Watch one orbit of 3C 273','Show me one full orbit','Start the orbital time-lapse','Start the time-lapse','Show a time lapse of one orbit']){
  assert.equal(pilotIntent({action:'orbit',target:'moon'},value,'quasar').action,'watchOrbit',value)
 }
 for(const value of ['Stop lapse','Stop watching the orbit','Stop the time-lapse','Cancel orbit time lapse','End the orbital timelapse']){
  assert.equal(pilotIntent({action:'cancel'},value,'quasar').action,'stopOrbit',value)
 }
})

test('Named destinations must be supported and localized proposals are still previews',()=>{
 assert.equal(pilotIntent({action:'jump',target:'io'},'Cross the event horizon of Earth').action,'answer')
 assert.equal(pilotIntent({action:'jump',target:'io'},'Pick a random spot around Mars').target,'mars')
 assert.equal(pilotIntent({action:'jump',target:'io'},'Pick a random spot around Atlantis').action,'answer')
 assert.equal(pilotIntent({action:'horizon'},'Attraversa l’orizzonte degli eventi','quasar').target,'quasar')
 assert.equal(pilotIntent({action:'randomPoint',target:'io'},'Scegli un punto a caso attorno a Io').target,'io')
 assert.throws(()=>pilotIntent({action:'confirmHorizon'},'Enter the event horizon'))
})

test('Questions and negations never operate the time-lapse or open previews',()=>{
 for(const text of ['Why do I seem stationary at 3C 273?','Could we cross the horizon?','Should I dive into Cygnus X-1',
  'Can you watch one orbit?','Choose a random spot?','What happens if I enter the horizon',
  'Computer, do not jump to a random point.','Don’t stop watching the orbit','Never enter the event horizon',
  'I do not want to start the orbit time-lapse','If I ask later, preview the plunge.']){
  for(const action of ['horizon','watchOrbit','stopOrbit','randomPoint']){
   assert.equal(pilotIntent({action,target:'quasar'},text,'quasar').action,'answer',text)
  }
 }
 assert.equal(pilotIntent({action:'orbit',target:'quasar'},'Why in orbit on 3C 273 I seem not to be moving').action,'answer')
 const response={action:'answer',message:'The chase camera tracks the center.'}
 assert.equal(pilotIntent(response,'Why is the black hole still?').message,response.message)
})

test('The computer accepts only supported view actions and typed plunge telemetry',()=>{
 const state={insideHorizon:true,observerOnly:false,properTimeS:133.1,toHorizonS:-.001,centerInS:1.9e-7,playback:4,
  orbitPeriodS:23542348,orbitPhaseDeg:38.1,watchingOrbit:false}
 assert.deepEqual(context({...state,payload:'ignored'}),state)
 assert.deepEqual(context({properTimeS:'123',insideHorizon:1,observerOnly:'true',centerInS:Infinity,watchingOrbit:{}}),{})
 assert.throws(()=>validate({action:'horizon',target:'earth'}))
 assert.throws(()=>validate({action:'watchOrbit',amount:500000}))
 assert.equal(validate({action:'randomPoint',target:'mars'}).target,'mars')
 assert.throws(()=>validate({action:'randomPoint',target:'atlantis'}))
 assert.throws(()=>validate({action:'stopOrbit',mode:'retrograde'}))
 assert.throws(()=>validate({action:'confirmHorizon',target:'cygnus'}))
})
