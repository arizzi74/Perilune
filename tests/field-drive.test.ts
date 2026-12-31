import '../scripts/terrain'
import test from 'node:test'
import assert from 'node:assert/strict'
import {Flight} from '../src/sim/flight'
import {v,orient,LIGHT} from '../src/sim/math'
import {driveLimits,fieldLimit,validDrive,fieldSurge} from '../src/sim/drive'
import {hasDedicatedDrive,vehicleIds} from '../src/sim/vehicles'
import {B,systems,regionOf} from '../src/sim/world'
import {instruments} from '../src/sim/telemetry'
import {terrainHeightAllowance} from '../src/sim/terrain'
import {lightYear} from '../src/expedition/galaxy/spatial'
import {deepPreset,foldDuration,validDeep} from '../src/expedition/deep/model'
import {flyDeep,startDeep} from '../src/expedition/deep/flight'
import {Tape} from '../src/expedition/director/tape'
import {readFlightFile,writeFlightFile} from '../src/expedition/flight-file'

const both=['asterion','enterprise'] as const
const levels=[1,2,3,4,5,6,7,8]
const near=(x:number,y:number,tolerance=1e-6)=>assert.ok(Math.abs(x-y)<tolerance,`${x} differs from ${y}`)
const tick=(f:Flight,seconds:number)=>{for(let t=seconds;t>1e-7;t-=.25)f.advance(Math.min(.25,t))}
function empty(id:typeof both[number]){
 const f=new Flight('earth',id)
 assert.ok(startDeep(f,deepPreset('andromeda')!))
 return f
}
test('Only dedicated ships can select field ranges. They always change at zero throttle',()=>{
 for(const id of vehicleIds){
  const f=new Flight('earth',id)
  assert.equal(f.s.fieldLevel,id==='asterion'?1:0)
  for(const n of levels){
   f.setDrive(n)
   assert.equal(f.s.fieldLevel,hasDedicatedDrive(id)?n:0)
   assert.equal(f.s.throttle,0)
  }
  for(const n of [-1,.5,9,NaN,Infinity])assert.equal(validDrive(id,n),false)
 }
})
test('Every range translates the local frame without manufacturing momentum or consuming impulse fuel',()=>{
 assert.deepEqual(driveLimits,[0,25_000,...[.01,1,10,100,1000,10000,1_000_000].map(c=>c*LIGHT)])
 for(const id of both)for(const level of levels){
  const f=empty(id),s=f.s,heading=s.forward
  const p=v(...s.deep!.local),fuel=s.prop,u=v(9,8,7)
  s.u.copy(u)
  f.setDrive(level);f.setThrottle(.5)
  f.setRate(50000)
  tick(f,.5)
  const speed=driveLimits[level]*.5
  near(s.fieldSpeed,speed)
  near(f.fieldDistance,speed*.5,Math.max(1e-6,speed*Number.EPSILON*4))
  near(f.actualRate,1)
  near(s.prop,fuel)
  near(s.u.distanceTo(u),0)
  near(s.impulse,0)
  // At the highest range half a second spans 75 trillion metres.
  const tolerance=Math.max(2e-6,speed*Number.EPSILON*8)
  near(v(...s.deep!.local).distanceTo(p.addScaledVector(heading,speed*.5).addScaledVector(u,.5)),0,tolerance)
  assert.equal(s.load,0)
  f.setThrottle(0)
  assert.equal(s.fieldSpeed,0)
  assert.equal(s.burn,0)
  tick(f,.5)
  assert.equal(f.fieldDistance,0)
  near(v(...s.deep!.local).distanceTo(p.addScaledVector(u,.5)),0,tolerance*2)
  assert.equal(s.destroyed,'')
 }
})
test('Impulse and trim consume propellant while steering redirects a moving field',()=>{
 for(const id of both){
  const f=empty(id),s=f.s,fuel=s.prop
  f.setDrive(0);f.setThrottle(1);tick(f,.5)
  near(s.fieldSpeed,0)
  assert.ok(s.prop<fuel&&s.impulse>0)
  near(s.u.length(),s.exhaust*Math.log((s.dryMass+fuel)/s.mass),1e-7)
  const dv=s.impulse,u=s.u.clone()
  f.setDrive(1)
  assert.equal(s.throttle,0);assert.equal(s.burn,0)
  const dir=s.forward
  f.axes.y=1
  f.setThrottle(.3);tick(f,1)
  near(s.fieldSpeed,7500)
  near(s.u.distanceTo(u),0)
  near(s.impulse,dv)
  assert.ok(dir.distanceTo(s.forward)>.003)
  f.cancel()
  assert.equal(s.fieldSpeed,0)
  assert.equal(s.burn,0)
 }
})
test('Field flight retains celestial gravity and limits travel near the surface and other moving bodies',()=>{
 for(const id of both){
  const f=new Flight('earth',id),s=f.s,dir=f.d.n.clone().negate(),fuel=s.prop
  s.control='hold';s.q.copy(orient(dir,s.u))
  const u=s.u.clone(),start=f.d.alt
  f.setDrive(4);f.setThrottle(1)
  const ceiling=fieldLimit(s,f.e)
  assert.ok(ceiling<1e6&&ceiling>1e5)
  tick(f,.5)
  assert.ok(s.u.distanceTo(u)>3)
  assert.ok(f.d.alt<start-90000)
  tick(f,4)
  assert.ok(f.d.alt>B.earth.atmos+18000)
  assert.equal(s.destroyed,'')
  near(s.prop,fuel);near(s.impulse,0)
  // Place the ship just outside the Moon while the simulation still
  // references Earth. Safety must include bodies other than the primary.
  s.p.copy(f.e.get('moon').p).sub(f.e.get('earth').p).add(v(B.moon.r+35000))
  s.throttle=1
  assert.ok(fieldLimit(s,f.e)>12000&&fieldLimit(s,f.e)<16000)
 }
})
test('Continuous field use sheds speed with heat and cools on release',()=>{
 const f=empty('enterprise'),s=f.s
 f.setDrive(4);f.setThrottle(1)
 tick(f,.1);near(s.fieldSpeed,10*LIGHT)
 tick(f,85)
 assert.ok(s.driveHeat>.72&&s.driveHeat<1)
 assert.ok(s.fieldSpeed>LIGHT&&s.fieldSpeed<9.5*LIGHT)
 const heat=s.driveHeat
 f.setThrottle(0);tick(f,40)
 assert.ok(s.driveHeat<.55*heat)
})
test('Guided jumps cut local drives and preserve the original junction and flight plan',()=>{
 for(const id of both){
  const f=new Flight('earth',id),s=f.s,fuel=s.prop
  f.setDrive(3);f.setThrottle(.6);tick(f,.1)
  flyDeep(f,deepPreset('andromeda')!,9.9)
  const jump=f.jump!
  assert.equal(jump.prism,id==='asterion'?3:4)
  assert.equal(jump.duration,foldDuration(9.9))
  assert.equal(s.fieldSpeed,0);assert.equal(s.burn,0)
  f.setThrottle(1);f.setDrive(4)
  assert.equal(s.throttle,0);assert.equal(s.fieldLevel,3)
  tick(f,jump.junction-.01)
  assert.equal(s.primary,'earth')
  tick(f,.02);assert.equal(s.primary,'sun')
  tick(f,jump.duration)
  assert.equal(f.jump,undefined)
  assert.equal(s.deep?.id,'andromeda')
  near(s.prop,fuel)
  flyDeep(f,deepPreset('choir')!,9.9)
  tick(f,2.7)
  assert.equal(s.fieldLevel,0)
  f.setDrive(4)
  assert.equal(s.fieldLevel,0)
  assert.equal(s.destroyed,'')
 }
})
test('Coasting saves retain the preset, reject invalid fields and preserve legacy vehicle saves',()=>{
 for(const id of both){
  const f=empty(id);f.setDrive(4)
  const save=f.snapshot(),file=readFlightFile(writeFlightFile({state:save}))
  assert.ok(file)
  const g=new Flight()
  assert.ok(g.resumeSnapshot(file.state))
  assert.equal(g.s.fieldLevel,4)
  assert.equal(g.s.fieldSpeed,0);assert.ok(g.paused)
  for(const fieldLevel of [-1,1.5,9]){
   save.body.fieldLevel=fieldLevel
   assert.equal(readFlightFile(writeFlightFile({state:save})),undefined)
  }
  save.body.fieldLevel=3;save.body.fieldSpeed=1000
  assert.equal(readFlightFile(writeFlightFile({state:save})),undefined)
 }
 const state=new Flight().snapshot()
 state.body.fieldLevel=2
 assert.equal(readFlightFile(writeFlightFile({state})),undefined)
 const legacy=JSON.parse(writeFlightFile({state}))
 delete legacy.state.body.fieldLevel;delete legacy.state.body.fieldSpeed
 assert.equal(readFlightFile(JSON.stringify(legacy))?.state.body.fieldLevel,0)
})
test('Field displacement is continuous at in-between replay frames',()=>{
 const f=empty('asterion'),tape=new Tape(),s=f.s
 f.setDrive(4);f.setThrottle(1);tick(f,.1)
 tape.record(f,.1,true)
 const p=v(...s.deep!.local)
 tick(f,.1);tape.record(f,.1,true)
 const g=tape.sample(.05)!
 near(g.s.fieldSpeed,10*LIGHT)
 near(g.fieldDistance,1.5*LIGHT,1e-5)
 near(g.s.u.length(),0)
 near(v(...g.s.deep!.local).distanceTo(p),.5*LIGHT,1e-5)
})

