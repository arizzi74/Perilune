import test from 'node:test'
import assert from 'node:assert/strict'
import {Flight} from '../src/sim/flight'
import {clockRate,Downlink,isco,frameAt,inboundRay,localVelocity,traceKerr} from '../src/expedition/gravity/model'
import {B} from '../src/sim/world'
import {clamp,v,LIGHT} from '../src/sim/math'
import {lightPath} from '../src/view/light-paths'

const close=(x:number,y:number,epsilon=1e-8)=>assert.ok(Math.abs(x-y)<=epsilon,x+' versus '+y+' (ε='+epsilon+')')
test('the zero spin lens recovers the Schwarzschild critical impact and independent orbital-plane integration',()=>{
 const r=80
 for(const b of [1.01,2.52,4.87,5.19,5.2,5.54,6.15,7,9,13,35,62]){
  const t=b/r*Math.sqrt(1-2/r),rd=v(-Math.sqrt(1-t*t),.6*t,.8*t)
  const result=traceKerr(v(1),rd,r,0,.065)
  const reference=lightPath(2/r,b/2)
  assert.equal(result.capture,b<Math.sqrt(27))
  assert.equal(result.escaped,reference.escape>=0)
  assert.equal(result.rotation,0)
  if(result.escaped)close(result.turns,reference.escape,.0009)
  close(result.sky.length(),1)
 }
})
test('Kerr photon capture responds to the sign of the spin and reflects across the spin plane',()=>{
 const rd=v(-1,.02,.048).normalize()
 const plus=traceKerr(v(1),rd,80,.92),minus=traceKerr(v(1),rd,80,-.92)
 assert.ok(plus.escaped&&minus.capture)
 const mirror=traceKerr(v(1),v(rd.x,rd.y,-rd.z),80,-.92)
 close(plus.rotation,-mirror.rotation)
 close(plus.sky.z,-mirror.sky.z)
 close(plus.sky.y,mirror.sky.y)
 close(plus.energy,mirror.energy)
 for(const pole of [v(0,1,0),v(0,-1,0)]){
  const res=traceKerr(pole,v(1,.12,.42),38,.965)
  assert.ok(res.escaped)
  close(res.sky.length(),1)
 }
})
test('the ray integrator resolves repeated equatorial disk crossings and converges',()=>{
 const at=v(1,.24,0).normalize()
 for(const a of [-.89,0,.87,.998]){
  const look=v(-1,-.28,.22).normalize()
  const ref=traceKerr(at,look,32,a,.012)
  const quick=traceKerr(at,look,32,a,.097)
  assert.ok(ref.hits.length>0)
  assert.equal(ref.capture,quick.capture)
  close(quick.hits[0].r,ref.hits[0].r,.05)
  close(quick.hits[0].g,ref.hits[0].g,.002)
  if(ref.escaped)assert.ok(ref.sky.angleTo(quick.sky)<.003)
 }
})
test('Keplerian frequency, ISCO, lapse and frame dragging have known limiting cases',()=>{
 close(isco(0),6);close(isco(-1),9);close(isco(1),1)
 close(isco(.998),1.2369706551751847)
 const f=frameAt(12,0)
 close(f.rate,Math.sqrt(1-3/12))
 close(f.beta,1/Math.sqrt(10))
 close(f.omega,1/Math.sqrt(12**3))
 close(f.drag,0)
 close(frameAt(12,.6).drag,-frameAt(12,-.6).drag)
 assert.ok(frameAt(12,.6).drag>0)
})
test('light aberration is reversible, with opposite longitudinal Doppler factors',()=>{
 const d=v(.2,.8,.44).normalize()
 const beta=v(.41,.069,.061)
 const a=inboundRay(d,beta),b=inboundRay(a.direction,beta.clone().negate())
 close(a.factor*b.factor,1,1e-10)
 assert.ok(d.distanceTo(b.direction)<1e-11)
 close(inboundRay(v(1),v(.6)).factor,2)
 close(inboundRay(v(-1),v(.6)).factor,.5)
})
test('falling probe time versus arrival of light agrees with the instantaneous frequency shift',()=>{
 for(const id of ['cygnus','gargantua','quasar'] as const){
  const link=new Downlink(id)
  close(link.at(0).x,12)
  close(link.at(0).beta,1/Math.sqrt(12))
  close(link.seconds,B[id].r/LIGHT)
  let last=link.at(0)
  for(let n=1;n<80;n++){
   const t=n*link.duration/80,s=link.at(t),h=link.duration*1e-5
   const derivative=(link.at(t+h).proper-link.at(t-h).proper)/(2*h)
   close(derivative,s.factor,1e-7)
   assert.ok(s.x<last.x&&s.proper>last.proper&&s.x>1)
   assert.ok(s.received<last.received&&s.brightness<last.brightness)
   assert.ok(s.proper<link.horizon&&s.tide>last.tide)
   last=s
  }
  assert.equal(last.signal,false)
 }
})
test('a moving ship lags the reference clock including over pause, forecast and restore',()=>{
 const f=new Flight('quasar'),ratio=clockRate(f.d)
 assert.ok(ratio<1&&ratio>.95)
 close(ratio,Math.sqrt(1-1.5*B.quasar.r/f.d.r))
 close(localVelocity(f.d).length(),Math.sqrt(.5/(f.d.r/B.quasar.r-1)))
 for(let i=0;i<80;i++)f.advance(.125)
 close(f.shipTime,10*ratio,.001)
 close(f.shipTime+f.clockLag,f.elapsed,.0001)
 const b=Flight.branch(f.snapshot())
 close(f.clockLag,b.clockLag)
 const tick=f.shipTime
 f.paused=true;f.advance(.45)
 close(f.shipTime,tick)
 f.reset('moon')
 assert.equal(f.clockLag,0)
 assert.ok(f.resumeSnapshot(b.snapshot()))
 close(f.shipTime,tick)
})
