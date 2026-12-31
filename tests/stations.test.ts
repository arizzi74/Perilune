import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Flight} from '../src/sim/flight'
import {v} from '../src/sim/math'
import {B} from '../src/sim/world'
import {vehicleIds} from '../src/sim/vehicles'
import {configure,emergency,damage} from '../src/expedition/survival'
import {stationIds,stations,startStation,relativePort,setAssist,stationJob} from '../src/expedition/fleet/orbit'

test('all docking craft approach at each station using finite RCS propellant',()=>{
 const f=new Flight()
 for(const id of stationIds)for(const craft of vehicleIds){
  startStation(f,id,craft)
  const {s}=f,t=s.station!,initial=s.prop
  assert.equal(s.vehicle,craft==='galactica'?'pl01':craft)
  assert.equal(s.primary,stations[id].world)
  if(id==='iss'){
   const normal=v().fromArray(t.p).cross(v().fromArray(t.u)).normalize()
   assert.ok(Math.abs(normal.angleTo(B.earth.pole)*180/Math.PI-51.6)<1e-8)
  }
  setAssist(f,true);f.setRate(5)
  for(let i=0;i<380&&!t.docked&&t.assist;i++)f.advance(.24)
  const rel=relativePort(s,t)
  assert.ok(t.docked,id+'/'+craft+' at '+f.time+'s · gap '+rel.gap+' m, speed '+rel.speed+' m/s, '+f.events[0]?.text)
  assert.ok(s.prop>0&&s.prop<initial&&s.prop>initial*.85)
  assert.ok(rel.range<1e-6&&rel.speed<1e-6&&rel.angle<1e-6)
  f.setThrottle(1);f.translation.x=1;f.advance(.25)
  assert.equal(s.throttle,0)
  assert.ok(relativePort(s,t).range<1e-6)
  assert.match(f.navigate('warp','mars'),/Undock/)
  const {mass}=s,load=t.cargo
  stationJob(f,'deliver');stationJob(f,'deliver')
  assert.equal(s.mass,mass-load)
  stationJob(f,'repair');stationJob(f,'assemble')
  assert.ok(t.assembled&&t.repaired&&!t.cargo)
  const before=s.prop+t.supply
  stationJob(f,'fuel')
  assert.ok(s.prop<=s.spec.propellant&&t.supply>=0&&Math.abs(before-(s.prop+t.supply))<1e-6)
  stationJob(f,'undock')
  assert.ok(!t.docked&&Math.abs(relativePort(s,t).closing+.42)<1e-6)
  f.advance(.35)
  assert.ok(relativePort(s,t).gap>.12)
 }
})

test('station saves survive JSON round trips and branches never move the original',()=>{
 const f=new Flight()
 startStation(f,'gateway')
 const save=JSON.parse(JSON.stringify(f.snapshot()))
 const t=f.s.station!,p=t.p.slice()
 const other=Flight.branch(save)
 other.advance(.2)
 assert.notDeepEqual(other.s.station!.p,p)
 assert.deepEqual(t.p,p)
 assert.deepEqual(save.body.station.p,p)
 assert.equal(other.resumeSnapshot(save),true)
 assert.ok(other.paused)
 other.s.station!.q[1]=0
 assert.deepEqual(save.body.station.q,t.q)
 save.body.station.u[0]=null
 other.resumeSnapshot(save)
 assert.equal(other.s.station,undefined)
})

test('approach interlock rejects excessive speed and off-axis capture',()=>{
 const f=new Flight()
 for(const x of [0,1.1]){
  startStation(f,'iss')
  const s=f.s,t=s.station!,{q,centre}=relativePort(s,t)
  s.p.copy(centre).add(v(x,0,.032).applyQuaternion(q))
  s.u.add(v(0,0,x?-.15:-2).applyQuaternion(q))
  f.advance(.08)
  assert.ok(!t.docked&&relativePort(s,t).closing<0)
  assert.match(f.events[0].text,/rejected/)
 }
})

test('manual RCS takes control and service deck restores a damaged vessel',()=>{
 const f=new Flight()
 configure(f.s,true);startStation(f,'iss')
 const s=f.s,t=s.station!
 setAssist(f,true)
 f.translation.x=.4;f.advance(.1)
 assert.equal(t.assist,false)
 f.translation.setScalar(0)
 const r=relativePort(s,t)
 s.p.copy(r.centre).add(v(0,0,.1).applyQuaternion(r.q))
 s.u.fromArray(t.u).add(v(0,0,-.12).applyQuaternion(r.q))
 f.advance(.1)
 assert.ok(t.docked)
 emergency(f,'hull');assert.equal(damage(f).length,1)
 stationJob(f,'service');assert.equal(damage(f).length,0)
})
