import '../scripts/terrain'
import test from 'node:test'
import assert from 'node:assert/strict'
import {Flight} from '../src/sim/flight'
import {B,jumpClearance} from '../src/sim/world'
import {instruments} from '../src/sim/telemetry'
import {pointJump,validMapJump} from '../src/sim/map-jump'
import {JUNCTION,slot} from '../src/sim/warp'
import {vehicleClearance} from '../src/sim/carrier'
import {earthEntryReserve} from '../src/sim/starship'

function complete(f:Flight){
 assert.ok(f.ap,f.events[0]?.text)
 for(let i=0;i<2000&&f.ap;i++)f.advance(.143)
 assert.ok(!f.ap&&!f.s.destroyed&&f.events[0]?.kind!=='warn',f.s.destroyed||f.events[0]?.text)
}

test('Starship clears Dimorphos terrain and retains room to jump after launch',()=>{
 const f=new Flight('earth','starship')
 const id='dimorphos',b=B[id],floor=vehicleClearance(id,'starship')
 const {x,y}=f.e.axes(id)
 const point=(h:number)=>pointJump(id,x.clone().multiplyScalar(b.r+h),y)
 const low=point(36)
 assert.ok(validMapJump(low,f.e,JUNCTION,'pl01'))
 assert.ok(!validMapJump(low,f.e,JUNCTION,'starship'))
 assert.match(f.navigate('warp',id,undefined,undefined,low),/62 m/)
 assert.match(f.navigate('orbit',id,.036),/62 m/)
 assert.ok(!f.ap)
 f.navigate('warp',id,undefined,undefined,point(floor))
 complete(f)
 assert.ok(f.d.height>jumpClearance(id))
 f.navigate('land',id)
 complete(f)
 assert.ok(f.s.onGround&&f.lastContact<1)
 f.navigate('launch',id)
 complete(f)
 assert.ok(f.d.height>jumpClearance(id))
 assert.ok(Math.abs(f.d.alt-floor)<.15)
 f.navigate('warp','earth')
 complete(f)
})

test('A coasting carrier is subject to the same tidal limit as a piloted one',()=>{
 const f=new Flight('earth','galactica')
 f.deployLander()
 const c=f.carrier!,orbit=slot('cygnus',25e6,f.e,f.time)
 c.place('cygnus',orbit.p,orbit.u,orbit.q)
 f.advance(.025)
 assert.match(c.destroyed,/tidal/)
 assert.equal(f.carrier,undefined)
 assert.ok(!f.canRecoverLander&&!f.canRendezvous&&!f.s.destroyed)
})

test('Neither a normal jump nor a rendezvous can bypass impact before the junction',()=>{
 const f=new Flight('earth','galactica')
 f.deployLander()
 f.navigate('warp','phobos')
 complete(f)
 f.s.u.copy(f.d.n).multiplyScalar(-f.d.height/1.5)
 f.d=instruments(f.s,f.e)
 const state=f.snapshot()
 assert.match(f.navigate('warp','moon'),/clearance/)
 assert.match(f.rendezvousCarrier(),/clearance/)
 assert.deepEqual(f.snapshot(),state)
})

test('Repeated rendezvous and docking preserve both tanks, dry mass and thermal history',()=>{
 const f=new Flight('earth','galactica'),mother=f.s,carrierFuel=mother.prop
 const firstMass=mother.mass
 let consumed=0
 for(let trip=0;trip<3;trip++){
  f.deployLander()
  assert.equal(f.s.ablation,trip*.1)
  f.s.ablation=(trip+1)*.1
  consumed=f.s.spec.propellant-f.s.prop
  assert.ok(Math.abs(f.s.mass+mother.mass+consumed-firstMass)<1e-5)
  f.navigate('warp','moon')
  complete(f)
  const time=f.time,p=f.s.prop
  f.rendezvousCarrier()
  complete(f)
  assert.ok(f.time>time&&f.canRecoverLander)
  assert.equal(f.s.prop,p)
  f.recoverLander()
  assert.equal(f.s,mother)
  assert.equal(mother.prop,carrierFuel)
  assert.ok(Math.abs(mother.mass+consumed-firstMass)<1e-5)
 }
 assert.ok(consumed>10)
})

test('Holding thrust below lunar liftoff consumes propellant without breaking contact',()=>{
 const f=new Flight('moon','starship')
 f.navigate('land','moon')
 complete(f)
 const s=f.s,initial=s.mass,force=.01*s.available*initial
 f.setThrottle(.01)
 for(let i=0;i<10;i++)f.advance(.1)
 assert.ok(s.onGround&&Math.abs(f.d.height)<.001)
 assert.ok(Math.abs(initial-s.mass-force/s.exhaust)<1e-6)
 f.setThrottle(1)
 f.advance(.2)
 assert.ok(!s.onGround&&f.d.height>0)
})

test('The last guided engine pulse delivers all remaining impulse before cutoff',()=>{
 const f=new Flight('moon','starship')
 f.navigate('land','moon')
 for(let i=0;i<1000&&f.s.burn<.1;i++)f.advance(.04)
 assert.ok(f.s.burn>.1)
 f.s.prop=2
 const before=f.time,dv=f.s.deltaV,coast=Flight.branch(f.snapshot())
 f.setRate(1);f.advance(.025);coast.advance(.025)
 assert.equal(f.s.prop,0)
 assert.match(f.events[0].text,/exhausted/)
 assert.ok(Math.abs(f.time-before-.025)<1e-9)
 assert.ok(Math.abs(f.s.u.distanceTo(coast.s.u)-dv)<1e-6)
})

test('Earth entry accounts for deorbit propellant and offloads the surplus only once',()=>{
 const f=new Flight('earth','starship'),s=f.s,initial=s.mass
 f.navigate('entry','earth')
 for(let i=0;i<1000&&!s.offloaded;i++)f.advance(.1)
 assert.equal(s.prop,earthEntryReserve)
 assert.ok(s.offloaded>0)
 assert.ok(Math.abs(initial*Math.exp(-s.impulse/s.exhaust)-s.mass-s.offloaded)<1e-5)
 const offload=s.offloaded
 f.cancel()
 f.navigate('entry','earth')
 f.advance(.1)
 assert.equal(s.offloaded,offload)
 assert.ok(s.prop<=earthEntryReserve)
})

test('The orbit picker raises its floor for hulls subject to tidal failure at the catalog minimum',()=>{
 for(const [id,vehicle] of [['cygnus','galactica'],['lich','starship'],['lich','galactica']] as const){
  const f=new Flight('earth',vehicle),floor=vehicleClearance(id,vehicle),b=B[id]
  assert.ok(floor>0)
  assert.match(f.navigate('warp',id,(floor-1)/1000),/Tidal forces/)
  assert.equal(!!f.jump,false)
  const here=(h:number)=>pointJump(id,f.s.p.clone().set(b.r+h,0,0),b.pole)
  assert.equal(validMapJump(here(floor-1),f.e,JUNCTION,vehicle),false)
  assert.equal(validMapJump(here(floor),f.e,JUNCTION,vehicle),true)
  f.navigate('warp',id,floor/1000);complete(f)
  assert.equal(f.s.primary,id)
  assert.equal(f.s.destroyed,'')
  f.navigate('warp','earth');complete(f)
  assert.equal(f.s.primary,'earth')
 }
})
