import '../scripts/terrain'
import {strict as assert} from 'node:assert'
import test from 'node:test'
import {Flight} from '../src/sim/flight'
import {practiceAt,practiceStages,practiceStart,rehearse} from '../src/expedition/burn/practice'
import {chapters} from '../src/tour/lesson'

test('Practice starts are an explicit list of flight phases',async()=>{
 for(const bad of ['toString','constructor','prototype','__proto__','',null,'start','enter','Mars'])
  assert.equal(practiceAt(bad),false)
 const available=chapters.slice(3).map(c=>new URL(c.route,'https://imaginary.invalid/').searchParams.get('practice'))
 assert.deepEqual(Object.keys(practiceStages),[...available,'starship-entry','starship-descent'])
 const foreign=new Flight('moon','pl01'),before=foreign.snapshot()
 assert.equal(await rehearse(foreign,'landing'),false)
 assert.deepEqual(foreign.snapshot(),before)
 const other=new Flight('earth','starship')
 assert.equal(await rehearse(other,'entry'),false)
 assert.equal(await rehearse(other,'starship-entry'),false)
 assert.equal(other.time,0)
})
const windows={
 ignition:[54,57,0],entry:[1676,1679,0],plasma:[1958,1961,0],chutes:[2292,2295,1],landing:[2528,2530,0]
}
for(const k of Object.keys(windows) as (keyof typeof windows)[]){
 test('Resume the actual Earth return at '+k,async()=>{
  const {scenario,vehicle}=practiceStart(k)
  assert.equal(scenario,'earth')
  assert.equal(vehicle,'pl01')
  const f=new Flight(scenario,vehicle),initial=f.s.prop
  assert.ok(practiceAt(k))
  assert.equal(await rehearse(f,k),true)
  const [a,b,chute]=windows[k],time=f.elapsed
  assert.ok(time>a&&time<b,'mission time '+time)
  assert.ok(f.paused&&f.ap)
  assert.equal(f.s.chuteStage,chute)
  assert.equal(f.s.shieldOpen,k==='entry'||k==='plasma')
  if(k==='ignition'){
   assert.equal(f.s.prop,initial)
   assert.ok(f.guidance!.burnPlan)
   assert.equal(f.pending?.mode,'entry')
  }else{
   assert.equal(f.guidance!.mode,'entry')
   assert.ok(initial-f.s.prop>1980)
  }
  if(k==='plasma'||k==='chutes'||k==='landing')assert.ok(f.record.count>500)
  if(k==='landing'){
   assert.ok(f.d.water&&f.d.height>=19&&f.d.height<=23)
   assert.ok(f.s.burn>0)
  }
  const fuel=f.s.prop
  f.advance(.5)
  assert.equal(f.elapsed,time)
  assert.equal(f.s.prop,fuel)
  f.paused=false
  for(let i=0;i<6500&&f.ap;i++)f.advance(.14)
  assert.equal(f.result,'Ocean splashdown')
  assert.ok(f.s.onGround&&f.d.water)
  assert.ok(f.lastContact>0&&f.lastContact<1)
  assert.ok(Math.abs(f.elapsed-2539.3)<1)
  assert.ok(f.record.count>1350)
  assert.ok(f.record.hottest!.heat>450000)
  assert.ok(f.record.heaviest!.load>4.25)
 })
}

for(const [stage,target] of [['starship-entry',79000],['starship-descent',12000]] as const){
 test('Resume the Starship flight at '+stage+' and land upright',async()=>{
  const {scenario,vehicle}=practiceStart(stage)
  assert.equal(scenario,'earth-entry')
  assert.equal(vehicle,'starship')
  assert.ok(practiceAt(stage))
  const f=new Flight(scenario,vehicle),reference=new Flight(scenario,vehicle)
  for(let i=0;i<10000&&reference.d.alt>target;i++)reference.advance(1/30)
  assert.ok(reference.d.alt<=target)

  assert.equal(await rehearse(f,stage),true)
  assert.ok(f.paused&&f.ap&&f.d.vr<0&&f.rate===1&&!f.autoTime)
  assert.equal(f.time,reference.time)
  assert.equal(f.d.alt,reference.d.alt)
  assert.equal(f.s.skin,reference.s.skin)
  const before=f.time,fuel=f.s.prop
  f.advance(.5)
  assert.equal(f.time,before)
  assert.equal(f.s.prop,fuel)

  f.paused=false
  let powered=false
  for(let i=0;i<6500&&f.ap;i++){
   f.advance(.143)
   if(f.s.burn>0&&f.s.forward.dot(f.d.n)>.9)powered=true
  }
  assert.ok(powered&&f.s.onGround&&!f.s.destroyed&&!f.ap)
  assert.ok(f.s.forward.dot(f.d.n)>.99&&f.lastContact>0&&f.lastContact<1)
  assert.ok(f.s.prop>0&&f.s.prop<fuel&&!f.s.chuteStage)
 })
}
