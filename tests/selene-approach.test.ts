import '../scripts/terrain'
import assert from 'node:assert/strict'
import test from 'node:test'
import {PerspectiveCamera,Vector3} from 'three'
import {Flight} from '../src/sim/flight'
import {slot} from '../src/sim/warp'
import {placeSite,siteAt} from '../src/expedition/sites'
import {readFlightFile,writeFlightFile} from '../src/expedition/flight-file'
import {onPad,padOffset} from '../src/selene/approach'
import {basePosition,portFrame,SELENE} from '../src/selene/site'
import {searchSorties} from '../src/selene/flights'
import {seleneCamera} from '../src/view/selene-camera'
import {impactField} from '../src/view/selene-regolith'

function fly(f:Flight,dt=.116){
 const phases=new Set<string>()
 let fired=false
 for(let i=0;i<8000&&f.ap&&!f.s.destroyed;i++){
  const g=f.guidance
  if(g)phases.add(g.stage)
  if(f.s.burn>.01)fired=true
  f.advance(dt)
  assert.ok(Number.isFinite(f.d.height))
  assert.ok(f.s.prop>=0&&f.s.prop<=f.s.spec.propellant)
 }
 assert.equal(f.s.destroyed,'')
 assert.ok(fired)
 assert.equal(f.ap,false)
 assert.ok(f.s.onGround&&f.s.gearDown&&f.s.burn===0)
 assert.ok(onPad(f.s,f.e))
 assert.match(f.result,/Selene Terminal · Pad 10B/)
 const location=padOffset(f.s,f.e)
 assert.ok(Math.hypot(location.x,location.z)<.15)
 assert.ok(Math.abs(location.y-f.d.contact)<1e-4)
 assert.ok(f.lastContact>.68&&f.lastContact<1.05)
 assert.equal(siteAt(f)?.id,'moonbase')
 return phases
}
test('Pad 10B is fixed in the Moon frame through a burn, coast and touchdown',()=>{
 const f=new Flight('moon'),start=f.s.p.clone(),velocity=f.s.u.clone()
 f.landAtSelene()
 assert.ok(f.guidance?.selene)
 assert.equal(f.jump,undefined)
 assert.deepEqual(f.s.p,start)
 assert.deepEqual(f.s.u,velocity)
 const phases=fly(f)
 assert.deepEqual([...phases],['coast','deorbit','brake','powered','touchdown'])
 assert.ok(f.s.prop>20000&&f.s.prop<32000)
 const before=padOffset(f.s,f.e)
 for(let i=0;i<40;i++)f.advance(.1)
 assert.ok(before.distanceTo(padOffset(f.s,f.e))<.001)
})
test('Approach from Earth jumps once and flies the full powered descent',()=>{
 const f=new Flight('earth')
 f.landAtSelene()
 assert.ok(f.jump)
 const stages=fly(f,.23)
 assert.ok(stages.has('jump')&&stages.has('deorbit'))
 assert.equal(f.d.id,'moon')
})
test('Selene final approach lands with variable frame times and a working suspension',()=>{
 for(const dt of [.013,.5,.086]){
  const f=new Flight()
  f.startSelene()
  assert.equal(f.s.gear,0)
  assert.equal(f.s.vehicle,'pl01')
  assert.equal(f.seleneLander,true)
  assert.ok(f.d.vr< -430&&f.d.alt>7500)
  const phases=fly(f,dt)
  assert.ok(!phases.has('jump')&&phases.has('brake')&&phases.has('touchdown'))
  assert.ok(f.s.prop>44000&&f.s.prop<48000)
 }
})
test('Manual takeover immediately cuts the guidance burn and allows recapture without moving the ship',()=>{
 const f=new Flight()
 f.startSelene()
 for(let i=0;i<95;i++)f.advance(.1)
 f.cancel()
 assert.equal(f.ap,false);assert.equal(f.s.burn,0)
 assert.equal(f.s.control,'hold')
 f.advance(.22)
 const pos=f.s.p.clone(),vel=f.s.u.clone()
 f.landAtSelene()
 assert.ok(f.guidance?.selene)
 assert.deepEqual(f.s.p,pos);assert.deepEqual(f.s.u,vel)
 fly(f)
})
test('Moon-fixed terrain axes and in-flight cameras stay finite and aligned after rotation',()=>{
 const f=new Flight('moon')
 f.startSelene()
 const cam=new PerspectiveCamera(55,1.81)
 const seen=new Set<string>()
 for(let i=0;i<290;i++){
  f.advance(.1)
  const A=portFrame(f.e.axes('moon')),b=f.e.axes('moon')
  const p=basePosition(A.z.dot(b.x),A.z.dot(b.y),A.z.dot(b.z))
  assert.ok(Math.abs(p.south-1)<1e-8&&Math.abs(p.east)<1e-8)
  seleneCamera(cam,f)
  assert.ok(Number.isFinite(cam.fov+cam.position.length()))
  const t=f.guidance?.selene?.remaining??0
  if(t>9.3)assert.ok(cam.position.length()<20)
  if(t>9.3&&t<37&&f.s.gear>0&&f.s.gear<1)seen.add('struts')
  if(t<9.3&&t>3.9&&cam.position.length()>180)seen.add('tower')
  if(t<3.9&&cam.position.length()>30&&cam.position.length()<100)seen.add('deck')
 }
 assert.deepEqual([...seen],['struts','tower','deck'])
})
test('The portrait deck camera keeps the capsule between guidance and the navball',()=>{
 const f=new Flight('moon'),cam=new PerspectiveCamera(55,410/760)
 f.startSelene()
 let count=0
 for(let i=0;i<270;i++){
  f.advance(.1)
  if((f.guidance?.selene?.remaining??0)>3.9)continue
  seleneCamera(cam,f);cam.updateMatrixWorld();cam.updateProjectionMatrix()
  const at=(z:number)=>.5-.5*new Vector3(0,0,z).applyQuaternion(f.s.q).project(cam).y
  const top=at(-9.6),feet=at(9.8)
  assert.ok(top>.27&&feet<.63&&feet-top>.25)
  count++
 }
 assert.ok(count>35&&f.s.onGround)
})
test('A range of low lunar parking orbits reach the same apron',()=>{
 for(const h of [51000,168000,210000]){
  const f=new Flight('moon'),a=slot('moon',h,f.e,f.time,0)
  f.s.place('moon',a.p,a.u,a.q);f.rebaseOrbit();f.landAtSelene()
  fly(f,.182)
 }
})
test('Reject unsafe orbit and inappropriate vehicles, preserving manual state',()=>{
 const f=new Flight('moon'),s=f.s
 s.shieldOpen=true;s.u.multiplyScalar(.5);f.rebaseOrbit()
 const before=f.snapshot()
 assert.match(f.landAtSelene(),/low, eastbound/)
 assert.deepEqual(f.snapshot(),before)
 const other=new Flight('earth','galactica')
 assert.match(other.landAtSelene(),/PL-01/)
 assert.equal(other.ap,false)
})
test('Lander identity, pad and walking height survive export and import',()=>{
 const f=new Flight()
 assert.ok(placeSite(f,'moonbase'))
 assert.ok(onPad(f.s,f.e))
 assert.ok(Math.abs(f.d.ground-SELENE.deck)<.001)
 const state=f.snapshot()
 const check=readFlightFile(writeFlightFile({state}))
 assert.ok(check)
 const g=new Flight('earth')
 assert.ok(g.resumeSnapshot(state))
 assert.equal(g.seleneLander,true)
 assert.equal(siteAt(g)?.id,'moonbase')
 assert.equal(g.paused,true)
 g.reset('moon')
 assert.equal(g.seleneLander,false)
})
test('Impact basins have relief and filtering, and both starts are searchable',()=>{
 const map=impactField(),pixels=map.image.data
 assert.ok(pixels?.some((x,i)=>i%4===0&&x>194))
 assert.ok(map.generateMipmaps)
 map.dispose()
 assert.equal(searchSorties('moon base')[0].id,'moonbase')
 assert.equal(searchSorties('viper fighter')[0].id,'viper')
})

test('Every lunar landing vehicle retains its hull and lands from final, orbit and a jump',async()=>{
 const {vehicleIds,canLandVehicle}=await import('../src/sim/vehicles')
 for(const id of vehicleIds.filter(id=>canLandVehicle(id))){
  for(const entry of ['final','moon','earth']){
   const f=new Flight(entry==='earth'?'earth':'moon',id)
   if(entry==='final')f.startSelene(id)
   else f.landAtSelene()
   assert.ok(f.guidance?.selene,id+' '+entry)
   fly(f,.16)
   assert.equal(f.s.vehicle,id)
   assert.ok(f.s.prop>0)
  }
 }
})