test('High-speed effects follow measured speed and the trip meter resets between bursts',()=>{
 assert.equal(fieldSurge(0),0)
 assert.equal(fieldSurge(10*LIGHT),0)
 for(const [multiple,value] of [[100,.2],[1000,.4],[10000,.6],[1000000,1]])near(fieldSurge(multiple*LIGHT),value)
 const f=empty('enterprise')
 f.setDrive(8);f.setThrottle(1);tick(f,1)
 const distance=f.fieldDistance
 f.axes.y=1
 tick(f,2)
 near(f.fieldDistance,distance*3,2)
 assert.ok(v(...f.s.deep!.local).length()<f.fieldDistance)
 f.setThrottle(0);f.setThrottle(.1);tick(f,.1)
 near(f.fieldDistance,.01*distance,1)
})
test('A long cruise can be saved beyond 100 ly without authorizing a displaced jump arrival',()=>{
 const f=empty('enterprise'),s=f.s
 s.deep!.local=s.forward.multiplyScalar(lightYear*99.999).toArray()
 f.setDrive(8);f.setThrottle(1);tick(f,1);f.setThrottle(0)
 assert.ok(Math.hypot(...s.deep!.local)>lightYear*100)
 assert.equal(validDeep(s.deep!,true),false)
 const file=readFlightFile(writeFlightFile({state:f.snapshot()}))
 assert.ok(file)
 assert.deepEqual(file.state.body.deep?.local,s.deep!.local)
})
test('The governor can examine the catalogued local system at all orbital starting points',()=>{
 for(const id of [...systems.sol.members,'kepler16b','cygnus','lich','quasar','gargantua'] as const){
  const f=new Flight(id,'asterion')
  if(f.s.vehicle!=='asterion')continue
  f.setDrive(4);f.setThrottle(1)
  const speed=fieldLimit(f.s,f.e)
  assert.ok(Number.isFinite(speed)&&speed>=0,`${id} in ${regionOf(id)}`)
  if(['cygnus','lich','quasar','gargantua'].includes(id))assert.equal(f.s.fieldLevel,0)
 }
})

