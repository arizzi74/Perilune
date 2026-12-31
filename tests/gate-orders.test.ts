import test from 'node:test'
import assert from 'node:assert/strict'
import {plan,pilotIntent,validate} from '../src/ai/planner.mjs'
import {Flight} from '../src/sim/flight'
import {ports} from '../src/sim/heighliner'
import {B} from '../src/sim/world'
import {localPilot} from '../src/ui/local-pilot'
import {imperialOrder} from '../src/ui/imperial-orders'
import {stagePort} from '../src/imperium/approach'

function offline(t:test.TestContext){
 t.mock.method(globalThis,'fetch',()=>{throw new Error('Unexpected request to command model')})
}
const state=(f:Flight)=>({phase:f.phase,primary:f.d.id,target:f.target,gateTarget:f.gateTarget,destination:f.liners.pilot?.to})
const earth={phase:'Orbit',primary:'earth',target:'moon'} as const
const locked=()=>assert.fail('Refused command changed the view')
function issue(f:Flight,text:string,dispatch:(key:string)=>void=locked,busy=false){
 return imperialOrder(f,localPilot(text,state(f)),dispatch,busy)
}

test('Literal gate selection, transfer and forced jump have the same typed and spoken meaning',async t=>{
 offline(t)
 for(const host of ports){
  const text='Target the '+B[host].name+' Heighliner'
  const cmd=localPilot(text,earth)
  assert.deepEqual([cmd.action,cmd.mode,cmd.target],['gate-order','select',host],text)
  assert.deepEqual(await plan(text,earth),cmd,text)
 }
 for(const [text,mode,id] of [
  ['Computer, approach the local Heighliner, please.','approach','earth'],
  ['Autopilot to Arrakis Heighliner','approach','arrakis'],
  ['Target the Ix gate','select','ix'],
  ['Jump to the Earth Heighliner','jump','earth'],
  ['Select the high liner at Giedi Prime','select','giedi'],
  ['Please approach the heigh-liner orbiting Rodale IX.','approach','ix'],
  ['Intercept Caladan’s Heighliner','approach','caladan'],
  ['Set course for the Dune gate','approach','arrakis'],
  ['Approach the gate','approach','earth']
 ]){
  const cmd=localPilot(text,earth)
  assert.deepEqual([cmd.action,cmd.mode,cmd.target],['gate-order',mode,id],text)
  assert.deepEqual(await plan(text,earth),cmd,text)
  assert.throws(()=>validate(cmd),/Invalid command/)
 }
})

test('Selecting a gate only designates it. A remote approach uses a jump and a powered arrival',async t=>{
 offline(t)
 const f=new Flight('earth','ixian'),calls:string[]=[]
 const send=(key:string)=>{calls.push(key)}
 const before=f.s.p.clone(),n=f.startCount
 assert.match(issue(f,'Target the Ix gate'),/Ix Heighliner/)
 assert.equal(f.gateTarget,'ix')
 assert.equal(f.target,'ix')
 assert.equal(f.s.primary,'earth')
 assert.equal(f.s.p.distanceTo(before),0)
 assert.ok(!f.ap&&!f.jump)
 assert.match(localPilot('What is my target?',state(f)).message,/Ix Heighliner/)
 for(const [text,target] of [['approach the local gate','earth'],['approach the gate','ix'],['approach the selected highliner','ix']]){
  const cmd=localPilot(text,state(f))
  assert.equal(cmd.target,target)
  assert.deepEqual(await plan(text,state(f)),cmd)
 }
 assert.match(issue(f,'Approach the gate',send),/Jump approach/)
 assert.equal(f.guidance?.mode,'heighliner')
 assert.ok(f.jump)
 assert.equal(f.startCount,n)
 assert.deepEqual(calls,['flight-silent'])
 for(let i=0;i<4000&&f.ap;i++)f.advance(.143)
 assert.equal(f.s.primary,'ix')
 assert.equal(f.liners.pilot?.auto,false)
 assert.equal(f.gateTarget,undefined)
 // The powered stop falls just inside the nominal departure point.
 assert.ok(f.liners.pilot?.atDeparture)
 const held=f.s.p.clone()
 issue(f,'Land here',send)
 assert.equal(f.liners.pilot,undefined)
 assert.equal(f.guidance?.mode,'land')
 assert.ok(f.s.p.equals(held))
 assert.equal(f.startCount,n)
})

