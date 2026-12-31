import '../scripts/terrain'
import test from 'node:test'
import assert from 'node:assert/strict'
import {v} from '../src/sim/math'
import {B,availableDestination,canLand,catalog,destinations,hasAir,isGiant,limits,regionOf,regions,systems} from '../src/sim/world'
import {atmosphere} from '../src/sim/atmosphere'
import {Flight,sondes,startingScenario} from '../src/sim/flight'
import {vehicleIds} from '../src/sim/vehicles'
import {forecast} from '../src/sim/forecast'
import {ensureGalaxyBody,installGalaxy} from '../src/expedition/galaxy/install'
import {DiscoveryLog} from '../src/expedition/galaxy/log'
import {galaxyFilters,matchWorld,orbitState,systemAt,SOLAR_R} from '../src/expedition/galaxy/model'
import {firstSurvey,survey} from '../src/expedition/galaxy/surveyor'
import {candidates,connect,destinationLabel,locationSyntax,selectionIndex} from '../src/expedition/galaxy/lookup'
import {SUN,SYSTEM_COUNT,addressLabel,coordinates,fromInertial,nearAddress,neighborhood,parseAddress,
 parseCoordinates,position,stream,detailStream,toInertial,validAddress} from '../src/expedition/galaxy/spatial'

test('Galactic addresses, display coordinates and inertial coordinates round-trip across the disk',()=>{
 const rng=stream(73,251)
 const cases=[1,123,2**32-1,2**32,2**32+1,firstSurvey,SYSTEM_COUNT]
 for(let i=0;i<550;i++)cases.push(1+Math.floor(SYSTEM_COUNT*rng()))
 for(const n of cases){
  const pos=position(n)
  assert.equal(nearAddress(pos),n)
  assert.equal(parseCoordinates(coordinates(pos)),n)
  assert.equal(parseAddress(addressLabel(n)),n)
  assert.ok(fromInertial(toInertial(pos)).distanceTo(pos)<1e-8)
 }
 assert.ok(toInertial(SUN).length()===0)
 assert.equal(parseAddress('26500 0 57'),undefined)
 assert.equal(parseCoordinates('26500 0 57'),nearAddress(SUN))
 assert.equal(parseCoordinates('1ly, 2 degrees, 3'),undefined)
 assert.equal(nearAddress(v(0,0,1e9)),undefined)
 for(const n of [0,-1,.1,NaN,Infinity,SYSTEM_COUNT+1]){
  assert.equal(validAddress(n),false)
  assert.throws(()=>systemAt(n),RangeError)
 }
 const local=neighborhood(SUN,100,1500,7)
 assert.ok(local.length>50)
 assert.ok(local.every(n=>position(n).distanceTo(SUN)<=100))
 assert.deepEqual(neighborhood(SUN,100,1500,7),local)
})

test('Printed addresses, destination links and coordinate searches preserve the requested body',()=>{
 for(const address of [1,201,353,2**32,firstSurvey,SYSTEM_COUNT]){
  const system=systemAt(address)
  assert.equal(connect(addressLabel(address))?.body.id,system.main.id)
  assert.equal(connect(coordinates(system.pos)+' ly')?.system.address,address)
  for(const body of [...system.stars,...system.planets]){
   const printed=destinationLabel({system,body})
   assert.equal(connect(printed)?.body.id,body.id,printed)
   assert.equal(connect(body.id.toUpperCase())?.body.id,body.id)
   assert.equal(connect('https://example.test/space/?galaxy='+body.id)?.body.id,body.id)
  }
 }
 assert.equal(connect('MW 100,000,000,000 A')?.body.id,'mw100000000000a')
 assert.equal(connect('MW 1 B')?.body.id,'mw1b')
 assert.equal(connect('MW 1 b')?.body.id,'mw1r1')
 assert.equal(connect('MW 1 b')?.body.id,connect('mw1r1')?.body.id)
 assert.equal(connect('26500 0 57')?.system.address,nearAddress(SUN))
 for(const query of ['0','-1','MW 0','MW 100000000001','MW 1 h','mw1w1','MW 201 B','MW 1 x','MW-abc','?galaxy=bad']){
  assert.ok(locationSyntax(query))
  assert.equal(connect(query),undefined,query)
 }
})

