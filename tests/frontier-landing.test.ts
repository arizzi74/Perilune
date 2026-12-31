import test from 'node:test'
import assert from 'node:assert/strict'
import {Flight} from '../src/sim/flight'
import {frontierIds,B} from '../src/sim/world'
import {forecast} from '../src/sim/forecast'
import {MILLER_WAVE,secondsToCrest,incomingCrestDirection,heightAt,millerSeaNormal,millerSeaRate} from '../src/sim/terrain'
import {DRY,EXHAUST} from '../src/sim/ship'
import {atmosphere} from '../src/sim/atmosphere'
import {instruments} from '../src/sim/telemetry'
import {orient} from '../src/sim/math'

function complete(f:Flight,dt=.143){
 assert.ok(f.ap,f.events[0]?.text)
 for(let i=0;i<20000&&f.ap;i++)f.advance(dt)
 assert.equal(f.ap,false,'guidance failed to terminate')
 assert.equal(f.s.destroyed,'')
 assert.notEqual(f.events[0]?.kind,'warn',f.events[0]?.text)
}
for(const id of frontierIds){
 test(B[id].name+' atmosphere is hydrostatic and thins continuously before the orbital band',()=>{
  const b=B[id],sea=atmosphere(id,0)
  assert.equal(sea.pressure,({miller:112000,mann:84000,edmunds:94000})[id])
  assert.equal(sea.temperature,({miller:295,mann:218,edmunds:284})[id])
  let last=sea
  for(let h=250;h<b.atmos;h+=250){
   const air=atmosphere(id,h)
   assert.ok(air.temperature>0&&air.sound>0&&air.density>0&&air.density<last.density)
   const gradient=(atmosphere(id,h-.5).pressure-atmosphere(id,h+.5).pressure)/air.density
   const r=b.r+h
   assert.ok(Math.abs(gradient-(b.mu/(r*r)-2*b.spin*b.spin*r/3))<1e-4)
   last=air
  }
  assert.ok(atmosphere(id,b.atmos).pressure<.01)
  assert.equal(atmosphere(id,b.atmos+1).pressure,0)
  assert.equal(atmosphere(id,b.orbit).density,0)
 })

 test(B[id].name+' deorbits, stages both parachutes, lands and returns to orbit under power',()=>{
  const f=new Flight(id)
  const plan=forecast({seed:f.snapshot(),course:{mode:'land',target:id,km:B[id].orbit/1000},trajectory:false})
  assert.equal(plan.error,'')
  assert.equal(plan.advisory,'')
  assert.equal(f.time,0)
  f.navigate('land',id)
  complete(f,.087)
  assert.ok(f.s.onGround&&f.lastContact>0&&f.lastContact<1.6)
  assert.equal(f.d.water,id==='miller')
  assert.equal(f.s.gearDown,id!=='miller')
  assert.ok(f.s.chutesSpent)
  const log=f.record,rows=log.series()
  assert.equal(log.world,id)
  assert.equal(log.active,false)
  assert.ok(rows.some(p=>p.chute===1)&&rows.some(p=>p.chute===2))
  assert.ok(rows.some(p=>p.mach>10)&&rows.at(-1)!.air<8)
  assert.ok(log.hottest!.heat>20000&&log.heaviest!.load<9)
  assert.ok(Math.abs(plan.remaining-f.s.deltaV)<20)
  assert.ok(Math.abs(plan.end-f.time)<50)
  const last=log.count
  f.navigate('launch',id)
  complete(f,.087)
  assert.ok(!f.s.onGround&&f.s.prop>0)
  assert.ok(Math.abs(f.d.alt-B[id].orbit)<150)
  assert.ok(Math.abs(f.d.tangential-f.d.ve)<.6&&Math.abs(f.d.vr)<.5)
  assert.equal(f.record.count,last,'preserve descent data during ascent')
 })
}
test('Miller crest bearing points toward earlier arrivals and stays horizontal at the wave poles',()=>{
 const f=new Flight('miller'),w=MILLER_WAVE,r=B.miller.r
 const axes=f.e.axes('miller')
 const pole=axes.x.clone().multiplyScalar(w.x).addScaledVector(axes.y,w.y).addScaledVector(axes.z,w.z)
 for(const n of [axes.x,axes.y,axes.z,f.d.n,pole,pole.clone().negate()]){
  const dir=incomingCrestDirection(n,axes)
  assert.ok(Math.abs(dir.dot(n))<1e-10&&Math.abs(dir.length()-1)<1e-10)
  if(Math.abs(n.dot(pole))>.999)continue
  const eta=(ds:number)=>secondsToCrest(n.clone().addScaledVector(dir,ds/r).normalize(),r,axes,f.time)
  const period=w.spacing/w.speed
  const dt=(eta(-20)-eta(20)+period)%period
  assert.ok(dt>0&&dt<=40/w.speed)
 }
})
test('A floating ship on Miller aligns with the moving water slope, including near wave poles',()=>{
 const f=new Flight('miller'),w=MILLER_WAVE,r=B.miller.r
 const axes=f.e.axes('miller')
 const pole=axes.x.clone().multiplyScalar(w.x).addScaledVector(axes.y,w.y).addScaledVector(axes.z,w.z).normalize()
 const near=pole.clone().addScaledVector(axes.y,.02).normalize()
 for(const n of [axes.x,axes.y,axes.z,f.d.n,pole,near]){
  const crest=secondsToCrest(n,r,axes,0)
  const along=incomingCrestDirection(n,axes),across=n.clone().cross(along)
  for(const time of [crest-45,crest,crest+45]){
   const rate=millerSeaRate(n,r,axes,time)
   const normal=millerSeaNormal(n,axes,rate)
   assert.ok(normal.dot(n)>0&&Math.abs(normal.length()-1)<1e-10)
   for(const dir of [along,across]){
    const h=(dx:number)=>heightAt('miller',n.clone().addScaledVector(dir,dx/r).normalize(),r,axes,time)
    const slope=(h(.1)-h(-.1))/.2
    assert.ok(Math.abs(normal.dot(dir)+slope*normal.dot(n))<1e-7)
   }
  }
 }
})
test('Miller follows the moving waterline and can launch from a passing tidal crest',()=>{
 const f=new Flight('miller')
 f.navigate('entry','miller')
 complete(f,1/30)
 const period=MILLER_WAVE.spacing/MILLER_WAVE.speed
 const next=()=>secondsToCrest(f.d.n,f.d.base,f.e.axes('miller'),f.time)
 const coast=(duration:number)=>{
  f.setRate(500)
  const end=f.time+duration
  for(let i=0;i<100&&end-f.time>1e-6;i++)f.advance(Math.min(.4,(end-f.time)/500))
  assert.ok(Math.abs(f.time-end)<1e-5)
  assert.ok(f.s.onGround&&f.d.water)
  assert.ok(Math.abs(f.d.height)<.001)
  assert.ok(Math.abs(f.d.vr-f.d.surfaceRate)<.001)
  const normal=millerSeaNormal(f.d.n,f.e.axes('miller'),f.d.surfaceRate)
  assert.ok(f.s.forward.dot(normal)>1-1e-8,'floating collar should track the wave slope')
 }
 const eta=next()
 assert.ok(eta>45&&eta<180,'first wave should be approaching on a default descent')
 coast(eta)
 assert.ok(Math.abs(f.d.ground-(MILLER_WAVE.height-MILLER_WAVE.mean))<.001)
 coast(period/2)
 assert.ok(Math.abs(next()-period/2)<.01)
 assert.ok(Math.abs(f.d.ground+MILLER_WAVE.mean)<.001)
 coast(period/2-36)
 assert.ok(f.d.surfaceRate>1)
 const prop=f.s.prop
 assert.match(f.navigate('launch','miller',2500),/Not enough propellant/)
 assert.equal(f.s.prop,prop)
 assert.ok(f.s.onGround&&!f.ap)
 f.navigate('launch','miller')
 complete(f)
 assert.ok(!f.s.onGround&&f.s.prop>0)
})
test('Both entry and landing check the complete fuel budget before the deorbit burn',()=>{
 const f=new Flight('miller')
 const prop=DRY*Math.expm1(210/EXHAUST)
 f.s.prop=prop
 for(const mode of ['entry','land'] as const){
  assert.match(f.navigate(mode,'miller'),/Not enough propellant for a safe landing/)
  assert.equal(f.s.prop,prop)
  assert.equal(f.ap,false)
  assert.equal(f.time,0)
 }
})
test('Mann permits manual canopy deployment and powered recovery after cutaway',()=>{
 const f=new Flight('mann')
 const {s,d}=f
 s.p.setLength(d.b.r+4200)
 s.u.copy(d.spin).multiplyScalar(s.p.length()/d.r).addScaledVector(d.n,-90)
 s.q.copy(orient(d.n,d.east))
 f.d=instruments(s,f.e)
 assert.match(f.setParachutes(true),/Drogue/)
 for(let i=0;i<1500&&s.chuteStage!==2;i++)f.advance(.1)
 assert.equal(s.chuteStage,2)
 assert.match(f.setParachutes(false),/released/)
 assert.ok(s.chutesSpent)
 f.navigate('entry','mann')
 complete(f)
 assert.ok(s.onGround&&s.gearDown)
})
test('A cross-planet landing uses the remaining fuel without resetting the canopy or launch budget',()=>{
 const f=new Flight('miller')
 f.navigate('land','miller')
 complete(f)
 const plan=forecast({seed:f.snapshot(),course:{mode:'land',target:'edmunds',km:B.edmunds.orbit/1000},trajectory:false})
 assert.equal(plan.error,'')
 assert.match(plan.advisory,/little fuel to launch/)
 f.navigate('land','edmunds')
 complete(f,.25)
 assert.ok(f.s.onGround&&f.s.prop>0)
 assert.equal(f.d.id,'edmunds')
 assert.ok(f.record.series().every(sample=>sample.chute===0))
 const remaining=f.s.prop
 assert.match(f.navigate('launch','edmunds'),/Not enough propellant/)
 assert.equal(f.s.prop,remaining)
 assert.ok(f.s.onGround&&!f.ap)
})

