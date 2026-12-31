import test from 'node:test'
import assert from 'node:assert/strict'
import {context,plan,pilotIntent,validate} from '../src/ai/planner.mjs'
import {Flight} from '../src/sim/flight'
import {localPilot} from '../src/ui/local-pilot'
import {driveMarks,driveMultiples,validDriveLevel} from '../src/shared/drive-ranges.mjs'

const earth={primary:'earth',target:'moon',phase:'Orbit'} as const
const enterprise={...earth,vehicle:'enterprise',fieldLevel:3} as const
const asterion={...earth,vehicle:'asterion',fieldLevel:1} as const
const conflicting={action:'throttle',amount:100}

test('Typed and transcribed drive selections use the same full preset range and avoid a model call',async t=>{
 const fetch=t.mock.method(globalThis,'fetch',async()=>{throw Error('Unexpected model request')})
 for(const [text,level,state] of [
  ['Select impulse engines',0,enterprise],
  ['Switch to trim',0,asterion],
  ['Use warp drive',1,enterprise],
  ['Set Alcubierre speed to twenty-five kilometers per second',1,asterion],
  ['Computer, set warp speed to zero point zero one C, please.',2,enterprise],
  ['Set drive to .01c',2,asterion],
  ['Warp at one C',3,enterprise],
  ['Set field speed to the speed of light',3,asterion],
  ['Set warp speed to ten times the speed of light',4,enterprise],
  ['Set warp speed to 100 c',5,enterprise],
  ['Set Warp speed to one hundred times the speed of light',5,enterprise],
  ['Set warp speed to 1,000 c',6,enterprise],
  ['Warp at 1K c',6,enterprise],
  ['Set warp speed to one thousand times the speed of light',6,enterprise],
  ['Set warp speed to 10,000 c',7,enterprise],
  ['Set Alcubierre speed to 10K c',7,asterion],
  ['Set warp speed to ten thousand c',7,enterprise],
  ['Set warp speed to 1,000,000 c',8,enterprise],
  ['Set warp speed to 1,000,000c',8,enterprise],
  ['Warp speed 1M c',8,enterprise],
  ['Alcubierre 1Mc',8,asterion],
  ['Set warp speed to one million times the speed of light',8,enterprise],
  ['Warp a million times the speed of light',8,enterprise],
  ['Set warp speed to 1 million c',8,enterprise],
  ['Warp 10 thousand c',7,enterprise],
  ['Warp one million times light speed',8,enterprise],
  ['Set the Alcubierre drive to max',8,asterion],
  ['Select warp speed a hundred c',5,enterprise],
  ['Set warp speed to maximum',8,enterprise],
  ['Maximum warp',8,enterprise],
  ['Maximum warp, please',8,enterprise],
  ['Select maximum warp',8,enterprise],
  ['Warp speed 1,000,000 c.',8,enterprise],
  ['Warp speed 1 000 000 c',8,enterprise],
  ['Maximum Alcubierre speed',8,asterion],
  ['Set Alcubierre speed to one million c',8,asterion],
  ['Set propulsion to preset four',4,asterion],
  ['Set propulsion to preset eight',8,asterion],
  ['Choose drive preset 8',8,asterion],
 ] as const){
  const cmd=localPilot(text,state)
  assert.deepEqual([cmd.action,cmd.mode,cmd.amount,cmd.target],['drive',state.vehicle,level,null],text)
  assert.deepEqual(await plan(text,state),cmd,text)
  assert.deepEqual(pilotIntent(conflicting,text,state.primary,state.target,false,state.vehicle),cmd,text)
 }
 assert.equal(fetch.mock.callCount(),0)
})

