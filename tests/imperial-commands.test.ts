import test from 'node:test'
import assert from 'node:assert/strict'
import {imperiumWorlds} from '../src/imperium/worlds'
import {imperialNames} from '../src/shared/imperial-names.mjs'
import {imperialIntent} from '../src/shared/imperial-commands.mjs'
import {plan,validate} from '../src/ai/planner.mjs'
import {localPilot} from '../src/ui/local-pilot'
import {gearLock,imperialOrder} from '../src/ui/imperial-orders'
import {B,destinations} from '../src/sim/world'
import {Flight} from '../src/sim/flight'
import {duneVehicles} from '../src/sim/vehicles'
import {stagePort} from '../src/imperium/approach'
import {districts} from '../src/imperium/districts'

const earth={primary:'earth',target:'moon',phase:'Orbit'} as const
const ix={primary:'ix',target:'ix',phase:'Approach fix'} as const
function noNetwork(ctx:test.TestContext){
 ctx.mock.method(globalThis,'fetch',()=>{throw new Error('Unexpected request to command model')})
}

test('Literal routes and landing sites agree in the pilot console and voice planner',async ctx=>{
 noNetwork(ctx)
 assert.deepEqual(imperialNames,imperiumWorlds.map(({id,name,site,aliases})=>[id,name,site,...aliases]))
 for(const {id,name,aliases,site} of imperiumWorlds){
  for(const label of [id,name,...aliases]){
   const text='Heighliner to '+label,cmd=localPilot(text,earth)
   assert.deepEqual([cmd.action,cmd.target],['heighliner',id],text)
   assert.deepEqual(await plan(text,earth),cmd,text)
   assert.throws(()=>validate(cmd),/Invalid command/)
  }
  for(const label of [name,site,site.split(' · ')[0]]){
   const text='Land at '+label,cmd=localPilot(text,earth)
   assert.deepEqual([cmd.action,cmd.target],['imperium-descent',id],text)
   assert.deepEqual(await plan(text,earth),cmd,text)
  }
 }
})

test('Arrakis districts and the Imperial Palace on Kaitain are distinct in typed and spoken orders',async ctx=>{
 noNetwork(ctx)
 for(const [text,target,mode] of [
  ['Land at the Imperial Palace','kaitain',undefined],
  ['Land at the Imperial Palace on Arrakis','arrakis','palace'],
  ['Fly to the Emperor’s Palace on Arrakis','arrakis','palace'],
  ['Fly to New Arrakeen','arrakis','palace'],
  ['Land at the Imperial Basin','arrakis','palace'],
  ['Go to the Fremen ruins on Arrakis','arrakis','ruins'],
  ['Land at the windtrap field','arrakis','ruins'],
  ['Land at the Shield Wall','arrakis','shield'],
  ['Land at Arrakeen','arrakis','shield']
 ] as const){
  const cmd=localPilot(text,earth)
  assert.deepEqual([cmd.action,cmd.target,cmd.mode],['imperium-descent',target,mode],text)
  assert.deepEqual(await plan(text,earth),cmd,text)
 }
})

test('Spoken and typed landing orders cannot restage a crossing or change the arrival district mid-flight',async ctx=>{
 noNetwork(ctx)
 for(const vehicle of duneVehicles){
  const f=new Flight('earth',vehicle)
  f.s.prop*=.7
  assert.ok(f.chooseLiner('earth','arrakis','auto'))
  f.arrakisSite='ruins'
  const {s,time,startCount}=f,fuel=s.prop,pilot=f.liners.pilot
  for(const t of [0,9,13,20]){
   while(f.time<time+t)f.advance(.25)
   assert.equal(s.primary,t<12?'earth':'arrakis')
   assert.match(gearLock(f)!,/Heighliner/)
   const state={primary:f.d.id,target:f.target,phase:f.phase}
   for(const text of ['Land at New Arrakeen','Land on Arrakis','Enter orbit around Ix']){
    const cmd=localPilot(text,state)
    assert.deepEqual(await plan(text,state),cmd)
    assert.match(imperialOrder(f,cmd,()=>assert.fail('Opened an overlay during transit')),/crossing/)
    assert.equal(f.liners.pilot,pilot)
    assert.equal(f.arrakisSite,'ruins')
    assert.equal(f.startCount,startCount)
    assert.equal(s.prop,fuel)
   }
  }
  for(let i=0;i<32&&f.liners.pilot;i++)f.advance(.25)
  assert.equal(gearLock(f),undefined)
  const calls:string[]=[]
  const cmd=localPilot('Land here',{primary:f.d.id,target:f.target})
  imperialOrder(f,cmd,key=>calls.push(key))
  assert.deepEqual(calls,['flight-silent'])
  assert.equal(f.guidance?.arrival?.district,'ruins')
  assert.equal(f.s,s)
  assert.equal(s.prop,fuel)
  assert.equal(f.startCount,startCount)
 }
})

