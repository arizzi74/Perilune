import '../scripts/terrain'
import assert from 'node:assert/strict'
import test from 'node:test'
import {Flight} from '../src/sim/flight'
import {B,hasAir,canLand,AU,schwarzschild,destinations,outerIds,systems,regions,outerState,traceSystem,farVector,LIGHT_YEAR,regionOf,Id,circular,Ephemeris,limits} from '../src/sim/world'
import {JUNCTION,JUMP_DURATION,slot} from '../src/sim/warp'
import {instruments} from '../src/sim/telemetry'
import {v,LIGHT,TAU} from '../src/sim/math'
import {elements} from '../src/sim/orbit'
import {forecast} from '../src/sim/forecast'
import {lightPath,criticalImpact} from '../src/view/light-paths'
import {validate,pilotIntent} from '../src/ai/planner.mjs'

function near(a:number,b:number,tolerance:number,label=''){
 assert.ok(Math.abs(a-b)<=tolerance,label+' '+a+' differs from '+b+' by more than '+tolerance)
}
function at(id:Id){
 const f=new Flight()
 const o=slot(id,B[id].orbit,f.e,0)
 f.s.place(id,o.p,o.u,o.q)
 f.d=instruments(f.s,f.e)
 return f
}
test('The atlas partitions every accepted computer destination exactly once',()=>{
 const members=regions.flatMap(code=>systems[code].members)
 assert.deepEqual([...members].sort(),[...destinations].sort())
 for(const id of destinations){
  const cmd=validate({action:'jump',target:id})
  assert.equal(cmd.target,id)
  assert.ok(systems[regionOf(id)].members.includes(id))
  near(farVector(id,'earth').length()/LIGHT_YEAR,systems[regionOf(id)].lightYears,.00001)
  assert.ok(B[id].orbit>=limits(id).min*1000&&B[id].orbit<=limits(id).max*1000)
 }
 assert.equal(validate({action:'camera',mode:'weather',target:'jupiter'}).mode,'weather')
 assert.throws(()=>validate({action:'jump',target:'outside'}))
})
test('Binary motion preserves the mass center and the measured periods',()=>{
 for(const [a,b,days] of [['cygnus','hde',5.599829],['k16a','k16dwarf',41.07922]] as const){
  for(const t of [0,15512,1.3e7]){
   const A=outerState(a,t),C=outerState(b,t)
   near(A.p.clone().addScaledVector(C.p,B[b].mu/B[a].mu).length(),0,.0001)
   near(A.v.clone().addScaledVector(C.v,B[b].mu/B[a].mu).length(),0,1e-8)
   near(A.p.distanceTo(outerState(a,t+days*86400).p),0,.005)
   assert.ok(A.p.distanceTo(C.p)>B[a].r+B[b].r)
  }
 }
 near(outerState('kepler16b',0).p.length()/AU,.7048,.005)
})
test('Circumbinary and pulsar planet orbits close and have consistent tangents',()=>{
 for(const [id,days] of [['kepler16b',228.776],['draugr',25.262],['poltergeist',66.5419],['phobetor',98.2114]] as const){
  const start=outerState(id,0),path=traceSystem(id,0)
  near(start.p.distanceTo(outerState(id,days*86400).p),0,.001)
  near(path[0].distanceTo(path.at(-1)!),0,.001)
  const numerical=outerState(id,1).p.sub(outerState(id,-1).p).multiplyScalar(.5)
  near(start.v.distanceTo(numerical),0,.0001)
 }
})
// Check the coast-tested retrograde ratios independently of slot().
const defaultSpeed:Partial<Record<Id,number>>={
 wasp12b:1.094,hde:.996,amalthea:1.072,phobos:1.096,dimorphos:1.09,
 mimas:1.022,proteus:1.022,deimos:1.022
}
test('All outer presets have finite states and a safe initial orbit',()=>{
 for(const id of outerIds){
  const f=new Flight(id)
  near(f.d.alt,B[id].orbit,.1,id)
  near(f.d.speed,circular(B[id],f.d.r)*(defaultSpeed[id]??1),.0001,id)
  for(let i=0;i<60;i++)f.advance(.075)
  assert.equal(f.s.primary,id)
  assert.equal(f.s.destroyed,'')
  assert.ok(Number.isFinite(f.d.r+f.d.speed+f.d.vr+f.s.prop))
  near(f.d.alt,B[id].orbit,Math.max(3,1e-5*B[id].orbit),id)
 }
 const f=new Flight('kepler16b')
 const angle=f.s.relative(f.e,'k16a').angleTo(f.s.relative(f.e,'k16dwarf'))
 assert.ok(angle>.12&&angle<.5)
})
test('Schwarzschild null rays are captured, strongly bent or weakly deflected at the expected impact parameters',()=>{
 assert.equal(lightPath(0,criticalImpact-.001).escape,-1)
 const grazing=lightPath(0,2.6)
 assert.ok(grazing.escape>TAU&&grazing.maximum<2/3)
 const impact=500
 near(lightPath(0,impact).escape-Math.PI,2/impact+15*Math.PI/(16*impact**2),5e-7)
})
test('Circular coordinate motion and proper time at the quasar',()=>{
 const e=new Ephemeris(),b=B.quasar,rs=schwarzschild(b.mu)
 near(rs,b.r,.01)
 const r=38*rs,u=circular(b,r),g=e.gravity('quasar',v(r),v(0,0,u))
 near(g.x,-b.mu/r**2,1e-11)
 near(Math.sqrt(1-rs/r-(u/LIGHT)**2),Math.sqrt(1-1.5*rs/r),1e-12)
})
test('The compact-body integrator resolves repeated short orbital periods',()=>{
 for(const id of ['cygnus','lich'] as const){
  const f=new Flight(id),r=f.d.r,period=TAU*r/f.d.speed
  f.setRate(20)
  for(let i=0;i<1600&&f.time<3*period;i++)f.advance(.1)
  assert.ok(f.time>=3*period)
  near(f.d.r/r,1,.0001,id)
  assert.equal(f.s.destroyed,'')
 }
})
test('All ordered jump pairs switch frames exactly once and keep onboard resources',()=>{
 for(const from of destinations)for(const to of destinations){
  const f=at(from)
  f.s.prop=23555;f.s.ablation=.031;f.s.skin=372
  const ack=f.navigate('warp',to)
  assert.ok(f.jump,from+' to '+to+' '+ack)
  let prev=0
  for(let i=0;i<40&&f.jump;i++){
   f.advance(.113)
   const crossed=f.time>=JUNCTION
   assert.equal(f.s.primary,crossed?to:from)
   assert.ok(f.time>prev)
   assert.ok(f.d.r<1.005*(B[f.s.primary].r+B[f.s.primary].orbit))
   assert.equal(f.s.prop,23555);assert.equal(f.s.ablation,.031);assert.equal(f.s.skin,372)
   prev=f.time
  }
  assert.equal(f.jump,undefined)
  assert.equal(f.ap,false)
  near(f.time,JUMP_DURATION,1e-8)
  near(f.d.alt,B[to].orbit,Math.max(30,B[to].orbit*.00001),to)
  near(f.d.speed/circular(B[to],f.d.r),defaultSpeed[to]??1,.0001,to)
 }
})
test('Jump cancellation is local to the occupied side, with a pause-safe clock',()=>{
 for(const frames of [7,11]){
  const f=new Flight('io')
  f.navigate('warp','quasar')
  for(let i=0;i<frames;i++)f.advance(.2)
  f.paused=true
  f.advance(.5)
  near(f.time,frames*.2,1e-8)
  f.cancel();f.paused=false;f.advance(.05)
  assert.equal(f.s.primary,frames===7?'io':'quasar')
  assert.equal(f.s.destroyed,'')
 }
})
test('A cross-system forecast contains no invented connecting trajectory',()=>{
 const f=new Flight()
 const course={mode:'orbit' as const,target:'k16a' as const,km:700000,inc:90}
 const preview=forecast({seed:f.snapshot(),course,trajectory:true})
 assert.deepEqual(preview.path,[]);assert.equal(preview.error,'')
 near(preview.end-preview.start,JUMP_DURATION,1e-8)
 near(preview.fuel,0,.001)
 f.navigate(course.mode,course.target,course.km,course.inc)
 while(f.jump)f.advance(.18)
 near(elements(f.d.b,f.s.p,f.s.u).inc,Math.PI/2,.00001)
 near(f.d.alt,700000000,.5)
})
test('Draugr supports powered landing and a later departure to another system',()=>{
 const f=new Flight('earth')
 f.navigate('land','draugr')
 for(let i=0;i<5200&&f.ap;i++)f.advance(.12)
 assert.equal(f.s.primary,'draugr');assert.ok(f.s.onGround);assert.equal(f.s.destroyed,'')
 assert.ok(f.lastContact<3)
 const left=f.s.prop
 f.navigate('orbit','kepler16b')
 for(let i=0;i<5200&&f.ap;i++)f.advance(.12)
 assert.equal(f.s.primary,'kepler16b');assert.equal(f.s.destroyed,'')
 assert.ok(f.s.prop<left&&f.s.prop>0)
})
test('Guidance rejects unsupported atmospheric and surface plans before ignition',()=>{
 const f=new Flight()
 for(const id of outerIds){
  if(!hasAir(id)){
   f.navigate('entry',id)
   assert.equal(f.ap,false)
  }
  if(!canLand(id)){f.navigate('land',id);assert.equal(f.ap,false)}
 }
 assert.equal(f.time,0)
 assert.equal(f.s.primary,'earth')
})