test('Search includes siblings and bookmarked bodies have separate positions in the same system',()=>{
 const first=connect('MW 1 B')!,second=connect('MW 1 b')!,deck=[first,second]
 assert.equal(selectionIndex(deck,first),0)
 assert.equal(selectionIndex(deck,second),1)
 assert.equal(candidates('Lyonta B',[second])[0].body.id,'mw1b')
 assert.equal(candidates('Lyonta b',[first])[0].body.id,'mw1r1')
 assert.equal(candidates('Lyonta A',[first])[0].body.id,'mw1a')
 assert.deepEqual(candidates('',[first,second,first]),deck)
 assert.equal(candidates('Lyonta',deck,12).length,first.system.stars.length+first.system.planets.length)
})

test('Different high address words retain independent physical detail for matching legacy seeds',()=>{
 const a=4294967371,b=2654435826
 const draws=(random:()=>number)=>Array.from({length:8},random)
 assert.deepEqual(draws(stream(a,61)),draws(stream(b,61)))
 assert.notDeepEqual(draws(detailStream(a,173)),draws(detailStream(b,173)))
 assert.deepEqual(draws(detailStream(a,173)),draws(detailStream(a,173)))
 const x=systemAt(a),y=systemAt(b)
 assert.equal(x.name,y.name)
 assert.deepEqual(x.planets.map(p=>p.kind),y.planets.map(p=>p.kind))
 assert.notEqual(x.stars[0].mass,y.stars[0].mass)
 assert.notEqual(x.stars[0].temperature,y.stars[0].temperature)
 assert.notEqual(x.planets[0].orbit.phase,y.planets[0].orbit.phase)
 assert.notEqual(x.planets[0].radius,y.planets[0].radius)
 assert.notEqual(x.planets[0].orbit.period,y.planets[0].orbit.period)
})

test('System generation is repeatable with bounded previews, circumbinary orbits and separated planets',()=>{
 const first=structuredClone(systemAt(firstSurvey))
 const rng=stream(687,920)
 let binaries=0
 for(let i=0;i<800;i++){
  const s=systemAt(1+Math.floor(SYSTEM_COUNT*rng()))
  const mu=s.stars.reduce((sum,a)=>sum+a.mu,0)
  const light=s.stars.reduce((sum,a)=>sum+(a.radius/SOLAR_R)**2*(a.temperature/5772)**4,0)
  assert.ok(s.planets.length>=2&&s.planets.length<=7)
  const [a,b]=s.stars
  if(b){
   binaries++
   const x=orbitState(a.orbit,218123),y=orbitState(b.orbit,218123)
   assert.ok(x.p.multiplyScalar(a.mu/mu).addScaledVector(y.p,b.mu/mu).length()<1e-4)
   assert.ok(x.v.multiplyScalar(a.mu/mu).addScaledVector(y.v,b.mu/mu).length()<1e-8)
   assert.ok(s.planets[0].orbit.size>5*(b.orbit!.size-a.orbit!.size)*(1+a.orbit!.e))
  }
  for(const [j,p] of s.planets.entries()){
   const q=p.orbit,k=s.planets[j-1]
   assert.ok(p.hill>=6.99999*p.radius)
   assert.ok(p.temperature>0&&p.mu>0&&q.period>0)
   assert.ok(Math.abs(light/(p.au*p.au*Math.sqrt(1-q.e*q.e))/p.flux-1)<1e-12)
   assert.ok(Math.abs(q.period**2*(mu+p.mu)/(4*Math.PI*Math.PI*q.size**3)-1)<1e-12)
   assert.ok(!p.habitable||p.air&&!p.giant&&p.flux>=.41&&p.flux<=1.35)
   if(k){
    const mutualRadius=.5*(q.size+k.orbit.size)*Math.cbrt((p.mu+k.mu)/(3*mu))
    assert.ok(q.size*(1-q.e)-k.orbit.size*(1+k.orbit.e)>=9.9999*mutualRadius)
   }
   const x=orbitState(q,0),y=orbitState(q,q.period)
   assert.ok(x.p.distanceTo(y.p)<q.size*1e-12)
  }
 }
 assert.ok(binaries>50)
 assert.deepEqual(structuredClone(systemAt(firstSurvey)),first)
})

