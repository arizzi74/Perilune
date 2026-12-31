import '../scripts/terrain'
import test from 'node:test'
import assert from 'node:assert/strict'
import {Flight} from '../src/sim/flight'
import {forecast} from '../src/sim/forecast'
import {earthEntryReserve,tileExposure} from '../src/sim/starship'
import {B} from '../src/sim/world'
import {inclination} from '../src/sim/incline'
import {RAD} from '../src/sim/math'

function complete(f:Flight,check?:()=>void){
 assert.ok(f.ap,f.events[0]?.text)
 for(let i=0;i<5100&&f.ap;i++){
  f.advance(.143)
  check?.()
 }
 assert.ok(!f.ap&&!f.s.destroyed&&f.events[0]?.kind!=='warn',f.s.destroyed||f.guidance?.label||f.events[0]?.text)
}

test('Starship enters belly first, flips and lands propulsively on a finite reserve',()=>{
 const f=new Flight('earth-entry','starship')
 assert.equal(f.s.prop,earthEntryReserve)
 let belly=false,turn=false,braking=false
 complete(f,()=>{
  const {s,d}=f
  assert.ok(!s.chuteStage&&!s.chute&&!s.chutesSpent&&!s.shield)
  if(d.heat>1e5)assert.ok(tileExposure(s,d)>.75)
  if(d.height<5000&&d.airspeed>50&&Math.abs(s.forward.dot(d.n))<.2)belly=true
  if(belly&&f.guidance?.label==='Landing flip'&&s.forward.dot(d.n)>.6)turn=true
  if(turn&&s.burn>0&&s.forward.dot(d.n)>.9)braking=true
 })
 assert.ok(belly&&turn&&braking)
 assert.ok(f.s.onGround&&f.lastContact<1)
 assert.ok(f.s.prop>0&&f.s.prop<earthEntryReserve)
 assert.ok(f.s.forward.dot(f.d.n)>.99)
})

test('Starship entry forecasts count only burns and do not silently refill an empty tank',()=>{
 const f=new Flight('earth','starship')
 const seed=f.snapshot()
 const plan=forecast({seed,course:{mode:'entry',target:'earth',km:420},trajectory:false})
 assert.equal(plan.error,'')
 assert.match(plan.advisory,/offload/)
 assert.deepEqual(f.snapshot(),seed)
 f.navigate('entry','earth')
 complete(f)
 assert.ok(f.s.offloaded>1e6&&f.s.prop<earthEntryReserve)
 assert.ok(Math.abs(f.s.impulse-plan.fuel)<.1)
 assert.ok(Math.abs(f.s.deltaV-plan.remaining)<.1)
 f.reset('earth')
 f.s.prop=500
 const dry=f.snapshot()
 assert.match(f.navigate('entry','earth'),/propellant/i)
 assert.deepEqual(f.snapshot(),dry)
 assert.ok(!f.ap)
})

test('A Starship completes lunar injection, capture, landing and launch without refueling',()=>{
 const f=new Flight('earth','starship')
 f.navigate('transfer','moon')
 complete(f)
 assert.equal(f.s.primary,'moon')
 assert.ok(Math.abs(f.d.alt-B.moon.orbit)<800)
 f.navigate('land','moon')
 complete(f)
 assert.ok(f.s.onGround&&f.lastContact<1)
 assert.equal(f.d.contact,29)
 f.navigate('launch','moon')
 complete(f)
 assert.ok(!f.s.onGround&&Math.abs(f.d.alt-B.moon.orbit)<200)
 assert.ok(f.s.deltaV>300)
 assert.equal(f.s.offloaded,0)
})

test('Mars supports a powered Starship landing and relaunch with no parachute or offload',()=>{
 const f=new Flight('mars','starship')
 f.navigate('land','mars')
 complete(f)
 assert.ok(f.s.onGround&&f.lastContact<1&&!f.s.chutesSpent)
 f.navigate('launch','mars')
 complete(f)
 assert.ok(!f.s.onGround&&Math.abs(f.d.alt-B.mars.orbit)<200)
 assert.ok(f.s.deltaV>500&&!f.s.offloaded)
})

test('Starship adjusts its entry load to gravity and maintains thrust during lateral corrections',()=>{
 const f=new Flight('trappiste','starship')
 f.navigate('land','trappiste')
 complete(f)
 assert.ok(f.s.offloaded>0&&f.s.prop>0)
 assert.ok(f.s.onGround&&f.lastContact<1)
})

test('Galactica holds the requested plane after slow slews, and captures into lunar orbit',()=>{
 const f=new Flight('earth','galactica')
 f.navigate('orbit','earth',600,32)
 complete(f)
 assert.ok(Math.abs(inclination(f.d)/RAD-32)<.1)
 assert.ok(f.s.deltaV>10000)
 f.reset('earth')
 f.navigate('transfer','moon')
 complete(f)
 assert.equal(f.s.primary,'moon')
 assert.ok(Math.abs(f.d.alt-B.moon.orbit)<800)
 assert.ok(f.canDeployLander,f.landerUnavailable)
})
