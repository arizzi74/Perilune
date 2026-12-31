import test from 'node:test'
import assert from 'node:assert/strict'
import {Flight} from '../src/sim/flight'
import {B} from '../src/sim/world'
import {localPilot} from '../src/ui/local-pilot'
import {flyCourse,imperialOrder,plotOrder} from '../src/ui/imperial-orders'
import {plan,pilotIntent,validate} from '../src/ai/planner.mjs'

const earth={primary:'earth',target:'moon',vehicle:'ornithopter',phase:'Orbit'} as const
const noNetwork=(t:test.TestContext)=>t.mock.method(globalThis,'fetch',()=>{throw Error('Unexpected request to a service')})
function issue(f:Flight,q:string){
 const cmd=localPilot(q,{primary:f.d.id,target:f.target,vehicle:f.s.vehicle,phase:f.phase})
 const actions:string[]=[]
 const dispatch=(key:string)=>actions.push(key)
 const result=cmd.action==='course'?flyCourse(f,cmd,dispatch):imperialOrder(f,cmd,dispatch)
 return {cmd,actions,result}
}

test('Literal travel orders resolve to the same destination, arrival and drive offline and in voice',async t=>{
 const network=noNetwork(t)
 for(const [text,method,target,mode] of [
  ['Take me to Mars on conventional engines','conventional','mars','orbit'],
  ['Computer, fly to the Moon using our main engines, please.','conventional','moon','orbit'],
  ['Use conventional engines to go to Mars then land','conventional','mars','land'],
  ['Approach the Caladan gate with impulse engines','conventional','caladan','heighliner'],
  ['Warp to Proxima b','warp','proximab','orbit'],
  ['Go to Ix at warp','warp','ix','orbit'],
  ['Navigate to the Dune gate via Alcubierre drive','warp','arrakis','heighliner'],
  ['Use the Heighliner to get to Arrakis then land','heighliner','arrakis','land'],
  ['Take a high liner to Dan','heighliner','caladan','orbit'],
  ['Fly to Caladan through the Heighliner','heighliner','caladan','orbit'],
  ['Travel to Giedi Prime by dimensional jump','jump','giedi','orbit'],
  ['Jump to Mars then enter the atmosphere','jump','mars','entry'],
  ['Use the jump drive to land on Earth','jump','earth','land'],
  ['Go to Proxima b using the warp drive','warp','proximab','orbit'],
 ] as const){
  const cmd=localPilot(text,earth)
  assert.deepEqual([cmd.action,cmd.propulsion,cmd.target,cmd.mode],['course',method,target,mode],text)
  assert.deepEqual(await plan(text,earth),cmd,text)
  assert.deepEqual(pilotIntent({action:'answer'},text,earth.primary,earth.target),cmd,text)
  assert.throws(()=>validate(cmd),/Invalid command/)
 }
 const q='Warp to Europa at 250 km with 70 degrees inclination'
 const measured=localPilot(q,earth)
 assert.deepEqual([measured.amount,measured.inclination,measured.propulsion],[250,70,'warp'])
 assert.deepEqual(await plan(q,earth),measured)
 assert.equal(network.mock.callCount(),0)
})

test('Conventional and dimensional departures keep the same craft and clock',()=>{
 const f=new Flight('earth','ornithopter')
 const {s,time,startCount}=f
 const transfer=issue(f,'Take me to Mars on conventional engines')
 assert.equal(f.guidance?.mode,'transfer')
 assert.equal(f.guidance?.target,'mars')
 assert.ok(!f.jump)
 assert.deepEqual(transfer.actions,['flight-silent'])
 f.cancel()
 const jump=issue(f,'Jump to Ix')
 assert.deepEqual(jump.actions,['flight-silent'])
 assert.ok(f.jump)
 assert.equal(f.guidance?.target,'ix')
 assert.equal(f.s,s);assert.equal(f.time,time);assert.equal(f.startCount,startCount)
})

