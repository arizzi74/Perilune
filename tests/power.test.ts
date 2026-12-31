import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Flight} from '../src/sim/flight'
import {B} from '../src/sim/world'
import {tangent} from '../src/sim/math'
import {instruments} from '../src/sim/telemetry'
import {configure,alarm,emergency,setService,serviceShip,updateServices} from '../src/expedition/survival'
import {powerBudget,starlight} from '../src/expedition/power'
import {placeSite} from '../src/expedition/sites'

const wrap=(f:Flight)=>{f.d=instruments(f.s,f.e)}
test('arrays enter a finite penumbra, draw on their battery in umbra and recover in sunlight',()=>{
 const f=new Flight(),h=configure(f.s,true)!
 const sun=f.e.sunDir('earth').normalize(),across=tangent(B.earth.pole,sun)
 const radius=7200e3
 function point(theta:number){
  f.s.p.copy(sun).multiplyScalar(-radius*Math.cos(theta)).addScaledVector(across,radius*Math.sin(theta))
  wrap(f)
  return powerBudget(f,h)
 }
 const shade=point(0)
 assert.equal(shade.light.received,0)
 assert.equal(shade.array,0)
 assert.ok(shade.net<0&&Number.isFinite(shade.hours))
 const start=h.battery
 updateServices(f,60)
 assert.ok(Math.abs(start-h.battery+shade.net/60)<1e-10)
 let left=0,right=Math.PI/2
 for(let i=0;i<34;i++){
  const mid=(left+right)/2
  if(point(mid).light.fraction<.5)left=mid
  else right=mid
 }
 const half=point(right)
 assert.ok(Math.abs(half.light.fraction-.5)<1e-6)
 const sunny=point(right+.01)
 assert.ok(sunny.net>0&&sunny.light.fraction===1)
 assert.ok(Math.abs(sunny.array/2-half.array)<.001)
 updateServices(f,60)
 assert.equal(h.battery,h.capacity)
 assert.equal(point(right).hours,0)
})
test('the other sun can keep charging when its companion goes into eclipse',()=>{
 const f=new Flight('kepler16b'),h=configure(f.s,true)!
 const a=f.s.relative(f.e,'k16a').normalize(),b=f.s.relative(f.e,'k16dwarf').normalize()
 // Aim along the apparent line joining the stars until the smaller sun
 // passes behind the giant’s limb. The stronger sun must stay visible.
 const along=tangent(a,b)
 const r=B.kepler16b.r*1.35
 let split=false
 for(let i=0;i<=300;i++){
  const theta=i*.005
  f.s.p.copy(b).multiplyScalar(-r*Math.cos(theta)).addScaledVector(along,r*Math.sin(theta))
  wrap(f)
  const {light,array}=powerBudget(f,h)
  const primary=light.lamps.find(l=>l.id==='k16a')!,secondary=light.lamps.find(l=>l.id==='k16dwarf')!
  if(primary.visible===1&&secondary.visible===0){
   split=true
   assert.equal(light.received,primary.flux)
   assert.ok(light.fraction>0&&light.fraction<1)
   assert.ok(array>0)
   break
  }
 }
 assert.ok(split)
})
test('the two solar collectors combine by flux, with finite current limiting on a close approach',()=>{
 const f=new Flight()
 assert.ok(placeSite(f,'finisio'))
 const h=configure(f.s,true)!
 const {light}=powerBudget(f,h)
 assert.equal(light.lamps.length,2)
 assert.ok(light.lamps.every(l=>l.visible>.9))
 assert.ok(Math.abs(light.lamps.reduce((sum,l)=>sum+l.flux*l.visible,0)-light.received)<1e-12)
 for(const target of ['k16a','hde','cygnus','betelgeuse','siriusb','sun','gargantua','quasar','lich'] as const){
  if(target==='sun'){f.s.primary='sun';f.s.p.set(B.sun.r+4e7,0,0);wrap(f)}
  else f.reset(target)
  const p=powerBudget(f,configure(f.s,true)!)
  assert.ok(Number.isFinite(p.light.received)&&p.light.received>=0,target)
  assert.ok(p.array>=0&&p.array<=h.capacity/16*.61*2.1,target)
  if(['gargantua','quasar','lich'].includes(target))assert.equal(p.array,0,target)
 }
})
test('power modes apply immediately, even before unpausing, and failed buses cut both inputs',()=>{
 const f=new Flight('jupiter-storm'),h=configure(f.s,true)!
 const p=powerBudget(f,h)
 assert.ok(p.stowed)
 assert.equal(p.array,0)
 setService(f,'power')
 const low=powerBudget(f,h)
 assert.ok(low.net>p.net&&low.load<p.load)
 emergency(f,'power')
 const empty=powerBudget(f,h)
 assert.equal(empty.auxiliary+empty.array,0)
 assert.equal(empty.hours,h.battery/empty.load)
 serviceShip(f.s)
 assert.equal(powerBudget(f,h).auxiliary,p.auxiliary)
})
test('accelerated coast interrupts on critical oxygen instead of skipping all response time',()=>{
 const f=new Flight(),h=configure(f.s,true)!
 f.setRate(50000);h.oxygen=.000002
 f.advance(.49)
 assert.equal(f.s.destroyed,'')
 assert.equal(alarm(h),'Oxygen exhausted')
 assert.equal(f.rate,1)
 assert.ok(f.time<40&&h.danger<40)
})
test('a shadow from Jupiter extinguishes the sunlight near a moon, even above its day side',()=>{
 const f=new Flight('io')
 const {s,e}=f
 let seen=false
 for(let minute=0;minute<2600;minute+=3){
  e.at(minute*60)
  s.p.copy(e.sunDir('io')).multiplyScalar(B.io.r+130e3)
  wrap(f)
  if(starlight(f).fraction===0){
   assert.ok(s.relative(e,'sun').normalize().dot(f.d.n)>.99)
   assert.ok(s.relative(e,'jupiter').normalize().dot(f.d.n)>.96)
   seen=true;break
  }
 }
 assert.ok(seen)
})