test('Named filters return generated systems and preserve the fixed destination list',()=>{
 const count=destinations.length,known=regions.length,log=new DiscoveryLog()
 for(const filter of galaxyFilters){
  if(filter==='visited'||filter==='saved')continue
  const routes=survey(filter,log)
  assert.equal(routes.length,30,filter)
  assert.ok(routes.every(r=>matchWorld(r.system,filter)?.id===r.body.id),filter)
  if(['white-dwarf','red-dwarf','red-giant','solar','blue','binary'].includes(filter)){
   assert.ok(routes.every(r=>r.system.stars[0]===r.body))
  }
 }
 const s=systemAt(firstSurvey)
 assert.equal(s.main.id,'mw51705241857w3')
 assert.ok(!availableDestination(s.main.id))
 assert.ok(!ensureGalaxyBody('mw51705241857g3'))
 assert.ok(!ensureGalaxyBody('mw100000000001a'))
 assert.ok(!ensureGalaxyBody('mw00001w2'))
 assert.ok(ensureGalaxyBody(s.main.id))
 assert.equal(regionOf(s.main.id),s.region)
 assert.equal(systems[s.region].members.length,s.planets.length+s.stars.length)
 assert.equal(destinations.length,count)
 assert.equal(regions.length,known)
 assert.ok(!destinations.includes(s.main.id))
 assert.equal(startingScenario('?start=mw51705241857w3'),'mw51705241857w3')
 assert.equal(startingScenario('?start=mw51705241857r3'),'earth')
})

test('Generated systems get stable parking orbits, pressure profiles and local ephemerides',()=>{
 for(const address of [firstSurvey,1,24,176,186,247,410,87610877562,86056545657,72322559287,SYSTEM_COUNT]){
  const s=systemAt(address)
  installGalaxy(s)
  for(const {id} of [...s.stars,...s.planets]){
   const b=B[id],f=new Flight(id)
   assert.ok(availableDestination(id))
   assert.ok(b.orbit>b.atmos&&b.orbit+b.r<b.soi,id)
   assert.ok(limits(id).min<=catalog[id].alt&&limits(id).max>=catalog[id].alt)
   assert.equal(f.s.primary,id)
   assert.equal(f.e.nearest(f.s.absolute(f.e),id),id)
   assert.ok(f.e.gravity(id,f.s.p).length()>0)
   assert.ok(Math.abs(f.d.alt-b.orbit)<.05,id)
   const p=s.planets.find(a=>a.id===id)
   assert.equal(canLand(id),!!p?.landable)
   assert.equal(hasAir(id),!!(p?.air||p?.giant))
   if(p?.air){
    assert.ok(Math.abs(atmosphere(id,0).pressure-p.pressure)<1)
    assert.ok(atmosphere(id,15000).pressure<p.pressure)
   }
   f.autoTime=false;f.rate=100
   for(let i=0;i<5;i++)f.advance(.143)
   assert.equal(f.s.primary,id)
   assert.ok(!f.s.destroyed&&f.d.alt>b.atmos,id)
  }
 }
})

test('Generated gas giants support one-bar probe starts and reject spurious storm presets',()=>{
 const s=systemAt(firstSurvey),id=s.planets.find(p=>p.giant)!.id
 const start=startingScenario('?start='+id+'-storm')
 assert.equal(start,id+'-storm')
 assert.ok(isGiant(id)&&sondes(id).includes(id))
 const f=new Flight(start,'starship')
 assert.equal(f.s.vehicle,'pl01')
 assert.equal(f.s.primary,id)
 assert.ok(f.s.chuteStage===2&&f.d.air.density>0&&f.d.air.pressure>0)
 assert.equal(startingScenario('?start='+s.main.id+'-storm'),'earth')
})