test('Direct jumps use their exact passage time for the map without a trajectory worker',async()=>{
 const {Planning}=await import('../src/ui/planning')
 const original=Object.getOwnPropertyDescriptor(globalThis,'Worker')
 let attempts=0
 Object.defineProperty(globalThis,'Worker',{configurable:true,value:class{
  constructor(){attempts++;throw new Error('No background thread in test')}
 }})
 try{
  for(const id of both)for(const mode of ['warp','orbit'] as const)for(const factor of [1,5,9.9,undefined] as const){
   const f=new Flight('earth',id)
   const planning=new Planning(f)
   f.navigate(mode,'moon',undefined,undefined,undefined,factor)
   assert.ok(f.jump)
   assert.ok(planning.active)
   assert.equal(planning.active.origin,'earth')
   assert.equal(planning.active.path.length,0)
   near(planning.active.end-planning.active.start,foldDuration(factor))
   tick(f,f.jump.duration+.05)
   assert.equal(f.s.primary,'moon')
   assert.equal(planning.active,undefined)
  }
  assert.equal(attempts,0)
  const f=new Flight('earth','pl01')
  new Planning(f)
  f.navigate('entry','jupiter')
  assert.ok(f.jump)
  assert.equal(attempts,1,'Flights with an atmospheric phase still request a forecast')
 }finally{
  if(original)Object.defineProperty(globalThis,'Worker',original)
  else Reflect.deleteProperty(globalThis,'Worker')
 }
})

