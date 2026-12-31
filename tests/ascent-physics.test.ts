import '../scripts/terrain'
import test from 'node:test'
import assert from 'node:assert/strict'
import {flyOrbit} from '../src/expedition/ascent/handoff'
import {LaunchPhysics,superHeavy} from '../src/expedition/ascent/physics'
import {reviewCheckpoint} from '../src/expedition/flight-file'
import {configure} from '../src/expedition/survival'
import {atmosphere} from '../src/sim/atmosphere'
import {Flight} from '../src/sim/flight'
import {cross,forward,RAD} from '../src/sim/math'
import {elements} from '../src/sim/orbit'
import {earthEntryReserve} from '../src/sim/starship'
import {vehicles} from '../src/sim/vehicles'
import {B,circular} from '../src/sim/world'

const ship=vehicles.starship
function close(actual:number,expected:number,delta=1e-6){
 assert.ok(Math.abs(actual-expected)<delta,`${actual} outside ${expected} ± ${delta}`)
}
function nominal(a:LaunchPhysics){
 assert.equal(a.stage,'orbit',a.error)
 const el=elements(B.earth,a.p,a.u)
 close(el.pe,300000,5000)
 close(el.ap,317000,5000)
 close(el.inc/RAD,26,.1)
 close(a.u.dot(el.unit),0,1)
 close(a.u.length(),circular(B.earth,el.r),1)
 close(a.time,594,2)
 close(a.e.time,a.epoch+10+a.time)
 close(a.hotAt,139.4,.1)
 close(a.peakQ,30400,1000)
 close(a.peakLoad,4.35,.05)
 close(a.prop,169000,3000)
 assert.equal(a.booster.alt,0)
 assert.equal(a.throttle,0)
 close(a.dynamicPressure,.5*atmosphere('earth',a.alt).density*a.airspeed**2)
 assert.ok(a.dynamicPressure<.001)
}

test('Launch pad co-rotates with Earth, holds down during ignition and clears the mount vertically',()=>{
 const a=new LaunchPhysics(43200),b=a.booster,pad=a.pad.clone()
 assert.equal(a.time,-10)
 assert.equal(a.e.time,43200)
 assert.equal(b.prop,superHeavy.propellant)
 close(a.mass,superHeavy.dry+b.prop+ship.dry+a.prop)
 a.advance(9)
 close(a.time,-1)
 assert.ok(pad.distanceTo(a.pad)>3500)
 close(cross(a.east,a.up).distanceTo(a.south),0)
 close(forward(a.q).distanceTo(a.up),0)
 close(a.p.distanceTo(a.pad),122)
 close(b.p.distanceTo(a.pad),60.5)
 close(a.u.distanceTo(cross(B.earth.pole,a.p).multiplyScalar(B.earth.spin)),0)
 assert.ok(b.throttle>0&&b.throttle<1&&b.prop<superHeavy.propellant)
 a.advance(1)
 assert.equal(a.stage,'booster')
 assert.equal(b.throttle,1)
 a.auto=false;a.requestedPitch=0
 a.advance(5)
 close(a.alt,181,4)
 close(a.pitch,Math.PI/2)
 assert.ok(a.airspeed>22&&a.airspeed<26)
})

test('Hot staging overlaps thrust, continuously separates both stages and leaves the booster ballistic',()=>{
 const a=new LaunchPhysics(),b=a.booster
 a.advance(149.6)
 assert.equal(a.stage,'hot')
 assert.equal(a.prop,ship.propellant)
 a.advance(1)
 close(b.throttle,3/33)
 assert.ok(a.throttle>0&&a.throttle<1)
 assert.ok(a.prop<ship.propellant)
 a.advance(1.1)
 assert.ok(!a.separated)
 close(a.p.distanceTo(b.p),61.5)
 const p=a.p.clone(),u=a.u.clone(),m=a.mass
 a.advance(.2)
 assert.ok(a.separated)
 close(a.separatedAt-a.hotAt,2.4)
 close(a.p.distanceTo(p.addScaledVector(u,.2)),0,.5)
 assert.ok(m-a.mass>superHeavy.dry+b.prop)
 close(a.mass,ship.dry+a.prop)
 const fuel=b.prop,alt=b.alt
 a.advance(6)
 assert.equal(b.throttle,0)
 assert.equal(b.prop,fuel)
 assert.ok(a.p.distanceTo(b.p)>180&&b.alt>alt)
})