test('Discovery records persist between visits and ignore invalid bodies',()=>{
 const previous=Object.getOwnPropertyDescriptor(globalThis,'localStorage')
 let value=JSON.stringify([{id:'mw0a',bookmark:true},{id:'mw51705241857r3',bookmark:true},{id:null},7])
 Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{getItem:()=>value,setItem:(_:string,s:string)=>{value=s}}})
 try{
  const log=new DiscoveryLog(),id=systemAt(firstSurvey).main.id
  assert.deepEqual(log.list('saved'),[])
  assert.ok(log.toggle(id))
  assert.ok(log.visit(id,false))
  assert.ok(!log.visit(id,false))
  const later=new DiscoveryLog()
  assert.equal(later.list('saved')[0].body.id,id)
  assert.equal(later.list('visited')[0].body.id,id)
  assert.ok(later.visit(id,true))
  assert.ok(!later.visit(id,false))
  assert.ok(!later.toggle(id))
  const end=new DiscoveryLog()
  assert.equal(end.seen(id)?.landed,true)
  assert.equal(end.visitedCount,1)
  assert.deepEqual(end.list('saved'),[])
 }finally{
  if(previous)Object.defineProperty(globalThis,'localStorage',previous)
  else Reflect.deleteProperty(globalThis,'localStorage')
 }
})

function finish(f:Flight){
 assert.ok(f.ap,f.events[0]?.text)
 for(let i=0;i<5100&&f.ap;i++)f.advance(.143)
 assert.ok(!f.ap&&!f.s.destroyed&&f.events[0]?.kind!=='warn',f.s.destroyed||f.events[0]?.text)
}

test('All vehicles can visit dim stars, companions and the final address and return to the real catalog',()=>{
 const route=['mw201a','mw100000000000a','mw1b','mw18r1','mw4294967371a','mw2654435826a','siriusb','earth'] as const
 for(const target of route)if(target.startsWith('mw'))assert.ok(ensureGalaxyBody(target))
 for(const vehicle of vehicleIds){
  const f=new Flight('earth',vehicle),fuel=f.s.prop
  for(const target of route){
   const time=f.time
   f.navigate('warp',target)
   finish(f)
   assert.equal(f.s.primary,target)
   assert.equal(f.s.vehicle,vehicle)
   assert.equal(f.s.prop,fuel)
   assert.ok(f.d.alt>B[target].atmos&&f.time>time)
  }
 }
})

test('A complete simulated expedition lands, launches and returns home without refilling',()=>{
 const f=new Flight('earth')
 const id=systemAt(firstSurvey).main.id
 const start=f.snapshot()
 const plan=forecast({seed:start,course:{mode:'land',target:id,km:0},trajectory:false})
 assert.equal(plan.error,'')
 assert.equal(plan.advisory,'')
 assert.deepEqual(f.snapshot(),start)
 f.navigate('warp',id)
 finish(f)
 assert.equal(f.s.primary,id)
 assert.equal(f.s.prop,start.body.prop)
 const coast=Flight.branch(structuredClone(f.snapshot()))
 assert.equal(coast.s.primary,id)
 assert.ok(coast.s.p.distanceTo(f.s.p)<1e-4)
 f.navigate('land',id)
 finish(f)
 assert.ok(f.s.onGround&&f.lastContact<1.5)
 assert.ok(Math.abs(f.s.deltaV-plan.remaining)<1)
 const left=f.s.prop
 f.navigate('launch',id)
 finish(f)
 assert.ok(!f.s.onGround&&f.s.prop<left)
 const fuel=f.s.prop
 f.navigate('warp','earth')
 finish(f)
 assert.equal(f.s.primary,'earth')
 assert.equal(f.s.prop,fuel)
 assert.ok(f.time>start.ephemeris.time)
})

test('Forecast warns about a one-way landing and honors current fuel',()=>{
 const f=new Flight('mw1r2')
 const course={mode:'land' as const,target:'mw1r2' as const,km:0}
 const plan=forecast({seed:f.snapshot(),course,trajectory:false})
 assert.equal(plan.error,'')
 assert.match(plan.advisory,/launch/)
 f.s.prop=2
 const before=f.snapshot()
 const invalid=forecast({seed:before,course,trajectory:false})
 assert.match(invalid.error,/propellant/i)
 assert.deepEqual(f.snapshot(),before)
})