test('Maximum field leaves Earth on a straight course at phone and desktop frame rates',()=>{
 for(const id of both){
  const distances=[]
  for(const fps of [15,30,60,120]){
   const f=new Flight('earth',id),s=f.s,heading=s.forward,origin=s.absolute(f.e)
   f.setDrive(8);f.setThrottle(1)
   for(let i=1;i<=fps;i++){
    const prev=s.fieldSpeed
    f.advance(1/fps)
    assert.ok(s.fieldSpeed>=prev,'an off-course moon must not cause a speed dip')
    if(i/fps>=.45)assert.ok(s.fieldSpeed>10*LIGHT)
    if(i/fps>=.8)assert.equal(s.fieldSpeed,1_000_000*LIGHT)
   }
   assert.equal(s.primary,'sun')
   assert.equal(s.control,'hold')
   assert.ok(heading.angleTo(s.forward)<.001)
   distances.push(s.absolute(f.e).distanceTo(origin))
   assert.equal(s.destroyed,'')
   assert.ok(s.u.length()<100_000)
   if(fps===60){
    tick(f,31.2)
    assert.ok(s.absolute(f.e).distanceTo(origin)<lightYear)
    tick(f,.2)
    assert.ok(s.absolute(f.e).distanceTo(origin)>lightYear)
    f.setThrottle(0)
    const file=readFlightFile(writeFlightFile({state:f.snapshot()}))
    assert.ok(file)
    assert.equal(file.state.body.fieldLevel,8)
    assert.equal(file.state.body.fieldSpeed,0)
    assert.equal(s.impulse,0)
   }
  }
  assert.ok(Math.max(...distances)/Math.min(...distances)<1.001)
 }
})

test('Saved long-range flights can jump home without residual field power',()=>{
 for(const id of both){
  const f=new Flight('earth',id)
  if(id==='asterion')assert.ok(startDeep(f,deepPreset('void')!))
  f.setDrive(8);f.setThrottle(1)
  tick(f,45)
  assert.ok(f.fieldDistance>lightYear)
  assert.ok(f.s.fieldSpeed>1e5*LIGHT&&f.s.fieldSpeed<1e6*LIGHT)
  const inertial=f.s.u.clone()
  f.setThrottle(0)
  assert.equal(f.s.u.distanceTo(inertial),0)
  const file=readFlightFile(writeFlightFile({state:f.snapshot()}))
  assert.ok(file)
  const g=new Flight('earth',id)
  assert.ok(g.resumeSnapshot(file.state))
  g.paused=false
  g.navigate('warp','earth')
  assert.ok(g.jump)
  for(let i=0;i<100&&g.jump;i++)g.advance(.15)
  assert.equal(g.jump,undefined)
  assert.equal(g.s.primary,'earth')
  assert.equal(g.s.destroyed,'')
  assert.equal(g.s.fieldSpeed,0)
  assert.equal(g.s.throttle,0)
  assert.equal(g.fieldDistance,0)
 }
})