test('A fast-forward frame emits consecutive low-altitude trail samples on the rotating Earth',()=>{
 const a=new LaunchPhysics(14000)
 let time=-.05,count=0,alt=0
 a.onTrail=s=>{
  assert.equal(s,a)
  assert.ok(s.time>=0&&s.time>time&&s.time-time<=.050001)
  close(s.e.time,s.epoch+10+s.time)
  assert.ok(s.alt<40000&&s.alt>=alt&&s.booster.throttle>0)
  time=s.time;alt=s.alt;count++
 }
 a.advance(9.9)
 assert.equal(count,0)
 a.advance(170)
 assert.ok(alt>39800&&count>1000&&a.alt>40000)
 const n=count
 a.advance(30)
 assert.equal(count,n)
})

test('Auto coasts, reignites, then hands off enough real propellant for a guided Starship return',()=>{
 const a=new LaunchPhysics(43200)
 a.advance(480)
 assert.equal(a.stage,'coast')
 const fuel=a.prop
 a.advance(20)
 assert.equal(a.prop,fuel)
 assert.equal(a.throttle,0)
 a.advance(91)
 assert.equal(a.stage as string,'insertion')
 assert.ok(a.throttle>0&&a.prop<fuel)
 a.advance(60)
 nominal(a)
 const f=new Flight('moon','galactica')
 f.deployLander()
 assert.ok(f.carrier)
 f.paused=true;f.axes.set(1,0,0);f.translation.set(1,1,1)
 const old=configure(f.s,true)!
 old.health[0]=0;f.s.shieldOpen=true;f.s.shield=1;f.s.ablation=.5
 assert.ok(flyOrbit(f,a,true).ok)
 assert.equal(f.s.vehicle,'starship')
 assert.equal(f.d.id,'earth')
 assert.equal(f.s.prop,a.prop)
 assert.equal(f.s.skin,a.skin)
 assert.equal(f.s.peakG,a.peakLoad)
 assert.ok(f.s.peakHeat===a.peakHeat&&a.peakHeat>0)
 assert.equal(f.s.ablation,a.ablation)
 assert.equal(f.s.shield,0)
 assert.ok(!f.s.shieldOpen&&!f.s.chuteStage&&!f.s.gearDown)
 assert.ok(f.s.impulse===a.impulse&&a.impulse>8000)
 assert.ok(!f.carrier&&!f.paused&&!f.ap&&!f.jump)
 assert.ok(!f.axes.lengthSq()&&!f.translation.lengthSq())
 assert.ok(f.s.p.equals(a.p)&&f.s.u.equals(a.u)&&f.s.q.equals(a.q))
 assert.ok(f.s.p!==a.p&&f.e!==a.e)
 close(f.elapsed,a.time)
 close(f.time,a.e.time)
 close(f.shipTime+f.clockLag,a.time)
 assert.ok(f.clockLag>0&&f.clockLag<.000001)
 const crew=f.s.services!
 assert.ok(crew.enabled&&crew!==old&&crew.crew===6&&crew.health[0]===1)
 close(crew.age,a.time)
 assert.ok(crew.oxygen<crew.supply)
 assert.ok(reviewCheckpoint({state:f.snapshot()}))
 f.navigate('entry','earth')
 assert.ok(f.ap)
 for(let i=0;i<5100&&f.ap;i++)f.advance(.143)
 assert.equal(f.s.destroyed,'')
 assert.ok(f.s.onGround&&f.lastContact<1)
 assert.ok(f.s.offloaded>0&&f.s.offloaded+earthEntryReserve<a.prop)
 assert.ok(f.s.prop>0&&f.s.prop<earthEntryReserve)
 assert.ok(!f.s.chuteStage&&f.s.ablation<1&&f.s.peakHeat>a.peakHeat)
 assert.ok(crew.age>a.time&&crew.danger===0)
})

test('Nominal staging and orbit agree at real time, high time warp and different launch epochs',()=>{
 for(const [epoch,dt] of [[0,1/60],[43200,.143],[259200,1200]]){
  const a=new LaunchPhysics(epoch)
  for(let i=0;i<40000&&a.stage!=='orbit'&&a.stage!=='failed';i++)a.advance(dt)
  nominal(a)
  const time=a.time
  a.advance(600)
  assert.equal(a.time,time)
 }
})