test('Named destinations do not become altitudes and selecting is separate from flying',()=>{
 const response={action:'select',target:'phobetor',amount:3}
 for(const [command,target,action] of [
  ['Set course for Phobetor','phobetor','orbit'],
  ['Set a course for the planet orbiting the two suns','kepler16b','orbit'],
  ['Select the pulsar','lich','select'],
  ['Jump to Cygnus X-1','cygnus','jump'],
  ['Land on Draugr','draugr','land'],
  ['Computer, jump to 3C 273.','quasar','jump']
 ]){
  const r=pilotIntent(response,command)
  assert.equal(r.target,target);assert.equal(r.action,action);assert.equal(r.amount,null)
 }
 for(const input of ['Do not jump to the black hole','Land on Draugr?','Can we fly to Lich?','If I land on Draugr, can I launch?']){
  assert.equal(pilotIntent({action:'answer'},input).action,'answer')
 }
})
test('Units for a compact-object orbit can use a numeric or spoken Schwarzschild radius',()=>{
 for(const id of ['cygnus','quasar']){
  for(const [input,n] of [['Set orbit at 30 Schwarzschild radii',30],['Orbit at thirty-five Schwarzschild radii',35],['Jump to 1200 Rₛ',1200]] as const){
   const cmd=pilotIntent({action:'orbit',target:id,radiusRs:n},input)
   const km=(n-1)*schwarzschild(B[id as 'cygnus'|'quasar'].mu)/1000
   assert.ok(cmd.amount!=null)
   near(cmd.amount,Math.min(id==='quasar'?1.5e12:1e7,km),.002)
  }
 }
})