test('A million c cannot skip worlds, a small moon, an asteroid or the Sun in a single frame',()=>{
 const direction=v(.04,.998,.15).normalize()
 for(const target of ['earth','moon','io','jupiter','didymos','sun'] as const){
  const f=new Flight('earth','asterion'),s=f.s,aim=f.e.get(target),sun=f.e.get('sun')
  const radius=Math.max(B[target].r,B[target].b)+B[target].atmos+s.spec.gearHeight
  const p=aim.p.clone().sub(sun.p).addScaledVector(direction,1e11)
  s.place('sun',p,aim.v.clone().sub(sun.v),orient(direction.clone().negate(),v(1)))
  f.d=instruments(s,f.e)
  s.control='hold'
  f.setDrive(8);f.setThrottle(1)
  const margin=target==='sun'?5.1e7:Math.min(25_000,B[target].r*.04)
  for(let i=0;i<32&&s.throttle;i++){
   f.advance(.25)
   const range=s.relative(f.e,target)
   assert.ok(range.dot(direction)<-radius,target+' overshot')
   assert.ok(range.length()>radius+.98*margin,target+' entered the protected volume')
  }
  assert.equal(s.destroyed,'')
  assert.equal(s.primary,target)
  const standOff=Math.max(margin,terrainHeightAllowance(target)-B[target].atmos+Math.min(margin,1000))
  assert.ok(s.relative(f.e,target).length()<radius+standOff+20,target+' did not approach')
 }
})

test('Field sweep distinguishes a distant direct hit from a wide pass, even across a light-year',()=>{
 const f=new Flight('earth','enterprise'),s=f.s
 const dir=v(.137,.981,.65).normalize(),side=dir.clone().cross(v(1)).normalize()
 const sun=f.e.get('sun'),earth=f.e.get('earth'),offset=earth.p.clone().sub(sun.p)
 s.place('sun',offset.clone().addScaledVector(dir,1e11),earth.v.clone().sub(sun.v),orient(dir.clone().negate(),side))
 s.control='hold'
 f.d=instruments(s,f.e)
 f.setDrive(8);f.setThrottle(1)
 assert.ok(fieldLimit(s,f.e)<12*1e11)
 s.p.addScaledVector(side,B.earth.r*1000)
 assert.equal(fieldLimit(s,f.e),1_000_000*LIGHT)
 s.p.copy(offset).addScaledVector(dir,lightYear)
 f.d=instruments(s,f.e)
 assert.equal(fieldLimit(s,f.e),1_000_000*LIGHT)
 tick(f,39.5)
 assert.equal(s.primary,'earth')
 assert.equal(s.destroyed,'')
 assert.ok(f.d.alt>B.earth.atmos+20_000)
 assert.ok(f.d.alt<B.earth.atmos+50_000)
})

test('Field cutoff preserves momentum and detects an unavoidable mid-step impact on a tiny moving body',()=>{
 for(const powered of [false,true]){
  const f=new Flight('earth','asterion'),s=f.s,body=f.e.get('dimorphos'),sun=f.e.get('sun')
  s.place('sun',body.p.clone().sub(sun.p).add(v(-255)),body.v.clone().sub(sun.v).add(v(63000)),orient(v(0,1),v(0,0,1)))
  s.control='hold'
  f.d=instruments(s,f.e)
  if(powered){f.setDrive(8);f.setThrottle(1)}
  f.advance(1/120)
  assert.equal(s.fieldSpeed,0)
  assert.equal(s.primary,'dimorphos')
  assert.ok(s.p.x<0)
  assert.ok(f.time>0&&f.time<1/120)
  assert.ok(Math.abs(f.d.height)<.01)
  assert.match(s.destroyed,/struck the surface/)
 }
})