test('A held passage can resume after the midpoint without accepting a stale order after reversal',async t=>{
 offline(t)
 const f=new Flight('earth','ixian')
 f.chooseLiner('earth','ix','approach',.7)
 const pilot=f.liners.pilot!
 assert.ok(pilot.crossed&&!pilot.auto&&!pilot.atDeparture)
 assert.equal(f.target,'earth')
 assert.equal(pilot.to,'ix')
 assert.match(issue(f,'Land here'),/crossing/)
 const text='Fly through the gate'
 const order=localPilot(text,state(f))
 assert.equal(order.target,'ix')
 assert.deepEqual(await plan(text,state(f)),order)
 assert.match(issue(f,text,()=>{}),/to Ix/)
 assert.equal(pilot.auto,true)
 assert.match(issue(f,text),/already active/)
 f.reverseLiner()
 f.holdLiner()
 assert.equal(pilot.to,'earth')
 assert.match(imperialOrder(f,order,locked),/route changed/)
 assert.equal(pilot.auto,false)
 assert.match(issue(f,text,()=>{}),/to Earth/)
})

test('Powered approach reaches a hold. Fly through continues the linked route exactly once',async t=>{
 offline(t)
 const f=new Flight(),s=f.s,initial=s.prop,calls:string[]=[]
 const send=(key:string)=>{calls.push(key)}
 assert.match(issue(f,'Approach the local Heighliner',send),/Rendezvous/)
 assert.ok(f.ap&&!f.jump)
 assert.match(issue(f,'Approach the gate'),/Already/)
 assert.equal(f.guidance?.mode,'heighliner')
 for(let n=0;n<4000&&f.ap;n++)f.advance(.143)
 const ship=f.liners.pilot!
 assert.ok(ship&&!ship.auto&&s.prop<initial&&ship.to==='saturn')
 const stale=localPilot('fly through',state(f))
 assert.match(imperialOrder(f,{...stale,target:'ix'},locked),/route changed/)
 assert.equal(ship.auto,false)
 for(const text of ['fly through','fly through the gate','fly through the Heighliner']){
  assert.deepEqual(await plan(text,state(f)),localPilot(text,state(f)))
  issue(f,text,send)
  assert.ok(ship.auto)
 }
 assert.equal(f.s,s)
 assert.deepEqual(calls,['flight-silent','flight-silent'])
 for(let n=0;n<400&&f.liners.pilot;n++)f.advance(.143)
 assert.equal(s.primary,'saturn')
})

test('Low fuel produces a refusal without a burn. A jump requires its own explicit command',()=>{
 const f=new Flight()
 f.s.prop*=.1
 const initial=f.s.prop,p=f.s.p.clone(),v=f.s.u.clone()
 assert.match(issue(f,'approach the local gate'),/Jump approach/)
 assert.equal(f.s.prop,initial)
 assert.ok(!f.ap&&!f.jump&&f.s.p.equals(p)&&f.s.u.equals(v))
 assert.match(issue(f,'Jump to the Earth Heighliner',()=>{}),/Jump approach/)
 assert.equal(f.guidance?.mode,'gate-jump')
 assert.ok(f.jump)
 for(let n=0;n<4000&&f.ap;n++)f.advance(.143)
 assert.ok(f.liners.pilot&&!f.liners.pilot.auto)
 assert.ok(f.s.prop<initial)
})

test('Gate names cannot turn an observation, unsafe state or ambiguous destination into a flight',async t=>{
 offline(t)
 for(const text of ['Do not jump to the Saturn gate','Jump to the Saturn gate?','Target Mars gate or Earth gate',
  'Autopilot to unknown gate','Approach the Moon Heighliner','Jump to the Earth gate then launch',
  'Approach the Ix gate and then select Mars','Jump to the local Heighliner via Mars']){
  assert.equal(localPilot(text,earth).action,'answer',text)
  assert.equal(pilotIntent({action:'jump',target:'earth'},text,earth.primary,earth.target).action,'answer',text)
 }
 const f=new Flight()
 assert.match(issue(f,'Fly through'),/hold first/)
 assert.match(issue(f,'Target the Ix gate',locked,true),/Return to flight/)
 assert.match(imperialOrder(f,{action:'gate-order',target:'io',mode:'jump',message:''},locked),/Choose a planet/)
 assert.equal(f.gateTarget,undefined)
 stagePort(f,'ix','ixian')
 assert.match(issue(f,'approach the local Heighliner'),/orbit/)
 assert.ok(f.port&&!f.jump&&!f.guidance)
 const route=localPilot('Heighliner to Arrakis',earth)
 assert.equal(route.action,'heighliner')
 assert.deepEqual(await plan('Heighliner to Arrakis',earth),route)
 assert.equal(localPilot('Fly to Orchard gate',earth).target,'rosjal')
 assert.equal(localPilot('Fly through the gate',earth).mode,'beyond')
})
