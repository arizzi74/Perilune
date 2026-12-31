import '../scripts/terrain'
import test from 'node:test'
import assert from 'node:assert/strict'
import {Flight} from '../src/sim/flight'
import {B,Id} from '../src/sim/world'
import {instruments} from '../src/sim/telemetry'
import {hohmann} from '../src/sim/raise'
import {orient} from '../src/sim/math'
function fly(f:Flight,check?:(f:Flight)=>void,maxSeconds=280,dt=.087){
 assert.ok(f.ap, f.events[0]?.text)
 for(let tick=0;tick<maxSeconds/dt&&f.ap;tick++){
  f.advance(dt)
  check?.(f)
 }
 assert.ok(Number.isFinite(f.d.alt)&&Number.isFinite(f.d.speed)&&Number.isFinite(f.s.prop))
 assert.ok(!f.ap,'Autopilot stalled during '+f.guidance?.label)
}
function orbit(f:Flight,id:Id,alt=B[id].orbit){
 assert.equal(f.s.destroyed,'')
 assert.equal(f.s.primary,id)
 assert.ok(!f.s.onGround)
 assert.ok(Math.abs(f.d.alt-alt)<550,'Wrong altitude '+f.d.alt)
 assert.ok(Math.abs(f.d.tangential-f.d.ve)<1)
 assert.ok(Math.abs(f.d.vr)<1)
}
test('Two finite burns change circular orbit efficiently',()=>{
 for(const h of [250,600,20000,35786]){
  const f=new Flight('earth')
  const estimate=hohmann(f.s,f.d,h*1e3)
  let coast=false
  f.navigate('orbit','earth',h)
  fly(f,a=>{if(a.guidance?.stage==='coast')coast=true})
  orbit(f,'earth',h*1000)
  assert.ok(coast)
  assert.ok(f.s.impulse<estimate.total*1.1+10,'Excessive fuel use '+f.s.impulse)
  assert.ok(f.time>estimate.half*.95)
 }
})
for(const id of ['moon','io','europa','ganymede','callisto'] as const){
 test(id+' descent, surface rotation and relaunch',()=>{
  const f=new Flight(id==='io'?'io':'earth')
  f.navigate('land',id);fly(f)
  assert.ok(f.s.onGround)
  assert.equal(f.s.primary,id)
  assert.ok(f.lastContact<1.1&&f.lastContact>.25)
  const fuel=f.s.prop
  f.setRate(500)
  for(let i=0;i<20;i++)f.advance(.25)
  assert.ok(Math.abs(f.d.height)<.01)
  assert.ok(f.d.rel.length()<.001)
  assert.equal(f.s.prop,fuel)
  f.navigate('launch',id);fly(f)
  orbit(f,id)
 })
}
test('Conventional Earth–Moon–Earth round trip, thermal and chute phases',()=>{
 const f=new Flight()
 f.navigate('transfer','moon',100)
 const phases=new Set<string>()
 fly(f,a=>{
  assert.ok(!a.jump)
  if(a.guidance?.transfer)phases.add(a.guidance.transfer.phase)
 })
 orbit(f,'moon')
 assert.ok(f.time>3*86400&&f.time<5*86400)
 assert.ok(phases.has('tli')&&phases.has('loi')&&phases.has('adjust'))
 assert.ok(f.s.deltaV>2700)
 f.navigate('return','earth')
 let angle=0,air=0,drogue=false,main=false
 fly(f,a=>{
  assert.ok(!a.jump)
  if(!angle&&a.d.id==='earth'&&a.d.alt<=121920){
   angle=Math.asin(a.d.vr/a.d.speed)*180/Math.PI
   air=a.d.speed
  }
  if(a.s.chuteStage===1)drogue=true
  if(a.s.chuteStage===2)main=true
 })
 assert.ok(Math.abs(angle+6.33)<.3,angle.toString())
 assert.ok(air>10700&&air<11200)
 assert.ok(f.s.onGround)
 assert.equal(f.s.primary,'earth')
 assert.equal(f.s.destroyed,'')
 assert.ok(drogue&&main)
 assert.ok(f.s.peakG>4&&f.s.peakG<10)
 assert.ok(f.s.peakHeat>7e5&&f.s.ablation>0)
 assert.ok(f.s.deltaV>1200)
})
test('Earth deorbit and preset end in a safe landing or splashdown',()=>{
 for(const start of ['earth','earth-entry'] as const){
  const f=new Flight(start)
  if(start==='earth')f.navigate('entry','earth')
  let hot=false
  fly(f,a=>{if(a.s.heat>1e5&&a.s.shield>.9)hot=true})
  assert.ok(hot)
  assert.ok(f.s.onGround&&f.s.peakG<8&&f.lastContact<1.1)
  assert.equal(f.result,f.d.water?'Ocean splashdown':'Landed on Earth')
  assert.equal(f.s.gearDown,!f.d.water)
 }
})
test('Galileo entry and Jovian orbit deorbit give distinct loads and no ground',()=>{
 const peaks=[]
 for(const start of ['jupiter-entry','io'] as const){
  const f=new Flight(start)
  if(start==='io')f.navigate('entry','jupiter')
  else assert.ok(Math.abs(f.d.airspeed-47130)<.1)
  let crossed=false
  fly(f,a=>{if(a.d.id==='jupiter'&&a.d.alt<0)crossed=true})
  assert.ok(crossed)
  assert.match(f.s.destroyed,/1000 bar/)
  assert.equal(f.s.onGround,false)
  assert.ok(f.d.air.pressure>=1e8)
  assert.ok(f.d.alt<-574000&&f.d.alt>-576000)
  peaks.push(f.s.peakG)
 }
 assert.ok(peaks[0]>150&&peaks[0]<300&&peaks[1]>20&&peaks[1]<peaks[0])
})
test('Unsafe manual flight produces a failure and can restart',()=>{
 const f=new Flight('moon')
 f.s.p.setLength(B.moon.r+1200)
 f.s.p.setLength(B.moon.r+instruments(f.s,f.e).ground+1200)
 f.s.u.copy(f.d.n).multiplyScalar(-170)
 f.d=instruments(f.s,f.e)
 for(let i=0;i<90&&!f.s.destroyed;i++)f.advance(.1)
 assert.match(f.s.destroyed,/gear|impact/)
 f.reset('io')
 assert.equal(f.s.destroyed,'')
 assert.ok(!f.paused)
 f.navigate('land','jupiter')
 assert.equal(f.ap,false)
 assert.match(f.events[0].text,/no solid surface/)
 f.s.prop=0
 f.navigate('land','io')
 assert.equal(f.ap,false)
 f.reset('earth-entry')
 f.cancel();f.s.shieldOpen=false;f.s.shield=0
 f.s.q.copy(orient(f.s.u,f.d.n));f.s.control='prograde'
 f.setRate(20)
 for(let i=0;i<300&&!f.s.destroyed;i++)f.advance(.1)
 assert.match(f.s.destroyed,/Thermal|heat shield|impact|gear/i)
})
test('Manual input takes priority, and invalid requests leave an active route intact',()=>{
 const f=new Flight('io')
 f.navigate('land','io')
 f.advance(.1)
 const g=f.guidance
 f.navigate('land','jupiter')
 assert.equal(f.guidance,g)
 f.axes.x=1;f.advance(.04)
 assert.ok(!f.ap);assert.equal(f.s.control,'hold')
 assert.equal(f.actualRate,1)
})

