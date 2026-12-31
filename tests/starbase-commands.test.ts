import test from 'node:test'
import assert from 'node:assert/strict'
import {plan,pilotIntent,validate} from '../src/ai/planner.mjs'
import {Copilot} from '../src/expedition/copilot'
import {starbaseLighting} from '../src/shared/exploration.mjs'
import {localPilot} from '../src/ui/local-pilot'

const earth={primary:'earth',phase:'Orbit'} as const
const moon={primary:'moon',phase:'Landed',vehicle:'starship'} as const
const fallback={action:'launch',target:'moon'}

test('Typed and spoken Starbase commands resolve to the requested launch preview',()=>{
 for(const [text,lighting] of [
  ['Launch Starship from Earth','day'],
  ['Go to Starbase','day'],
  ['Get Starship ready at night','night'],
  ['Open the Starship launch preview at sunset','sunset'],
  ['Computer, please launch Space X Star Ship from Earth, at dawn.','dawn'],
  ['Take me to Starbase, Texas at sunrise','dawn']
 ]){
  const command=localPilot(text,moon)
  assert.equal(command.action,'explore',text)
  assert.equal(starbaseLighting(command.mode),lighting,text)
  assert.equal(command.target,null,text)
  assert.equal(command.amount,null,text)
  assert.deepEqual(pilotIntent(fallback,text,'moon',null,false,'starship'),command,text)
 }
})

test('Questions, conditionals and countdown commands cannot be turned into a launch preview or liftoff',()=>{
 for(const text of [
  'Can we launch Starship from Earth?',
  'Do not go to Starbase',
  'Launch Starship from Earth if we are ready',
  'Go to Starbase then start the countdown',
  'Get Starship ready at sunset and start the countdown',
  'Start the Starbase countdown',
  'Open Starbase at dawn or sunset'
 ]){
  assert.equal(localPilot(text,moon).action,'answer',text)
  assert.equal(pilotIntent(fallback,text,'moon').action,'answer',text)
 }
 const injected={action:'explore',mode:'starbaseNight'}
 assert.equal(pilotIntent(injected,'Show the instruments','earth').action,'answer')
 assert.equal(pilotIntent(injected,'Get Starship ready at night','gargantua',null,true).action,'answer')
 assert.throws(()=>validate({...injected,target:'earth'}))
 assert.throws(()=>validate({...injected,amount:0}))
 assert.throws(()=>validate({action:'launch',mode:injected.mode}))
})

test('Copilot dispatches the preview action once for each lighting preset',()=>{
 const paths:string[]=[]
 const launch={active:false}
 const c={f:{},exp:{launch},action(path:string){paths.push(path);launch.active=true}}
 const copilot:Copilot=Object.assign(Object.create(Copilot.prototype),{c,back:()=>true})
 for(const [text,lighting] of [
  ['Go to Starbase','day'],['Go to Starbase at dawn','dawn'],
  ['Go to Starbase at sunset','sunset'],['Go to Starbase at night','night']
 ]){
  const command=localPilot(text,earth)
  assert.match(copilot.run(command.mode,command.target,command.message),/preview open/)
  assert.deepEqual(paths.splice(0),['ascent/'+lighting])
 }
})

test('Ordinary surface launch, navigation and hangar commands keep their existing routes',()=>{
 for(const [text,action] of [
  ['Launch','launch'],['Lift off','launch'],['Take off','launch'],['Orbit Earth','orbit'],
  ['Land on Io','land'],['Preview Starship','hangar'],['Launch a probe to Gargantua','explore']
 ])assert.equal(localPilot(text,moon).action,action,text)
 assert.equal(localPilot('Launch Starship from the Moon',moon).action,'answer')
 assert.equal(pilotIntent(fallback,'Launch Starship from the Moon','moon').action,'launch')
})

test('Voice planning resolves the Starbase preview before making a model request',async t=>{
 const request=t.mock.method(globalThis,'fetch',async()=>{throw new Error('Unexpected model request')})
 const command=await plan('Get Starship ready at night',earth,[],undefined)
 assert.deepEqual(command,localPilot('Get Starship ready at night',earth))
 assert.equal(request.mock.callCount(),0)
})
