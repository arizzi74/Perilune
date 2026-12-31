import test from 'node:test'
import assert from 'node:assert/strict'
import {Flight,startingScenario} from '../src/sim/flight'
import {B,Ephemeris,availableDestination,regionOf,systems} from '../src/sim/world'
import {findGalaxy,galaxies,deepPreset} from '../src/expedition/deep/model'
import {startDeep} from '../src/expedition/deep/flight'
import {Globe} from '../src/expedition/deep/globe'
import {externalSystem} from '../src/expedition/deep/systems'
import {ensureGalaxyBody} from '../src/expedition/galaxy/install'
import {connect,destinationLabel} from '../src/expedition/galaxy/lookup'
import {orbitState,systemAt,validSystemAddress} from '../src/expedition/galaxy/model'
import {lightYear,parseAddress,position,toInertial,validAddress} from '../src/expedition/galaxy/spatial'
import {readFlightFile,writeFlightFile} from '../src/expedition/flight-file'

test('Reserved systems occupy distinct locations in their host galaxies',()=>{
 assert.equal(externalSystem('milkyway'),undefined)
 assert.equal(externalSystem('unknown'),undefined)
 assert.equal(validSystemAddress(900000000009),false)
 assert.throws(()=>systemAt(900000000009),RangeError)
 assert.equal(ensureGalaxyBody('mw900000000009a'),false)
 const names=new Set<string>()
 for(const host of galaxies.filter(g=>g.id!=='milkyway')){
  const system=externalSystem(host.id)!
  assert.ok(system)
  assert.equal(system.hostGalaxy,host.id)
  assert.equal(systemAt(system.address),system)
  assert.equal(names.has(system.name),false)
  names.add(system.name)
  assert.ok(validSystemAddress(system.address))
  assert.equal(validAddress(system.address),false)
  assert.equal(parseAddress(String(system.address)),undefined)
  assert.throws(()=>position(system.address),RangeError)
  const offset=toInertial(system.pos).divideScalar(lightYear)
  assert.ok(offset.distanceTo(host.center)>host.radius*.15)
  assert.ok(offset.distanceTo(host.center)<host.radius*.9)
  assert.ok(findGalaxy(system.hostGalaxy!))
  for(const body of [...system.stars,...system.planets]){
   assert.equal(connect(destinationLabel({system,body}))?.body.id,body.id)
   assert.ok(ensureGalaxyBody(body.id))
   assert.ok(availableDestination(body.id))
   assert.equal(regionOf(body.id),system.region)
   assert.ok(B[body.id].r>0)
  }
  assert.ok(systems[system.region].offset.clone().divideScalar(lightYear).distanceTo(offset)<1e-8)
  assert.equal(ensureGalaxyBody(`${system.region}r8`),false)
  const [a,b]=system.stars
  if(b){
   for(const t of [0,a.orbit!.period*.19,a.orbit!.period*.71]){
    const barycentre=orbitState(a.orbit,t).p.multiplyScalar(a.mass).addScaledVector(orbitState(b.orbit,t).p,b.mass)
    assert.ok(barycentre.length()<1e-5)
   }
  }
  for(let i=1;i<system.planets.length;i++){
   const a=system.planets[i-1],b=system.planets[i],total=system.stars.reduce((sum,s)=>sum+s.mu,0)
   const hill=.5*(a.orbit.size+b.orbit.size)*Math.cbrt((a.mu+b.mu)/(3*total))
   assert.ok(b.orbit.size*(1-b.orbit.e)-a.orbit.size*(1+a.orbit.e)>=9.9999*hill)
  }
 }
})

test('External worlds support local orbits, flight files and intergalactic insertion',()=>{
 for(const host of galaxies.filter(g=>g.id!=='milkyway')){
  const s=externalSystem(host.id)!,id=s.main.id
  assert.equal(startingScenario(`?start=${id}`),id)
  const flight=new Flight(id,'pl01')
  assert.equal(flight.s.primary,id)
  assert.ok(flight.d.alt>B[id].atmos)
  flight.advance(.12)
  assert.equal(flight.s.destroyed,'')
  const checkpoint=readFlightFile(writeFlightFile({state:flight.snapshot()}))
  assert.ok(checkpoint,id)
  assert.equal(checkpoint.state.body.primary,id)
  assert.equal(checkpoint.location,s.main.name)
 }
 const departure=new Flight('earth','aurora')
 const target=externalSystem('andromeda')!.main.id
 const message=departure.navigate('warp',target)
 assert.ok(departure.jump,message)
 assert.ok(departure.jump.distance/lightYear>2e6)
 for(let i=0;i<60&&departure.jump;i++)departure.advance(.21)
 assert.equal(departure.s.primary,target)
 assert.ok(departure.d.alt>B[target].atmos)
})

test('Planet globes use a bounded, independent ephemeris after a long void coast',t=>{
 const live=new Flight('earth','aurora')
 const epoch=2*365*86400+17
 live.e.restore({...live.e.snapshot(),time:epoch})
 assert.ok(startDeep(live,deepPreset('void')!))
 live.s.u.set(200,20,7)
 live.setRate(50000)
 live.advance(.02)
 assert.ok(live.time>epoch&&Math.hypot(...live.s.deep!.local)>0)
 const before=live.snapshot()
 const sample=new Flight('earth','aurora')
 const system=externalSystem('andromeda')!

 // Measure the pending 60-second integrator slices before allocation so a
 // regression fails without simulating two years of Solar System history.
 type Timeline={base(time:number):number;first:number;samples:unknown[]}
 const timeline=Ephemeris.prototype as unknown as Timeline
 const base=timeline.base
 let slices=0
 t.mock.method(timeline,'base',function(this:Timeline,time:number){
  slices+=Math.max(0,Math.floor(time/60)-this.first+2-this.samples.length)
  assert.ok(slices<=4,'Opening two globes should integrate at most four slices')
  return base.call(this,time)
 })

 for(const planet of [system.main,system.planets[0]]){
  const globe=new Globe(planet,sample,live.e.snapshot())
  assert.equal(sample.time,live.time)
  assert.equal(sample.d.id,planet.id)
  assert.deepEqual(sample.e.snapshot(),before.ephemeris)
  assert.notEqual(sample.e.get('earth'),live.e.get('earth'))
  assert.notEqual(sample.e.get('earth').p,live.e.get('earth').p)
  globe.orbit(38,-12)
  assert.ok(Math.abs(sample.s.p.length()-planet.radius*globe.distance)<1e-6)
 }
 assert.deepEqual(live.snapshot(),before)
})
