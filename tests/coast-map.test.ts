import test from 'node:test'
import assert from 'node:assert/strict'
import {Flight} from '../src/sim/flight'
import {coastTrack} from '../src/sim/coast-map'
import {slot,JUNCTION} from '../src/sim/warp'
import {validMapJump} from '../src/sim/map-jump'
import {instruments} from '../src/sim/telemetry'
import {B,circular,type Id} from '../src/sim/world'
import {entryWindow} from '../src/sim/tidal-entry'
import {v} from '../src/sim/math'

test('Coast samples follow unpowered flight and retain local extrema after compression',()=>{
 const f=new Flight('wasp12b'),seed=f.snapshot(),before=structuredClone(seed)
 const arc=coastTrack(seed)
 assert.ok(arc&&!arc.event)
 assert.ok(arc.path.length>300&&arc.path.length<=842)
 assert.deepEqual(seed,before)
 assert.deepEqual(f.snapshot(),before)
 assert.ok(Math.abs(arc.end-f.orbitPeriod*2.2)<1e-5)
 f.setRate(1600)
 let max=0,previous=-1
 for(const [t,x,y,z,alt] of arc.path){
  assert.ok(t>previous&&Number.isFinite(t+x+y+z+alt))
  previous=t;max=Math.max(alt,max)
  while(t>f.time+.00001)f.advance(Math.min(.2,(t-f.time)/f.actualRate))
  assert.ok(f.s.p.distanceTo(v(x,y,z))<30000,'forecast at '+t)
  assert.ok(Math.abs(v(x,y,z).length()-B.wasp12b.r-alt)<.02)
 }
 assert.ok(max>79e6&&max<81e6)
})
test('An inclined forecast ends at the atmosphere, with a vector in the original frame',()=>{
 const id='wasp12b',f=new Flight(id)
 const start=slot(id,B[id].orbit,f.e,0,90)
 f.s.place(id,start.p,start.u,start.q)
 f.d=instruments(f.s,f.e)
 const track=coastTrack(f.snapshot())!
 assert.deepEqual(track.event,{body:id,kind:'entry'})
 assert.ok(track.end>5700&&track.end<5800)
 assert.ok(Math.abs(track.path.at(-1)![4]-B[id].atmos)<.002)
 f.s.throttle=.2
 assert.equal(coastTrack(f.snapshot()),null)
})
test('Only the precise automatic insertion vectors can use a special parking speed on a jump point',()=>{
 const f=new Flight()
 const options={
  phobos:[1000,2400,2450,2670,2671,3800],deimos:[3000],dimorphos:[35,54,55,64,65,70],
  amalthea:[7000,30000],hde:[1.5e9,2.3e9,4.1e9,4.7e9],mimas:[26000],proteus:[35000],wasp12b:[3e7,36081000]
 } satisfies Partial<Record<Id,number[]>>
 for(const [key,heights] of Object.entries(options)){
  const id=key as Id
  for(const t of [JUNCTION,76528.125])for(const h of heights){
   const what:string=id+' at '+h
   const {p,u}=slot(id,h,f.e,t)
   assert.equal(validMapJump({target:id,p,u},f.e,t),true,what)
   assert.equal(validMapJump({target:id,p,u:u.clone().multiplyScalar(1.00001)},f.e,t),false,what)
   assert.equal(validMapJump({target:id,p,u:u.clone().negate()},f.e,t),false,what)
   const pilot=slot(id,h,f.e,t,90)
   assert.ok(Math.abs(pilot.u.length()/circular(B[id],pilot.p.length())-1)<1e-8,what)
  }
 }
})
test('Entry guidance uses a delayed tidal window after an hour of retrograde coasting',()=>{
 const f=new Flight('wasp12b')
 f.setRate(200)
 for(let i=0;i<150;i++)f.advance(.12)
 f.setTimeAuto()
 const before=f.snapshot(),window=entryWindow(f.s,f.time)!
 assert.deepEqual(f.snapshot(),before)
 assert.ok(window.delay>9000&&window.delay<11000)
 const requested=f.time
 f.navigate('entry','wasp12b')
 let ignition=-1
 for(let i=0;i<1150&&f.ap&&f.d.alt>f.d.b.atmos;i++){
  const t=f.time
  f.advance(.143)
  if(ignition<0&&f.s.impulse>0){
   ignition=f.time
   assert.ok(t<=requested+window.delay+.0001)
   assert.ok(ignition>=requested+window.delay)
  }
 }
 assert.ok(ignition>0&&f.s.impulse>3000&&f.d.alt<=f.d.b.atmos)
 assert.equal(f.s.destroyed,'')
 assert.equal(f.d.id,'wasp12b')
})