test('Land here at a stationary gate, then address each Arrakis district by its full name',async ctx=>{
 noNetwork(ctx)
 for(const vehicle of duneVehicles){
  const f=new Flight('arrakis',vehicle),s=f.s
  f.chooseLiner('arrakis','ix','approach')
  const count=f.startCount
  const calls:string[]=[]
  imperialOrder(f,localPilot('Land here',{primary:'arrakis',target:'ix'}),key=>calls.push(key))
  assert.deepEqual(calls,['flight-silent'])
  assert.equal(f.liners.pilot,undefined)
  assert.equal(f.guidance?.arrival?.district,'shield')
  assert.equal(f.s,s)
  assert.equal(f.startCount,count)
  stagePort(f,'arrakis',vehicle,'day','ruins')
  assert.match(gearLock(f)!,/stays down/)
  const state={primary:'arrakis',target:'arrakis',phase:f.phase} as const
  for(const district of districts){
   const text='Land at '+district.name,cmd=localPilot(text,state)
   assert.equal(cmd.mode,district.id)
   assert.deepEqual(await plan(text,state),cmd)
   imperialOrder(f,cmd,key=>calls.push(key))
   assert.equal(calls.at(-1),district.id==='ruins'?'port/land':'imperium-district/'+district.id)
  }
 }
 const f=new Flight('arrakis','pl01'),calls:string[]=[]
 const original=f.s,start=f.startCount
 f.arrakisSite='palace'
 imperialOrder(f,localPilot('Land here',{primary:'arrakis'}),key=>calls.push(key))
 assert.deepEqual(calls,['flight-silent'])
 assert.equal(f.s,original)
 assert.equal(f.startCount,start)
 assert.equal(f.guidance?.mode,'land')
 const text='Open Heighliner routes',cmd=localPilot(text,earth)
 assert.deepEqual(await plan(text,earth),cmd)
 assert.equal(cmd.action,'heighliner')
})

test('Imperial routes, maps, landings and vehicle previews bypass the command model',async ctx=>{
 noNetwork(ctx)
 for(const [text,action,target] of [
  ['Computer, please route to Ix.','heighliner','ix'],['Take me to Giedi Prime','heighliner','giedi'],
  ['Heighliner to Arrakis','heighliner','arrakis'],['High liner to Dune','heighliner','arrakis'],
  ['Plot a route to Geidi Prime','heighliner','giedi'],['Take a Heighliner to Dan','course','caladan'],
  ['Land at Castle Caladan','imperium-descent','caladan'],['Land on Ix','imperium-descent','ix'],
  ['Begin descent to Vernii','imperium-descent','ix'],['Land at Arrakeen','imperium-descent','arrakis'],
  ['Land here','imperium-descent','ix'],['Orbit Caladan','imperium-orbit','caladan'],
  ['Jump to Kaitain','imperium-orbit','kaitain'],['Show me Xuttuh','imperium','ix'],
  ['Show Giedi Prime on the map','imperium','giedi'],['Open Imperial atlas','imperium','ix'],
  ['Inspect the Kite ornithopter','hangar','ornithopter'],['Fly the thopter','hangar','ornithopter'],
  ['Preview the spice lighter','hangar','lighter'],['Use the Ixian courier','hangar','ixian']
 ]){
  const cmd=localPilot(text,ix)
  assert.deepEqual([cmd.action,cmd.target??cmd.mode],[action,target],text)
  assert.deepEqual(await plan(text,ix),cmd,text)
 }
 for(const [text,mode] of [['Take off','lift'],['Return to orbit','orbit'],['Hover','brake'],['Free flight','free']]){
  const cmd=localPilot(text,ix)
  assert.deepEqual([cmd.action,cmd.target,cmd.mode],['port','ix',mode],text)
  assert.deepEqual(await plan(text,ix),cmd,text)
 }
})

