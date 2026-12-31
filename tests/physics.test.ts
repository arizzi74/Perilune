import '../scripts/terrain'
import test from 'node:test'
import assert from 'node:assert/strict'
import {B,ids,Ephemeris,circular,radius,grav,limits} from '../src/sim/world'
import {LIGHT,TAU,v,delta,G0} from '../src/sim/math'
import {elements,lambert} from '../src/sim/orbit'
import {Craft,EXHAUST,DRY,THRUST,PROPELLANT} from '../src/sim/ship'
import {Flight} from '../src/sim/flight'
import {instruments} from '../src/sim/telemetry'
import {Jump,slot} from '../src/sim/warp'
import {atmosphere,heatFlux} from '../src/sim/atmosphere'
import profiles from '../src/sim/profiles.json'
const close=(a:number,b:number,err:number)=>assert.ok(Math.abs(a-b)<=err,a+' differs from '+b+' by more than '+err)
test('Reference vectors, inverse-square gravity, spin and J2',()=>{
 const e=new Ephemeris()
 close(e.relative('moon','earth',0).p.length()/1e6,361.5,2)
 close(e.relative('io','jupiter',0).p.length()/1e6,421,5)
 close(radius(B.earth,B.earth.pole),6356752,.1)
 close(radius(B.jupiter,B.jupiter.pole),66854000,.1)
 const b=B.moon
 close(grav(b,v(b.r)).x,-b.mu/b.r**2,1e-10)
 close(grav(b,v(b.r*2)).x,-b.mu/b.r**2/4,1e-10)
 const earth=B.earth
 close(grav(earth,v(earth.r)).length(),circular(earth,earth.r)**2/earth.r,1e-10)
 const old=e.axes('io').x
 e.at(TAU/B.io.spin)
 close(old.distanceTo(e.axes('io').x),0,1e-10)
})
test('Switching frames preserves absolute momentum and position',()=>{
 const s=new Craft(),e=new Ephemeris()
 const p=e.relative('moon','earth',0).p.add(v(2000e3))
 s.place('earth',p,v(1000,2250,170))
 const position=s.absolute(e),speed=e.get('earth').v.clone().add(s.u)
 s.rebase(e);assert.equal(s.primary,'moon')
 close(position.distanceTo(s.absolute(e)),0,.0001)
 close(speed.distanceTo(e.get('moon').v.clone().add(s.u)),0,1e-8)
})
test('Rocket equation, impulse accounting and empty tanks',()=>{
 const s=new Craft()
 const full=s.deltaV
 close(full,7510,1)
 const kick=s.impulseFor(s.available,1)
 close(s.mass,PROPELLANT+DRY-THRUST/EXHAUST,1e-7)
 close(s.deltaV+kick,full,1e-7)
 s.impulseFor(s.available,500)
 close(s.impulse,full,1e-7)
 assert.equal(s.prop,0)
 assert.equal(s.impulseFor(80,.02),0)
 assert.equal(s.available,0)
})
test('Lambert propagation reproduces a circular quarter orbit',()=>{
 const b=B.moon,r=b.r+120000,period=TAU*Math.sqrt(r**3/b.mu)
 const a=v(r),u=v(0,circular(b,r))
 const arc=lambert(a,v(0,r),period/4,b.mu,v(0,0,1))
 assert.ok(arc)
 close(arc.departure.distanceTo(u),0,1e-7)
 close(arc.arrival.distanceTo(v(-u.y)),0,1e-7)
 const orbit=elements(b,a,u)
 close(orbit.e,0,1e-10)
 close(orbit.period,period,1e-7)
 close(orbit.pe,120000,.001)
})
test('US Standard Atmosphere and Galileo ASI profile units and endpoints',()=>{
 assert.equal(profiles.earth.length,201)
 assert.equal(profiles.jupiter.length,693)
 for(const table of [profiles.earth,profiles.jupiter]){
  for(let i=1;i<table.length;i++)assert.ok(table[i][0]>table[i-1][0])
 }
 const sea=atmosphere('earth',0)
 close(sea.pressure,101325,.1)
 close(sea.density,1.225,1e-6)
 close(sea.sound,340.3,.5)
 close(atmosphere('earth',100e3).density,5.6e-7,.1e-7)
 close(atmosphere('jupiter',0).pressure,1e5,350)
 close(atmosphere('jupiter',-130740).pressure,2205000,2)
 close(atmosphere('jupiter',1028600).density,2.582e-11,1e-15)
 assert.equal(atmosphere('io',0).pressure,0)
 assert.equal(atmosphere('moon',2e5).density,0)
 close(heatFlux('earth',.001,8000)/heatFlux('earth',.001,4000),8,1e-10)
})
test('Time controls, manual thrust, inertia and attitude hold',()=>{
 const f=new Flight()
 f.paused=true;f.advance(.1);assert.equal(f.time,0)
 f.setRate(2000);f.advance(.25);close(f.time,500,1e-6)
 f.setThrottle(.5)
 const t=f.time,speed=f.d.speed
 f.advance(.5)
 close(f.time-t,.5,1e-7);assert.ok(f.d.speed>speed+5)
 assert.ok(f.s.prop<PROPELLANT)
 f.setThrottle(0)
 f.setAttitude('free')
 f.axes.y=1
 f.advance(.3)
 const now=f.s.q.clone()
 f.axes.y=0;f.advance(.3)
 assert.ok(f.s.q.angleTo(now)>.09)
 f.setAttitude('hold')
 for(let i=0;i<30;i++)f.advance(.04)
 assert.ok(f.s.omega.length()<.001)
})
test('Passive Earth orbit remains bound over a simulated day',()=>{
 const f=new Flight()
 f.setRate(2000)
 for(let i=0;i<432;i++)f.advance(.1)
 close(f.time,86400,.01)
 assert.equal(f.s.primary,'earth')
 assert.equal(f.s.prop,PROPELLANT)
 close(f.d.alt/1e3,420,18)
 assert.ok(elements(B.earth,f.s.p,f.s.u).e<.01)
})
test('A dimensional jump has no intervening positions, conserves fuel and matches velocity',()=>{
 const s=new Craft(),e=new Ephemeris()
 const injection:Partial<Record<typeof ids[number],number>>={
  phobos:1.096,deimos:1.022,amalthea:1.072,dimorphos:1.09,mimas:1.022,proteus:1.022
 }
 for(const from of ids)for(const to of ids){
  const first=slot(from,B[from].orbit,e,e.time)
  s.place(from,first.p,first.u,first.q)
  const jump=new Jump(s,e,to,B[to].orbit)
  for(let step=0;step<294;step++){
   const done=jump.tick(s,e,.02)
   const d=instruments(s,e)
   assert.equal(s.primary,jump.crossed?to:from)
   assert.ok(d.alt>d.b.atmos,from+' to '+to+' intersected '+d.id)
   if(done)break
  }
  close(e.time-jump.startTime,jump.duration,1e-7)
  assert.equal(s.primary,to)
  const d=instruments(s,e)
  close(d.alt,B[to].orbit,400)
  close(d.speed,d.ve*(injection[to]??1),.04)
  close(s.prop,PROPELLANT,0)
 }
})