test('Guided warp is a translating field on equipped ships and refuses incompatible hulls',()=>{
 for(const hull of ['asterion','enterprise','ornithopter','pl01'] as const){
  const f=new Flight('earth',hull)
  const {s,startCount}=f
  const {actions,result}=issue(f,'Warp to Proxima b')
  assert.equal(f.s,s);assert.equal(f.startCount,startCount)
  assert.ok(!f.jump)
  if(hull==='asterion'||hull==='enterprise'){
   assert.deepEqual(actions,['flight-silent'])
   assert.equal(f.guidance?.cruise?.target,'proximab')
   assert.match(result,/Warp to/)
  }else{
   assert.deepEqual(actions,[])
   assert.ok(!f.guidance)
   assert.match(result,/Asterion.*Enterprise/)
  }
 }
})

test('A requested passage guides the active ship to the local gate and queues the named district',()=>{
 const f=new Flight('earth','ornithopter')
 const {s,time,startCount}=f
 const {cmd,actions}=issue(f,'Use the Heighliner to land at New Arrakeen')
 assert.deepEqual(actions,['flight-silent'])
 assert.equal(cmd.district,'palace')
 assert.equal(f.arrakisSite,'palace')
 assert.equal(f.guidance?.target,'earth')
 assert.equal(f.guidance?.mode,'heighliner')
 assert.equal(f.pending?.mode,'land')
 assert.equal(f.pending?.target,'arrakis')
 assert.equal(f.pending?.propulsion,'heighliner')
 assert.ok(!f.jump&&!f.liners.pilot&&!f.port)
 assert.equal(f.s,s);assert.equal(f.startCount,startCount);assert.equal(f.time,time)
})

test('Missing propulsion opens the active flight planner. An explicit station approach stays separate',()=>{
 const f=new Flight('earth','ornithopter'),original=f.s
 for(const [q,expected] of [
  ['Take me to Ix','plot/ix/orbit'],['Orbit Arrakis','plot/arrakis/orbit'],
  ['Land on Ix','plot/ix/land'],['Heighliner to Arrakis','heighliner/arrakis']
 ]){
  assert.deepEqual(issue(f,q).actions,[expected],q)
  assert.ok(!f.guidance&&!f.jump&&!f.port&&!f.liners.pilot)
  assert.equal(f.s,original)
 }
 plotOrder('mars','orbit',action=>assert.equal(action,'plot/mars/orbit//350/0'),350,0)
 const request=issue(f,'Approach the Caladan gate')
 assert.deepEqual(request.actions,['flight-silent'])
 assert.equal(f.gateTarget,'caladan')
 assert.ok(f.jump&&!f.liners.pilot)
})

test('Contradictory methods, partial itineraries, unsafe speech and forged parameters cannot silently switch drives',()=>{
 const f=new Flight('earth','pl01')
 for(const q of ['Do not warp to Proxima b','Warp to Proxima b?','If ready, warp to Mars',
  'Warp to Jupiter using conventional engines','Take me to Earth or Mars by warp','Take me to Ix on conventional engines and start a new flight',
  'Use the Heighliner to get to Arrakis then land and take off','Use conventional engines to get to Mars then jump to Earth']){
  assert.equal(localPilot(q,earth).action,'answer',q)
 }
 for(const change of [{target:'unknown'},{propulsion:'invalid'},{mode:'start'},{mode:'land',amount:20},{inclination:-1},
   {district:'ruins'},{amount:B.mars.r*1e7},{amount:NaN}]){
  const request={...localPilot('Go to Mars by warp',earth),...change} as Parameters<typeof flyCourse>[1]
  assert.ok(flyCourse(f,request,()=>assert.fail('Unvalidated course')))
 }
 assert.ok(!f.guidance&&!f.jump)
 assert.throws(()=>validate({action:'orbit',target:'mars',propulsion:'warp'}))
 assert.match(issue(f,'Fly to Ix using conventional engines').result,/No powered transfer/)
 assert.ok(!f.guidance&&!f.jump)
})
