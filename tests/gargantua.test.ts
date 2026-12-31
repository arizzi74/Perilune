import test from 'node:test'
import assert from 'node:assert/strict'
import {Flight,startingScenario} from '../src/sim/flight'
import {B,catalog,compactGM,frontierIds,companionRadii,outerState,traceSystem,systems,limits,canLand,hasAir,parentOf} from '../src/sim/world'
import {distantRate,JULIAN_YEAR,KERR_REFERENCE_RATE,KERR_REFERENCE_RADIUS,kerrRate} from '../src/sim/clocks'
import {LIGHT,seeded,TAU} from '../src/sim/math'
import {randomMapJump,validMapJump} from '../src/sim/map-jump'
import {JUNCTION} from '../src/sim/warp'
import {pilotIntent,context,orbitExplanation,validate} from '../src/ai/planner.mjs'

const hole=B.gargantua
const near=(a:number,b:number,tolerance:number)=>assert.ok(Math.abs(a-b)<tolerance,a+' ≠ '+b)

test('Launch links select only safe parking orbits and cannot execute commands',()=>{
 for(const id of ['gargantua',...frontierIds,'moon','io','quasar','jupiter'] as const){
  const f=new Flight(startingScenario('?start='+id.toUpperCase()+'&action=horizon'))
  assert.equal(f.s.primary,id)
  assert.ok(!f.falling&&!f.jump&&!f.ap&&!f.s.throttle)
 }
 for(const s of ['','?start=','?start=land','?start=horizon','?start=__proto__','?start=earth-entry','?start=unknown','?start=miller%2Fland']){
  assert.equal(startingScenario(s),'earth')
 }
})

test('Gargantua chart is a 100 million solar mass hole with three exterior circular tracks',()=>{
 near(hole.mu/compactGM,1e8,.000001)
 near(hole.r,2*hole.mu/LIGHT**2,.001)
 assert.deepEqual(systems.gargantua.members,['gargantua','miller','mann','edmunds'])
 assert.equal(canLand('gargantua'),false)
 assert.equal(hasAir('gargantua'),false)
 for(const id of frontierIds){
  assert.equal(parentOf(id),'gargantua')
  const r=companionRadii[id]*hole.r
  const p=TAU*Math.sqrt(r**3/hole.mu)
  for(const time of [0,217200,p*.81,876543210]){
   const a=outerState(id,time),b=outerState(id,time+p/2)
   near(a.p.length()/r,1,1e-12)
   near(a.v.length()/Math.sqrt(hole.mu/r),1,1e-12)
   near(a.p.dot(a.v)/(r*a.v.length()),0,1e-12)
   near(a.p.clone().add(b.p).length()/r,0,1e-11)
  }
  const path=traceSystem(id,p/7,64)
  near(path[0].distanceTo(path.at(-1)!)/r,0,1e-12)
  const f=new Flight(id)
  assert.equal(f.target,id)
  assert.ok(hasAir(id)&&canLand(id)&&f.d.height>B[id].atmos)
  near(f.d.alt/1000,catalog[id].alt,.001)
  assert.ok(f.d.n.dot(f.e.sunDir(id))>0)
  assert.ok(f.d.pro.dot(f.e.sunDir(id))>.96)
  near(f.d.vr,0,1e-8)
  near(f.d.speed,f.d.ve,.001)
 }
})

test('Circular clock comparison is independent of flight and resolves the near-extremal limit',()=>{
 for(const id of frontierIds)near(distantRate(id),kerrRate(2*companionRadii[id],1),1e-14)
 near(distantRate('miller')*3600,4156.92194,.00001)
 assert.ok(distantRate('miller')>distantRate('mann')&&distantRate('mann')>distantRate('edmunds'))
 near(KERR_REFERENCE_RATE*3600/JULIAN_YEAR,7,1e-10)
 assert.ok(KERR_REFERENCE_RADIUS>1.00003421&&KERR_REFERENCE_RADIUS<1.00004)
 near(kerrRate(6,1),Math.SQRT2,1e-12)
 assert.throws(()=>kerrRate(1),RangeError)
 assert.throws(()=>kerrRate(3,1),RangeError)
})

test('Watch orbit at Gargantua completes one lap using the actual orbit period',()=>{
 const f=new Flight('gargantua')
 const p=f.s.p.clone(),u=f.s.u.clone()
 near(f.d.r/hole.r,38,1e-10)
 near(f.d.speed/LIGHT,Math.sqrt(1/76),1e-12)
 near(f.orbitPeriod/86400,23.73,.02)
 const period=f.orbitPeriod
 f.watchOrbit()
 assert.ok(f.lap)
 for(let n=0;n<200&&f.lap;n++)f.advance(Math.min(.5,(period-f.time)/f.lapRate))
 assert.ok(!f.lap&&!f.s.destroyed)
 near(f.time,period,1e-5)
 near(f.s.p.distanceTo(p)/f.d.r,0,1e-10)
 near(f.s.u.distanceTo(u)/u.length(),0,1e-10)
})

