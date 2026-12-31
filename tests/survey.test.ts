import test from 'node:test'
import assert from 'node:assert/strict'
import {Flight,soundings,startingScenario,Scenario} from '../src/sim/flight'
import {B,canLand,catalog,destinations,hasAir,ids,isGiant,isAdded,regions,solar,systems} from '../src/sim/world'
import {surveyRegions,surveyState,surveyProfiles,surveyIds,surveyPlanets,surveyPeriod,candidate,candidates} from '../src/sim/survey'
import {localPilot} from '../src/ui/local-pilot'
import {pilotIntent} from '../src/shared/pilot.mjs'
import {flights} from '../src/shared/destinations.mjs'
import {atmosphere} from '../src/sim/atmosphere'
import {HULL_LIMIT,buoyancy,PRESSURE_LOSS} from '../src/sim/columns'
import {greatDistance} from '../src/ui/icons'
import {TAU,LIGHT} from '../src/sim/math'

test('Solar and deep-sky catalogs agree with the backend route allowlist',()=>{
 assert.equal(ids.length,90);assert.equal(regions.length,23)
 assert.equal(destinations.length,163)
 assert.equal(surveyRegions.length,17)
 assert.equal(surveyPlanets.length,40)
 assert.deepEqual(flights.map(a=>a[0]),[...destinations])
 for(const [i,id] of destinations.entries()){
  assert.equal(flights[i][1],B[id].name,id)
  assert.equal(flights[i][2],isGiant(id)?'giant':candidate(id)?'candidate':hasAir(id)?'air':canLand(id)?'solid':flights[i][2],id)
  assert.equal(startingScenario('?start='+id),id)
  assert.ok(Number.isFinite(B[id].mu)&&B[id].r>0)
 }
 assert.equal(ids.filter(id=>id==='earth'||id==='jupiter'||isAdded(id)&&solar[id].kind==='planet').length,8)
 assert.equal(candidates.length,12)
 for(const id of candidates){
  assert.ok(hasAir(id)&&canLand(id)&&!isGiant(id))
  assert.ok(catalog[id].description.includes('illustrative'))
 }
})
test('Survey orbits are finite, differentiable, and bound to their own local frames',()=>{
 for(const id of surveyIds){
  const period=surveyPeriod(id)
  if(period==null)continue
  const p=surveyState(id,0)
  assert.ok(p.p.length()>0&&p.v.length()>0&&Number.isFinite(surveyProfiles[id].radius))
  assert.ok(p.p.distanceTo(surveyState(id,period).p)/p.p.length()<1e-10,id)
  const derivative=surveyState(id,5).p.sub(surveyState(id,-5).p).multiplyScalar(.1)
  assert.ok(derivative.distanceTo(p.v)/p.v.length()<1e-5,id)
 }
 for(const sys of [systems.sirius,systems.centauri]){
  const [a,b]=sys.members.map(id=>new Flight(id))
  const total=a.s.relative(a.e,b.d.id).length()
  assert.ok(total>a.d.b.r+b.d.b.r)
  assert.ok(TAU*Math.sqrt(a.d.r**3/a.d.b.mu)>1)
 }
})
test('Open space readout fits the instrument scale',()=>{
 const ly=LIGHT*31557600
 for(const [n,unit] of [[4.31,'ly'],[2025,'kly'],[173080000,'Mly'],[2.5e9,'Gly']] as const){
  const [value,label]=greatDistance(ly*n)
  assert.equal(label,unit);assert.ok(value.length<=7)
 }
})
test('Commands address new worlds and opening the star map does not initiate a flight',()=>{
 for(const text of ['show the interstellar map','Star map','open the map of the stars']){
  assert.equal(localPilot(text,{primary:'earth'}).action,'interstellar')
  assert.equal(pilotIntent({action:'answer'},text).action,'interstellar')
 }
 for(const id of ['saturn','pluto','trappiste','titan','neptune','venus'] as const){
  const action=localPilot('Enter the atmosphere',{primary:id,target:'earth'})
  assert.equal(action.action,'entry',id);assert.equal(action.target,id)
 }
 for(const id of ['neptune','uranus','saturn','hr8799e'] as const)assert.equal(localPilot('Land on '+B[id].name,{primary:'earth'}).action,'answer')
 assert.match(localPilot('What is the pressure limit?',{primary:'saturn'}).message,/1,000 bar/)
 assert.match(localPilot('Which planets could be habitable?',{primary:'earth'}).message,/speculative/)
 assert.equal(startingScenario('?start=horizon'),'earth')
 assert.equal(startingScenario('?start=earth-entry'),'earth')
})
test('Pressure and density increase smoothly past the last Galileo sample',()=>{
 const at=atmosphere('jupiter',-130740)
 assert.equal(at.pressure,2205000)
 const next=atmosphere('jupiter',-130740.01)
 assert.ok(next.pressure>at.pressure&&next.pressure/at.pressure<1.00001)
 assert.ok(Math.abs(next.density-at.density)<1e-5)
 for(const id of ['jupiter','saturn','uranus','neptune','kepler16b'] as const){
  let old=0
  for(let h=-140000;h>=-1550000;h-=2500){
   const air=atmosphere(id,h)
   assert.ok(air.pressure>old&&air.density>0&&air.sound>0,id)
   old=air.pressure
   if(air.pressure>HULL_LIMIT)break
  }
  assert.ok(old>HULL_LIMIT,id)
 }
 assert.ok(buoyancy(100,66000,10)>0&&buoyancy(1e6,66000,10)<10)
})
test('Every storm start enters on its own wind field with an open canopy',()=>{
 for(const id of soundings){
  const sc:Scenario=`${id}-storm`
  assert.equal(startingScenario('?start='+sc),sc)
  const f=new Flight(sc)
  assert.ok(f.ap&&!f.jump&&f.s.chuteStage===2&&f.d.vr<0,id)
  assert.equal(f.d.id,id)
  assert.ok(Math.abs(f.d.air.pressure/1e5-1)<.04,id)
  assert.ok(Math.abs(f.d.airspeed+f.d.vr)<.01,id)
  f.advance(.033)
  assert.ok(!f.s.destroyed&&f.d.air.pressure>0,id)
 }
})
test('All 19 soundings pass 22 bar and release the canopy before the reinforced hull fails',()=>{
 assert.equal(soundings.length,19)
 for(const id of soundings){
  const f=new Flight(`${id}-storm`)
  let below=false
  for(let step=0;step<4400&&f.ap;step++){
   f.advance(.143)
   if(f.d.air.pressure>2.3e6&&f.d.air.pressure<8e7){
    assert.equal(f.s.destroyed,'')
    assert.equal(f.s.chuteStage,0)
    assert.ok(f.d.alt<0)
    below=true
   }
  }
  assert.equal(f.s.destroyed,PRESSURE_LOSS,id)
  assert.ok(below&&!f.s.onGround&&f.d.air.pressure>=HULL_LIMIT)
  assert.ok(f.record.count&&f.record.series().at(-1)?.pressure===f.d.air.pressure)
 }
})

test('Mars and Titan return safely, a one-way landing stays on the surface until a new flight',()=>{
 for(const id of ['mars','titan','venus','lhs1140b','trappiste'] as const){
  const f=new Flight(id)
  f.navigate('entry',id)
  for(let i=0;i<5000&&f.ap;i++)f.advance(.143)
  assert.ok(f.s.onGround&&f.lastContact<1.2,id)
  const before=f.s.prop
  const a=f.navigate('launch',id)
  if(id==='mars'||id==='titan'){
   assert.ok(f.ap,id)
   for(let i=0;i<5100&&f.ap;i++)f.advance(.143)
   assert.ok(!f.s.onGround&&!f.s.destroyed&&!f.ap&&f.s.deltaV>200,id)
   assert.ok(Math.abs(f.d.alt-B[id].orbit)<300,id)
   assert.ok(Math.abs(f.d.speed-f.d.ve)<1,id)
  }else{
   assert.match(a,/Not enough propellant/,id)
   assert.ok(f.s.onGround&&!f.ap,id)
   assert.equal(f.s.prop,before)
  }
 }
})