test('Imperial commands reject ambiguity, negations, questions and orbital catalogue names',()=>{
 for(const id of destinations){
  for(const label of [id,B[id].name])for(const verb of ['Orbit','Land on','Go to','Show me','Heighliner to']){
   const text=verb+' '+label
   assert.equal(imperialIntent(text),undefined,text)
  }
 }
 for(const text of ['If I land on Ix','Do not fly to Caladan','Route to Ix?','Would you go to Giedi Prime',
  'Heighliner to Ix or Arrakis','Land on Ix and launch','Land at Castle','Take me to Giedi Prime/auto',
  'Land at Ix. Then lift off','Fly to Cast','Land on IX-V','Can you take me to Dune','Orbit Ix and land',
  'Do not lift off','Should I return to orbit?','Land on the planet made of sand','Select the ixian/launch']){
  assert.equal(imperialIntent(text,'ix'),undefined,text)
  assert.equal(localPilot(text,ix).action,'answer',text)
 }
 for(const text of ['Orbit at 200 km','Set inclination to 37 degrees','Orbit target'])assert.doesNotThrow(()=>localPilot(text,ix))
 assert.equal(localPilot('Land on Io',ix).target,'io')
 assert.equal(localPilot('Launch',earth).action,'launch')
})

test('Typed and spoken Vernii lift orders require a parked ship and cannot reverse a moving deck',async ctx=>{
 noNetwork(ctx)
 const commands=async(text:string)=>{
  const cmd=localPilot(text,ix)
  assert.deepEqual(await plan(text,ix),cmd,text)
  return cmd
 }
 const lower=await commands('Computer, take the lift down.')
 const enter=await commands('Descend to Vernii')
 const raise=await commands('Raise the lift')
 const leave=await commands('Return to the surface')
 assert.deepEqual([lower.mode,enter.mode,raise.mode,leave.mode],['vernii-down','vernii','vernii-up','vernii-up'])
 for(const text of ['Take the freight elevator to Vernii','Lower the freight deck','Ride the lift down']){
  assert.deepEqual(await commands(text),lower)
 }
 for(const text of ['Take the lift back up','Go back to the surface'])assert.deepEqual(await commands(text),raise)
 const land=await commands('Land on Ix')
 assert.equal(land.action,'imperium-descent')
 assert.equal(land.mode,undefined)
 assert.equal(localPilot('Lift off',ix).mode,'lift')
 assert.equal(localPilot('Descend to Vernii',earth).action,'imperium-descent')
 for(const text of ['Raise the lift?','Never lower the lift','Take the lift down and launch','Raise the lift off']){
  assert.equal(imperialIntent(text,'ix'),undefined)
 }
 const forbidden=()=>assert.fail('Lift command changed the flight')
 for(const v of duneVehicles){
  const f=new Flight('earth',v)
  assert.ok(stagePort(f,'ix',v))
  const port=f.port!,calls:string[]=[]
  const button=(key:string)=>{
   calls.push(key)
   if(key==='port/vernii')assert.ok(port.useLift())
  }
  assert.match(imperialOrder(f,lower,forbidden),/Land/)
  imperialOrder(f,enter,button)
  assert.deepEqual(calls.splice(0),['port/land'])
  port.p.set(0,f.s.spec.gearHeight,0);port.u.setScalar(0)
  port.landed=true;f.advance(.02)
  assert.match(imperialOrder(f,enter,forbidden,true),/Return to flight/) // EVA
  assert.match(imperialOrder(f,leave,forbidden),/Already/)
  assert.match(imperialOrder(f,land,forbidden),/Already landed/)
  const ship=f.s,fuel=ship.prop
  assert.match(imperialOrder(f,v==='lighter'?lower:enter,button),/Descending/)
  assert.deepEqual(calls.splice(0),['flight-silent','port/vernii'])
  const ride=port.lift!
  for(const cmd of [enter,raise,lower,leave])assert.match(imperialOrder(f,cmd,forbidden),/stop/)
  for(let i=0;i<160;i++)f.advance(.25)
  assert.ok(ride.bottom)
  for(const cmd of [enter,lower])assert.match(imperialOrder(f,cmd,forbidden),/Already/)
  for(const verb of ['Return to orbit','Take off','Free flight'])assert.match(imperialOrder(f,localPilot(verb,ix),forbidden),/surface/)
  assert.match(imperialOrder(f,raise,forbidden,true),/Return to flight/)
  assert.match(imperialOrder(f,v==='ixian'?raise:leave,button),/Raising/)
  assert.deepEqual(calls,['flight-silent','port/vernii'])
  assert.ok(ride.ascending)
  assert.match(imperialOrder(f,enter,forbidden),/stop/)
  for(let i=0;i<160;i++)f.advance(.25)
  assert.equal(port.lift,undefined)
  assert.equal(f.s,ship)
  assert.equal(ship.prop,fuel)
 }
})