test('All four map destinations accept arbitrary orientations and reject an atmospheric jump',()=>{
 const f=new Flight('earth'),rng=seeded(61018)
 for(const id of ['gargantua',...frontierIds] as const){
  const point=randomMapJump(id,f.e,f.time+JUNCTION,rng)
  assert.ok(point)
  const prop=f.s.prop
  f.navigate('warp',id,undefined,undefined,point)
  assert.ok(f.jump)
  for(let n=0;n<3;n++)f.advance(.5)
  f.advance(JUNCTION-1.5)
  assert.equal(f.d.id,id)
  near(f.s.p.distanceTo(point.p),0,.01)
  near(f.s.u.distanceTo(point.u),0,.001)
  for(let n=0;f.jump&&n<60;n++)f.advance(.1)
  assert.ok(!f.jump&&!f.ap&&!f.s.destroyed)
  assert.equal(f.s.prop,prop)
  assert.ok(limits(id).min*1e3<=f.d.alt&&limits(id).max*1e3>=f.d.alt)
  const low={...point,p:point.p.clone().setLength(B[id].r+.9*B[id].atmos)}
  assert.ok(!validMapJump(low,f.e,f.time+JUNCTION))
 }
})

test('A confirmed plunge into Gargantua crosses with an intact ship and ends inside',()=>{
 const f=new Flight('edmunds')
 assert.match(f.navigate('land','gargantua'),/no accessible landing site/)
 f.enterHorizon('gargantua')
 for(let n=0;f.jump&&n<50;n++)f.advance(.1)
 const p=f.falling!
 assert.equal(p.id,'gargantua')
 assert.equal(p.radiusRs,12)
 const horizon=2*hole.r/(3*LIGHT)
 near(p.toHorizon,horizon*(12**1.5-1),1e-7)
 for(let i=0;i<64;i++)f.advance(.5)
 assert.ok(p.crossed&&!p.hullLost)
 near(p.remaining,horizon,.0001)
 assert.match(f.navigate('warp','earth'),/one-way/)
 for(let i=0;i<40;i++)f.advance(.5)
 assert.ok(p.done&&p.hullLost&&f.s.destroyed)
 assert.equal(f.d.id,'gargantua')
})

test('The flight computer resolves names, local horizons, camera targets and orbital units',()=>{
 for(const [text,action,target] of [
  ['Jump to the Interstellar system','jump','gargantua'],
  ['Set course for Gargantua','orbit','gargantua'],
  ['Splash down on Miller’s planet','land','miller'],
  ["Land on Mann's planet",'land','mann'],
  ['Orbit Edmunds’ planet','orbit','edmunds'],
  ['Enter the atmosphere of Miller','entry','miller'],
  ['Enter the atmosphere','entry','mann'],
  ['Jump to the black hole','jump','gargantua'],
  ['Look at Gargantua','camera','gargantua'],
  ['Compare clocks on Miller','clocks','miller'],
  ['Enter the event horizon','horizon','gargantua'],
  ['Enter the event horizon of Gargantua','horizon','gargantua'],
  ['Watch one orbit around Gargantua','watchOrbit',null],
  ['Random point around Edmunds','randomPoint','edmunds']
 ] as const){
  const c=pilotIntent({action:'orbit',target:'earth'},text,'mann','moon')
  assert.deepEqual([c.action,c.target],[action,target],text)
 }
 const c=pilotIntent({action:'orbit',target:'gargantua'},'Orbit Gargantua at 31 Schwarzschild radii','earth')
 near(c.amount!,30*hole.r/1e3,.001)
 for(const q of ['Why is Gargantua so dark?','Never cross the horizon of Gargantua','If we land on Miller, what is the weather?']){
  assert.equal(pilotIntent({action:'land',target:'miller'},q,'mann').action,'answer')
 }
 assert.throws(()=>validate({action:'horizon',target:'edmunds'}))
 const f=new Flight('gargantua')
 const s=context({primary:'gargantua',phase:f.phase,orbitPeriodS:f.orbitPeriod,speedKmS:f.d.speed/1000})
 assert.match(orbitExplanation('Why am I barely moving?',s)!.message,/Gargantua takes 23\.7 days/)
})
