import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Flight} from '../src/sim/flight'
import {Tape} from '../src/expedition/director/tape'
import {Angles,lenses} from '../src/expedition/director/angles'
import {PerspectiveCamera} from 'three'
import {placeSite} from '../src/expedition/sites'
import {emergency,configure} from '../src/expedition/survival'

test('flight recorder is bounded, can seek both ways, and clears on a restart',()=>{
 const f=new Flight(),t=new Tape(20,12)
 for(let n=0;n<560;n++){f.advance(.05);t.record(f,.05)}
 assert.ok(t.duration>19.6&&t.duration<20.001)
 assert.ok(t.count>=198&&t.count<250)
 const current=f.snapshot()
 const earlier=t.sample(0)!,latest=t.sample(t.duration)!
 assert.ok(earlier.s.p.distanceTo(latest.s.p)>150000)
 assert.ok(earlier.s.p.distanceTo(t.sample(-1)!.s.p)<.001)
 assert.ok(latest.s.p.distanceTo(f.s.p)<500)
 const middle=t.sample(t.duration*.5)!
 const actual=Flight.branch(earlier.snapshot())
 actual.advance(.4)
 assert.ok(actual.s.p.distanceTo(t.sample(.4)!.s.p)<.02)
 assert.ok(middle.d.r>6.7e6&&middle.d.r<6.9e6)
 t.sample(1)!.s.p.setScalar(1)
 assert.deepEqual(f.snapshot(),current)
 f.reset('io')
 t.record(f,.05);assert.equal(t.duration,0)
 assert.equal(t.sample(.1)!.d.id,'io')
})
test('a passage stays discontinuous across the jump, without touching live state',()=>{
 const f=new Flight(),t=new Tape()
 t.record(f,0)
 f.navigate('warp','moon')
 for(let n=0;n<100;n++){f.advance(.05);t.record(f,.05)}
 assert.ok(!f.jump)
 const state=f.snapshot(),seen=new Set()
 for(let n=0;n<450;n++){
  const sample=t.sample(n*.011)!
  assert.ok(sample.d.r>sample.d.base&&sample.d.alt<1e6)
  assert.ok(Number.isFinite(sample.s.q.length()))
  seen.add(sample.d.id)
 }
 assert.deepEqual([...seen],['earth','moon'])
 assert.ok(t.marks.some(x=>x.phase==='Jump'))
 assert.deepEqual(f.snapshot(),state)
})
test('the replay tracks free-fall radius and never changes the history of the live ship',()=>{
 const f=new Flight('gargantua'),t=new Tape()
 f.enterHorizon('gargantua')
 for(let n=0;n<630;n++){f.advance(.1);t.record(f,.1)}
 assert.ok(f.tesseract)
 const age=f.tesseract.age
 for(const time of [14.732,50.89,37.28,41.88,16.05,4.2,57.282]){
  const snap=t.sample(time)!
  assert.ok(snap.falling)
  assert.ok(Math.abs(snap.d.r/snap.d.b.r-snap.falling.radiusRs)<1e-8)
  assert.ok(Number.isFinite(snap.time))
 }
 assert.ok(t.sample(60)!.tesseract)
 assert.equal(f.tesseract.age,age)
})
test('replay interpolates independently from cabin mode',()=>{
 const f=new Flight(),t=new Tape()
 configure(f.s,true);t.record(f,0)
 f.advance(.1);emergency(f,'engine');t.record(f,.1)
 assert.equal(t.sample(0)!.s.services!.health[0],1)
 assert.equal(t.sample(.1)!.s.services!.health[0],0)
})
test('camera paths maintain an external vantage, topography clearance and a unit attitude',()=>{
 const cam=new PerspectiveCamera(),f=new Flight(),a=new Angles()
 for(const preset of ['earth','mars','io','enceladus']){
  if(preset!=='earth')placeSite(f,preset)
  for(const lens of lenses){
   if(['Tracking','Pilot'].includes(lens))continue
   a.choose(lens,f)
   for(let j=0;j<320;j++){
    a.time=j*.1
    cam.aspect=j%2?1.8:.47
    a.frame(cam,f)
    assert.ok(cam.position.length()>f.s.spec.length*.6)
    assert.ok(cam.position.dot(f.d.n)>-f.d.height-f.d.contact+1)
    assert.ok(Math.abs(cam.quaternion.length()-1)<1e-9)
    assert.ok(cam.fov>10&&cam.fov<100)
   }
  }
 }
})