test('Ambiguous, compound, negated, unsupported and wrong-ship orders cannot operate either drive',async t=>{
 const fetch=t.mock.method(globalThis,'fetch',async()=>{throw Error('Unexpected model request')})
 for(const text of ['Do not select impulse','Set warp speed to -1 c','Choose drive preset 9',
  'Set warp speed to 1000000000 c','Set warp speed to one hundred thousand c','Set warp speed to a hundred thousand c',
  'Set warp speed to 2 million c','Warp speed 1 000 00 c','Set warp speed to 1 hundred c',
  'Warp speed 2M c','Set warp speed to 1M','Warp speed 1,000 000c',
  'Set warp speed to 70% and engage the throttle','Set warp speed to 1 c?',
  'If we are ready, select warp','Set warp speed to 1 c; then jump to Jupiter',
  'Set warp speed to 1 million c and jump to Jupiter','Set warp speed to 1 million c?','Do not set warp speed to 1 million c',
  'Set warp speed to maximum and engage the throttle','Maximum warp and jump to Jupiter',
  'Use Alcubierre drive','Set Alcubierre speed to one million c','Engage warp factor 9','Select warp to Jupiter']){
  assert.equal(localPilot(text,enterprise).action,'answer',text)
  assert.equal((await plan(text,enterprise)).action,'answer',text)
  assert.equal(pilotIntent(conflicting,text,'earth',null,false,'enterprise').action,'answer',text)
 }
 assert.equal((await plan('Select impulse',{...earth,vehicle:'pl01'})).action,'answer')
 assert.equal((await plan('Select impulse',{...enterprise,phase:'Tesseract'})).action,'answer')
 assert.equal(pilotIntent({action:'drive',mode:'enterprise',amount:3},'Report status').action,'answer')
 assert.equal(fetch.mock.callCount(),0)
 for(const change of [{mode:'pl01'},{mode:null},{amount:-1},{amount:9},{amount:1.5},{amount:'1'},{amount:null},
  {target:'earth'},{inclination:0},{inclinationSource:'unsafe'},{radiusRs:2}]){
  assert.throws(()=>validate({action:'drive',mode:'enterprise',amount:3,...change}))
 }
 assert.deepEqual(driveMultiples,[0,0,.01,1,10,100,1000,10000,1000000])
 assert.deepEqual(driveMarks,['','25 km/s','0.01 c','1 c','10 c','100 c','1,000 c','10,000 c','1,000,000 c'])
 assert.equal(Object.isFrozen(driveMultiples),true)
 assert.equal(Object.isFrozen(driveMarks),true)
 assert.equal(validDriveLevel(8),true)
 assert.equal(validDriveLevel(9),false)
 assert.equal(validDriveLevel(-1),false)
 assert.equal(validDriveLevel(1.5),false)
 assert.deepEqual(validate({action:'drive',mode:'enterprise',amount:8}).amount,8)
 assert.equal(localPilot('Maximum warp',asterion).action,'answer')
})

test('Bare ship names and NCC registry select a hangar preview locally',async t=>{
 const fetch=t.mock.method(globalThis,'fetch',async()=>{throw Error('Unexpected model request')})
 for(const [text,mode] of [['Enterprise','enterprise'],['NCC1701D','enterprise'],['NCC-1701-D','enterprise'],
  ['Preview U.S.S. Enterprise-D','enterprise'],['Alcubierre','asterion'],['Show me Alcubierre drive','asterion'],['Asterion','asterion']]){
  const cmd=localPilot(text,earth)
  assert.deepEqual([cmd.action,cmd.mode,cmd.target,cmd.amount],['hangar',mode,null,null],text)
  assert.deepEqual(await plan(text,earth),cmd,text)
 }
 assert.equal(fetch.mock.callCount(),0)
})

test('Navigation remains independent, and propulsion reports show the active setting',async t=>{
 const fetch=t.mock.method(globalThis,'fetch',async()=>{throw Error('Unexpected model request')})
 for(const state of [enterprise,asterion]){
  const route=localPilot('Warp to Jupiter',state)
  assert.deepEqual([route.action,route.target,route.propulsion,route.amount],['course','jupiter','warp',null])
  assert.deepEqual(pilotIntent({action:'answer'},'Warp to Jupiter','earth',null,false,state.vehicle),route)
  assert.equal(localPilot('Plan a Jupiter gravity assist without warp',state).mode,'assist')
  const report=localPilot('What propulsion is selected?',state)
  assert.equal(report.action,'answer')
  assert.match(report.message,state.vehicle==='enterprise'?/Selected propulsion: Warp · 1 c/:/Selected propulsion: Alcubierre · 25 km\/s/)
  assert.deepEqual(await plan('What propulsion is selected?',state),validate(report))
  assert.equal(context(state).fieldLevel,state.fieldLevel)
  assert.equal(context({...state,fieldLevel:1.5}).fieldLevel,undefined)
 }
 assert.equal(context({...enterprise,fieldLevel:8}).fieldLevel,8)
 assert.equal(context({...enterprise,fieldLevel:9}).fieldLevel,undefined)
 assert.equal(localPilot('Report status',enterprise).message.includes('Selected propulsion: Warp'),true)
 assert.equal(fetch.mock.callCount(),0)
 for(const [vehicle,text] of [['enterprise','Set warp speed to maximum'],['asterion','Set Alcubierre speed to one million c']] as const){
  const state={...earth,vehicle,fieldLevel:0} as const
  const f=new Flight('earth',vehicle),position=f.s.p.clone(),velocity=f.s.u.clone()
  const command=localPilot(text,state)
  f.setDrive(command.amount!)
  assert.equal(f.s.fieldLevel,8,vehicle)
  assert.equal(f.s.throttle,0,vehicle)
  assert.equal(f.s.fieldSpeed,0,vehicle)
  assert.equal(f.jump,undefined,vehicle)
  assert.ok(f.s.p.equals(position)&&f.s.u.equals(velocity),vehicle)
 }
})
