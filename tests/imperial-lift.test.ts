import test from 'node:test'
import assert from 'node:assert/strict'
import {Flight,type Snapshot} from '../src/sim/flight'
import {duneVehicles} from '../src/sim/vehicles'
import {G0} from '../src/sim/math'
import {readFlightFile,writeFlightFile} from '../src/expedition/flight-file'
import {VerniiLift,liftDuration,liftValid,shaftDepth} from '../src/imperium/lift'
import {stageVernii,stagePort,leavePort,localPoint} from '../src/imperium/approach'

function near(actual:number,wanted:number,tol=1e-6){
 assert.ok(Math.abs(actual-wanted)<tol,actual+' instead of '+wanted)
}
function advance(f:Flight,seconds:number){
 for(;seconds>1e-9;seconds-=.25)f.advance(Math.min(.25,seconds))
}

test('Freight lift locks close before motion and the bridge extends only after stopping',()=>{
 const ride=new VerniiLift()
 assert.equal(shaftDepth,960)
 assert.equal(ride.ascend(),false)
 ride.step(-1);ride.step(0)
 near(ride.remaining,liftDuration)
 near(ride.railing,0);near(ride.bridge,0)
 ride.step(.9)
 assert.ok(ride.railing>0&&ride.railing<1)
 near(ride.depth,0);near(ride.speed,0);near(ride.acceleration,0)
 ride.step(.9)
 near(ride.railing,1);near(ride.depth,0)
 ride.step(liftDuration/2-1.8)
 near(ride.depth,shaftDepth/2);near(ride.speed,50);near(ride.acceleration,0)
 ride.step(liftDuration/2-.9)
 near(ride.depth,shaftDepth);near(ride.speed,0);near(ride.acceleration,0)
 assert.ok(ride.bridge>0&&ride.bridge<1&&!ride.bottom)
 assert.equal(ride.ascend(),false)
 ride.step(10)
 assert.ok(ride.bottom&&!ride.moving)
 near(ride.bridge,1);near(ride.remaining,0)
 assert.ok(ride.ascend())
 ride.step(1.8)
 near(ride.bridge,0);near(ride.depth,shaftDepth)
 ride.step(liftDuration)
 assert.ok(ride.top&&!ride.moving)
 near(ride.railing,0);near(ride.depth,0);near(ride.speed,0)
})

test('Vertical speed and acceleration agree with the position derivative on both legs',()=>{
 const dt=.001
 for(const rising of [false,true]){
  const at=(t:number)=>VerniiLift.from({at:rising?liftDuration-t:t,rising})
  for(let i=1;i<200;i++){
   const t=i*liftDuration/200,here=at(t),before=at(t-dt),after=at(t+dt)
   near((after.depth-before.depth)/(2*dt),here.speed)
   near((after.speed-before.speed)/(2*dt),here.acceleration)
   assert.ok(Math.abs(here.speed)<=50.001&&Math.abs(here.acceleration)<4.28)
   if(Math.abs(here.speed)>.001)assert.ok(here.railing===1&&here.bridge===0)
  }
 }
})

function checkLocks(f:Flight){
 const p=f.port!,ride=p.lift!
 assert.ok(ride&&p.landed&&f.s.onGround&&f.s.gearDown)
 f.setThrottle(1);p.liftoff();p.guide();leavePort(f)
 assert.ok(!f.ap&&!f.s.throttle&&!p.speed)
 assert.match(f.navigate('launch','ix'),/freight lift/i)
 assert.match(f.navigate('orbit','arrakis'),/freight lift/i)
 assert.equal(f.chooseLiner('ix','arrakis','auto'),false)
 assert.equal(f.port,p);assert.equal(p.lift,ride)
}

