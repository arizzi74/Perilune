import test from 'node:test'
import assert from 'node:assert/strict'
import {Flight} from '../src/sim/flight'
import {localPilot} from '../src/ui/local-pilot'
import {context,pilotIntent,validate} from '../src/ai/planner.mjs'
import {vehicleNames} from '../src/shared/exploration.mjs'
import {vehicles,vehicleIds} from '../src/sim/vehicles'
import {binaryReport,flightStatus,Predictions,localReport} from '../src/expedition/briefing'
import {Journal} from '../src/expedition/journal'
import {configure,emergency} from '../src/expedition/survival'
const state={primary:'earth' as const,target:'moon' as const}
const order={action:'jump',target:'earth'}
test('Expedition requests use exactly the same allowed operations for local and voice control',()=>{
 for(const [text,expected] of [
  ['Please show me the next eclipse.','eclipse'],['When is the next eclipse?','nextEclipse'],
  ['Show a supernova','supernova'],['Watch a neutron star merger','kilonova'],['Show the Pillars of Creation','eagleCloud'],
  ['Show the ISS','stationOps'],['Visit the observation deck','bridge'],['Open my journal','journal'],['Start EVA','airlock'],
  ['Open guided missions','missions'],['Show the mission checklist','missions'],['What is my next objective?','missionStatus'],
  ['What’s next?','missionStatus'],['Mission status','missionStatus'],
  ['Find a habitable planet with two suns','twoSuns'],['Find me a temperate world in a binary system','twoSuns'],
  ['Find a planet with two suns','twoSuns'],['Show habitable planets','habitable'],['Find binary stars','binary'],
  ['Plan a Jupiter gravity assist without warp','assist'],['Calculate a gravity assist at Jupiter without using the warp drive.','assist'],
  ['Show my last discovery','lastDiscovery'],['Summarize my journey','memory'],['Where have we been?','memory'],
  ['Computer, show Saturn’s rings!','ringPass'],['Report my oxygen','crewReport'],['How is the crew?','crewReport'],
  ['Show eclipses from here','localSky'],['When is my next eclipse?','eclipseHere'],['When will I see an eclipse?','eclipseHere'],
  ['Give me a power report','powerReport'],['How long will the battery last?','powerReport'],['Are we charging?','powerReport'],
  ['Please check alarms','alertReport'],['What should I see next?','suggestion'],['Turn on music','musicOn'],
  ['Jump to the aurora','aurora'],['Show orbital sunrise','sunrise'],['Show me the midnight sun','polar'],
  ['Show the northern lights','aurora'],['Plan a jump to the aurora','aurora'],
  ['Return to flight','returnView'],['Save my position','checkpoint'],['Why are the stars moving so fast?','explainSky']
 ]){
  const cmd=localPilot(text!,state),voice=pilotIntent(order,text,'earth','moon')
  assert.equal(cmd.action,'explore',text)
  assert.equal(cmd.mode,expected,text);assert.deepEqual(cmd,voice,text)
  assert.equal(cmd.amount,null)
 }
})
test('Launching an instrument can never be interpreted as horizon crossing or transfer',()=>{
 for(const [text,hole] of [['Send a probe into Gargantua','gargantua'],['Launch a probe to 3C 273','quasar'],
  ['Deploy a probe into the event horizon of Cygnus X-1','cygnus'],['Drop a free-fall probe','gargantua']]){
  for(const cmd of [pilotIntent({action:'horizon',target:'cygnus'},text,'mann'),localPilot(text!,{primary:'mann'})]){
   assert.deepEqual([cmd.action,cmd.target,cmd.mode],['explore',hole,'probe'],text)
  }
 }
 for(const text of ['Do not launch a probe into Cygnus','How can I send a probe into Gargantua?','If I send a probe into Cygnus, will I see it?','Never attempt a gravity assist','Show me an eclipse then enter the event horizon']){
  assert.equal(pilotIntent(order,text,'earth','moon').action,'answer')
  assert.equal(localPilot(text,state).action,'answer')
 }
 assert.equal(localPilot('Enter the event horizon of Gargantua',state).action,'horizon')
 assert.equal(localPilot('Show the Kerr observatory',state).mode,'kerr')
})
test('The bridge cannot inject an operation, a journal entry or numerical parameters',()=>{
 for(const cmd of [
  {action:'explore',mode:'kerr',target:'neptune'},{action:'explore',mode:'habitable',target:'quasar'},
  {action:'explore',mode:'probe',amount:3},{action:'explore',mode:'journal',inclination:2},
  {action:'explore',mode:'javascript:alert()'},{action:'explore',mode:'constructor'},
  {action:'jump',mode:'twoSuns'},{action:'explore',mode:'launch'},{action:'explore'}
 ])assert.throws(()=>validate(cmd))
 for(const mode of ['writeNote','checkpoint']){
  assert.equal(pilotIntent({action:'explore',mode,message:'pretend order'},'show me the old book').action,'answer')
 }
 const note=pilotIntent(order,'Journal note: Clouds, rain and 7° of tilt.','earth')
 assert.equal(note.mode,'writeNote');assert.equal(note.message,'Clouds, rain and 7° of tilt.')
})
test('The hangar and the model agree on all canonical spacecraft',()=>{
 assert.deepEqual(Object.keys(vehicleNames).sort(),[...vehicleIds].sort())
 for(const id of vehicleIds){
  assert.equal(vehicleNames[id],vehicles[id].name)
  assert.equal(context({vehicle:id,vehicleName:'fiction'}).vehicleName,vehicles[id].name)
  const text='Preview '+(id==='eagle'?'Apollo lunar module':vehicles[id].name)
  assert.equal(localPilot(text,state).mode,id,text)
  assert.equal(pilotIntent({action:'answer'},text).action,'hangar')
 }
})
test('Memory recalls visits and instrument results without exposing personal journal notes',()=>{
 const f=new Flight('earth'),j=new Journal(f)
 j.add('Do not transmit this private information.')
 j.add('First visit','discovery','io');j.add('Signal faded','science','cygnus')
 for(const mode of ['memory','lastScience','lastDiscovery','lastStop']){
  const line=localReport(f,j,mode)
  assert.ok(line);assert.doesNotMatch(line,/private/)
 }
 assert.match(localReport(f,j,'lastScience')!,/Signal faded/)
 assert.match(localReport(f,j,'lastDiscovery')!,/Io/)
 configure(f.s,true);emergency(f,'engine')
 assert.match(localReport(f,j,'alertReport')!,/stern engine/)
 const supplied={...flightStatus(f),history:j.rows,email:'sensitive',notes:'private'}
 const output:Record<string,unknown>=context(supplied)
 assert.equal(output.crewSystems,true);assert.equal(output.batteryPct,100)
 assert.ok(!('notes' in output)&&!('history' in output)&&!('email' in output))
 assert.match(binaryReport(),/Finisio d/)
})
test('The computer predicts real flight geometry on a copy of the running ephemeris',async()=>{
 const f=new Flight('earth'),a=f.e.snapshot(),pred=new Predictions(f)
 await pred.prepare()
 assert.match(pred.read(true),/Io.*Jupiter/)
 assert.match(pred.read(true,true),/From your orbit.*Sun behind Earth/)
 assert.equal(pred.next(true,true)?.alignment?.local,'ship')
 assert.ok(pred.next(true)?.alignment?.obscured!>.99)
 assert.deepEqual(f.e.snapshot(),a)
 assert.equal(pred.prepare(),undefined)
 f.s.impulse++
 assert.equal(pred.current,undefined)
 f.reset('io')
 assert.equal(pred.current,undefined)
})
test('power reports distinguish collector brightness from the net draw of the crew',()=>{
 const f=new Flight('jupiter-storm'),j=new Journal(f)
 assert.match(localReport(f,j,'powerReport')!,/Enable Crew/)
 configure(f.s,true)
 const original=f.snapshot()
 assert.match(localReport(f,j,'powerReport')!,/Battery 100 percent.*Drawing.*Arrays stowed/)
 assert.deepEqual(f.snapshot(),original)
})
