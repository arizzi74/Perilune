import {test} from 'node:test'
import assert from 'node:assert/strict'
import {AU,B,Ephemeris,grav,outerState} from '../src/sim/world'
import {v,TAU} from '../src/sim/math'
import data from '../src/sim/survey-data.json'
import {archiveAcceleration} from '../src/sim/survey-paths'
import {planetData,surveyState,surveyPlanets,surveyStarData} from '../src/sim/survey'
import {Flight} from '../src/sim/flight'
import {starlight} from '../src/expedition/power'

const hosts=Object.keys(data.stars) as Array<keyof typeof data.stars>
const family=(host:typeof hosts[number])=>surveyPlanets.filter(id=>data.planets[id].host===host).sort((a,b)=>planetData(a).days-planetData(b).days)
const epochs=[-37103.55,0,9.43e5,8475e3,1.173e8]

test('All 40 planets keep the archived period and a single mass solution for each star',()=>{
 let n=0
 for(const host of hosts){
  let mu=B[host].mu
  for(const id of family(host)){
   const model=planetData(id),state=surveyState(id,0)
   assert.equal(model.days,data.planets[id].days)
   mu+=B[id].mu
   const energy=state.v.lengthSq()/2-mu/state.p.length()
   const a=-mu/(2*energy)
   assert.ok(Math.abs(a/AU/model.au-1)<2e-13,id)
   assert.ok(Math.abs(TAU*Math.sqrt(a**3/mu)/(86400*model.days)-1)<2e-13,id)
   assert.ok(a*(1-model.e)>B[host].r+B[id].r,id)
   assert.ok(B[id].soi>B[id].orbit+B[id].r,id)
   n++
  }
 }
 assert.equal(n,40)
 assert.equal(data.planets.kepler186c.au,.0451)
 assert.ok(Math.abs(planetData('kepler186c').au-.05994)<.00001)
})

test('Each reflex orbit conserves the position, momentum and acceleration of the system barycenter',()=>{
 for(const host of hosts)for(const epoch of epochs){
  const {p,v:u}=outerState(host,epoch),a=archiveAcceleration(host,epoch,v())!
  const pp=p.clone(),uu=u.clone(),aa=a.clone()
  let mu=B[host].mu
  p.multiplyScalar(mu);u.multiplyScalar(mu);a.multiplyScalar(mu)
  let radii=p.length(),speeds=u.length(),forces=a.length()
  for(const id of family(host)){
   const planet=outerState(id,epoch),q=surveyState(id,epoch)
   assert.ok(planet.p.clone().addScaledVector(p,-1/mu).distanceTo(q.p)<q.p.length()*1e-12,id)
   assert.ok(planet.v.clone().addScaledVector(u,-1/mu).distanceTo(q.v)<q.v.length()*1e-12,id)
   const m=B[id].mu,g=archiveAcceleration(id,epoch,v())!
   p.addScaledVector(planet.p,m);u.addScaledVector(planet.v,m);a.addScaledVector(g,m)
   radii+=m*planet.p.length();speeds+=m*planet.v.length();forces+=m*g.length()
   mu+=m
  }
  assert.ok(p.length()/radii<1e-12&&u.length()/speeds<1e-12&&a.length()/forces<1e-12,host)
  // Cached ephemerides must not alias a mutable prediction or another epoch.
  outerState(host,epoch+373)
  assert.ok(pp.equals(outerState(host,epoch).p)&&uu.equals(outerState(host,epoch).v))
  assert.ok(aa.equals(archiveAcceleration(host,epoch,v())!))
 }
})

test('Prescribed frame acceleration agrees with an independent centered derivative of velocity',()=>{
 for(const host of hosts)for(const epoch of epochs){
  const children=family(host)
  const h=planetData(children[0]).days*86400/5000
  for(const id of [host,...children]){
   const sample=(dt:number)=>outerState(id,epoch+dt).v.sub(outerState(id,epoch-dt).v).divideScalar(2*dt)
   const derivative=sample(h).multiplyScalar(4/3).addScaledVector(sample(h*2),-1/3)
   const g=archiveAcceleration(id,epoch,v())!
   assert.ok(derivative.distanceTo(g)/g.length()<2e-8,id+' '+epoch+' '+derivative.distanceTo(g)/g.length())
  }
 }
})

test('Inertial force stays continuous across the planet and star frames, including 55 Cancri d and Kepler-186 c',()=>{
 const ephem=new Ephemeris()
 const dirs=[v(1),v(0,1),v(0,0,-1),v(1,-2,3).normalize()]
 // These ephemerides depend only on the timestamp, independent of Solar
 // System integration. Test fresh and cached positions at two flight times.
 for(const time of [0,12345]){
  ephem.at(time)
  for(const host of hosts){
   const children=family(host)
   for(const id of children)for(const dir of dirs){
    const p=dir.clone().multiplyScalar(B[id].soi),center=ephem.get(id).p
    const inside=ephem.nearest(center.clone().addScaledVector(p,.9999),id)
    const outside=ephem.nearest(center.clone().addScaledVector(p,1.0001),id)
    assert.equal(inside,id)
    assert.equal(outside,host)
    const point=p.clone().add(center)
    const a=ephem.gravity(id,p).add(archiveAcceleration(id,time,v())!)
    const b=ephem.gravity(host,point.clone().sub(ephem.get(host).p)).add(archiveAcceleration(host,time,v())!)
    const expected=v()
    for(const k of [host,...children])expected.add(grav(B[k],point.clone().sub(ephem.get(k).p)))
    const scale=B[id].mu/B[id].soi**2
    assert.ok(a.distanceTo(b)<scale*2e-10,id+' '+time+' '+a.distanceTo(b)/scale)
    assert.ok(expected.distanceTo(b)<scale*2e-10,id)
   }
  }
 }
})

test('Survey Atlas mean starlight integrates the same unobscured emission used by the crew panel',()=>{
 for(const host of hosts)for(const id of family(host)){
  const planet=planetData(id),f=new Flight(id)
  const source=surveyStarData(host),luminosity=source.radius**2*(source.temperature/5772)**4
  const n=192
  let mean=0
  for(let i=0;i<n;i++){
   const q=surveyState(id,planet.days*86400*i/n).p
   mean+=luminosity*(AU/q.length())**2/n
  }
  assert.ok(Math.abs(planet.flux/mean-1)<2e-12,id)
  const r=f.s.absolute(f.e).distanceTo(f.e.get(host).p)
  const actual=starlight(f)
  assert.ok(Math.abs(actual.open/(luminosity*(AU/r)**2)-1)<1e-12,id)
  assert.ok(actual.received>=0&&actual.received<=actual.open,id)
 }
})