test('A landed ship follows the rotating cradle with no fuel use until the surface unlocks',()=>{
 for(const hull of duneVehicles){
  const f=new Flight()
  stagePort(f,'ix',hull)
  const p=f.port!,ship=f.s
  assert.equal(p.useLift(),false)
  p.guide()
  for(let i=0;i<130&&!p.landed;i++)f.advance(.5)
  assert.ok(p.landed)
  // Simulate an off-centre touchdown, clear of the rim even for a lighter.
  p.p.set(10,ship.spec.gearHeight,-13);p.yaw=.59;f.advance(.02)
  const fuel=ship.prop
  for(const down of [true,false]){
   assert.ok(p.useLift())
   assert.equal(p.useLift(),false)
   checkLocks(f)
   assert.equal(f.phase,down?'Descending':'Ascending')
   f.paused=true;f.advance(.5)
   near(p.lift!.remaining,liftDuration)
   f.paused=false
   advance(f,12.9)
   checkLocks(f)
   const pos=ship.p.clone(),velocity=ship.u.clone()
   const dt=.001
   f.advance(dt)
   assert.ok(ship.p.clone().sub(pos).divideScalar(dt).distanceTo(velocity)<.01)
   near(f.d.vr,-p.lift!.speed);near(f.d.surfaceRate,f.d.vr)
   near(ship.load,(f.d.gravity-p.lift!.acceleration)/G0)
   near(f.d.ground,-p.depth);near(f.d.height,0)
   const q=localPoint(ship.p,p.frame,p.r)
   near(q.x,10);near(q.z,-13);near(q.y,ship.spec.gearHeight-p.depth)
   advance(f,27)
   assert.equal(f.phase,down?'Vernii':'Touchdown')
   near(p.depth,down?shaftDepth:0)
   near(ship.load,f.d.gravity/G0)
   f.advance(.25)
   near(ship.load,f.d.gravity/G0)
   assert.equal(f.s,ship);assert.equal(f.s.prop,fuel)
   if(down)checkLocks(f)
  }
  assert.equal(p.lift,undefined)
  f.navigate('launch','ix')
  assert.ok(!f.port&&f.guidance)
 }
 const other=new Flight()
 stagePort(other,'arrakis')
 other.port!.landed=true
 assert.equal(other.port!.useLift(),false)
})

test('Checkpoints restore the lower stop, descent and ascent with the same pose and momentum',()=>{
 const f=new Flight()
 f.liners.connect('ix','arrakis')
 assert.ok(stageVernii(f,'lighter',false,'sunset'))
 f.port!.p.z=17;f.port!.p.x=8.5;f.port!.yaw=-1.38
 const check=()=>{
  const save=readFlightFile(writeFlightFile({state:f.snapshot()}))
  assert.ok(save)
  assert.equal(save.phase,f.phase)
  const g=new Flight()
  assert.ok(g.resumeSnapshot(save.state))
  assert.ok(g.paused&&g.port?.landed)
  assert.equal(g.liners.links.ix,'arrakis')
  assert.deepEqual(g.port.lift?.save(),f.port!.lift!.save())
  near(g.port.yaw,f.port!.yaw);near(g.d.height,0)
  near(g.s.p.distanceTo(f.s.p),0);near(g.s.u.distanceTo(f.s.u),0)
  near(g.s.q.angleTo(f.s.q),0)
  g.paused=false;g.advance(.16);f.advance(.16)
  near(g.s.p.distanceTo(f.s.p),0);near(g.s.u.distanceTo(f.s.u),0)
  assert.equal(g.s.prop,f.s.prop)
 }
 advance(f,13);check()
 advance(f,27);check()
 assert.ok(f.port!.useLift())
 advance(f,16);check()
})

test('A malformed lift state is rejected without replacing the active flight',()=>{
 const f=new Flight()
 assert.ok(stageVernii(f,'ixian',true))
 const s=f.snapshot(),active=new Flight('earth','ornithopter'),ship=active.s
 const reject=(state:Snapshot)=>{
  assert.equal(readFlightFile(writeFlightFile({state})),undefined)
  assert.equal(active.resumeSnapshot(state),false)
  assert.equal(active.s,ship)
 }
 for(const at of [-1,NaN,liftDuration+.01]){
  const freight={at,rising:false}
  assert.equal(liftValid(freight),false)
  reject({...s,freight})
 }
 reject({...s,freight:{at:0,rising:true}})
 reject({...s,freight:undefined})
 reject({...s,freight:{at:liftDuration/2,rising:false}})
 reject({...s,body:{...s.body,onGround:false}})
 reject({...s,body:{...s.body,primary:'arrakis'}})
 reject({...s,body:{...s.body,vehicle:'pl01'}})
 // The centre still projects onto the deck. A hull at the edge would
 // intersect the shaft wall once the platform starts to move.
 f.port!.p.x=104
 f.port!.write(f.s,f.e)
 reject(f.snapshot())
})