test('Pilot inputs alter staging and Auto resumes from an unscheduled upper-stage engine cut',()=>{
 const a=new LaunchPhysics()
 a.advance(60)
 const pitch=a.pitch
 a.auto=false;a.requestedPitch=pitch-10*RAD;a.requestedThrottle=.8
 a.advance(12)
 close(a.pitch,pitch-10*RAD)
 close(a.booster.throttle,.8)
 a.auto=true;a.advance(158)
 assert.ok(a.separated&&a.hotAt>140)
 const fuel=a.prop
 a.auto=false;a.requestedThrottle=0;a.advance(5)
 assert.equal(a.stage,'coast')
 assert.equal(a.prop,fuel)
 a.auto=true;a.advance(.5)
 assert.equal(a.stage as string,'upper')
 assert.ok(a.throttle>0)
 a.advance(1500)
 assert.equal(a.stage as string,'orbit',a.error)
 assert.ok(elements(B.earth,a.p,a.u).pe>=180000)
})

test('A hand-flown ellipse survives the orbital handoff without a synthetic circularization',()=>{
 const a=new LaunchPhysics()
 a.advance(510)
 a.auto=false;a.requestedPitch=0;a.requestedThrottle=1
 a.advance(20)
 assert.equal(a.stage,'orbit',a.error)
 const {pe,ap}=elements(B.earth,a.p,a.u)
 assert.ok(pe>=180000&&ap-pe>70000&&a.time<510)
 const f=new Flight('earth-entry')
 let notes=0
 f.event=()=>{notes++}
 assert.ok(f.ap&&flyOrbit(f,a).ok)
 assert.ok(!f.s.services&&!f.ap&&!f.s.shieldOpen&&!f.s.shield)
 assert.equal(f.s.control,'hold')
 close(elements(B.earth,f.s.p,f.s.u).pe,pe)
 f.setAttitude('free')
 assert.ok(notes>0)
 f.setThrottle(.15)
 f.axes.x=.5
 f.advance(.143)
 assert.ok(f.time>a.e.time&&f.s.prop<a.prop&&f.s.omega.length()>0)
 assert.ok(f.s.impulse>a.impulse)
})

test('A fuel-starved ascent cannot replace the held flight with a refused return',()=>{
 const f=new Flight('jupiter'),a=new LaunchPhysics(7.25*3600)
 const original=f.snapshot(),count=f.startCount
 a.advance(205)
 a.auto=false;a.requestedPitch=90*RAD;a.requestedThrottle=1
 a.advance(110);a.auto=true;a.advance(900)
 assert.equal(a.stage,'orbit')
 const trial=flyOrbit(f,a,true)
 assert.ok(!trial.ok)
 assert.match(trial.reason,/propellant/i)
 assert.deepEqual(f.snapshot(),original)
 assert.equal(f.startCount,count)
 assert.ok(flyOrbit(f,a).ok)
 assert.equal(f.s.prop,a.prop)
 assert.equal(f.s.primary,'earth')
})

test('Interrupted, failed or corrupted ascents leave the live flight untouched',()=>{
 const f=new Flight('jupiter'),a=new LaunchPhysics()
 f.paused=true
 const old=f.snapshot(),count=f.startCount
 assert.ok(!flyOrbit(f,a).ok)
 a.auto=false;a.requestedThrottle=0;a.advance(20)
 assert.ok(!flyOrbit(f,a).ok)
 const b=new LaunchPhysics()
 b.advance(1200)
 b.prop=ship.propellant+1
 assert.ok(!flyOrbit(f,b).ok)
 b.prop=150000;b.u.setScalar(0)
 assert.ok(!flyOrbit(f,b).ok)
 assert.deepEqual(f.snapshot(),old)
 assert.ok(f.paused&&f.startCount===count)
})

test('Launch rejects bad inputs, insufficient release thrust and unpowered hot staging',()=>{
 const a=new LaunchPhysics()
 for(const dt of [-1,0,Infinity,NaN])a.advance(dt)
 assert.equal(a.time,-10)
 a.auto=false;a.requestedPitch=NaN;a.advance(1)
 assert.equal(a.stage,'failed')
 const b=new LaunchPhysics()
 b.auto=false;b.requestedThrottle=.4;b.advance(12)
 assert.match(b.error,/lift off/)
 const c=new LaunchPhysics()
 c.advance(150)
 c.auto=false;c.requestedThrottle=0;c.advance(3)
 assert.match(c.error,/separation/)
 assert.equal(c.stage,'failed')
 assert.equal(c.booster.throttle,0)
})