for(const id of ['europa','ganymede','callisto','jupiter'] as const){
 test('Conventional departure from Io to '+id,()=>{
  const f=new Flight('io')
  f.navigate('transfer',id)
  const phases=new Set<string>()
  fly(f,a=>{
   assert.equal(a.jump,undefined)
   phases.add(a.s.primary)
  },330,.093)
  assert.ok(phases.has('jupiter'))
  assert.ok(f.s.deltaV>0&&f.s.prop<54000)
  if(id!=='jupiter')orbit(f,id)
  else{
   assert.equal(f.s.primary,'jupiter')
   assert.equal(f.s.destroyed,'')
   assert.ok(f.d.speed<Math.sqrt(2*B.jupiter.mu/f.d.r))
   f.navigate('entry','jupiter')
   let passed=false
   fly(f,a=>{
    if(a.d.alt<400e3)passed=true
    if(passed)assert.ok(a.d.alt<450e3)
   },300,.083)
   assert.match(f.s.destroyed,/1000 bar/)
  }
 })
}

test('A late Callisto departure avoids a singular correction arc',()=>{
 const f=new Flight('io')
 f.setRate(2000)
 while(f.time<86395-.001)f.advance(Math.min(.2,(86395-f.time)/2000))
 f.setTimeAuto()
 f.navigate('transfer','callisto')
 fly(f,a=>assert.ok(!a.jump),340,.046)
 orbit(f,'callisto')
 assert.ok(f.s.deltaV>230)
})

test('The lunar planner can wait in a precessing orbit for a later window',()=>{
 const f=new Flight('earth')
 f.setRate(2000)
 while(f.time<287654-.001)f.advance(Math.min(.2,(287654-f.time)/2000))
 f.setTimeAuto()
 f.navigate('transfer','moon',100)
 assert.equal(f.guidance?.transfer?.phase,'window')
 const start=f.time
 fly(f,a=>assert.ok(!a.jump),380,.109)
 orbit(f,'moon')
 assert.ok(f.time>start+6*86400)
 assert.ok(f.s.deltaV>2500)
})
