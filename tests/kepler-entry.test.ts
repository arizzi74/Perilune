import test from 'node:test'
import assert from 'node:assert/strict'
import {Flight} from '../src/sim/flight'
import {forecast} from '../src/sim/forecast'
import {atmosphere} from '../src/sim/atmosphere'
import {B,keplerAirTop} from '../src/sim/world'

test('Kepler-16 b has a continuous, hydrostatic column through the reference level',()=>{
 const b=B.kepler16b
 const sample=(h:number)=>atmosphere('kepler16b',h)
 assert.equal(b.atmos,keplerAirTop)
 assert.equal(sample(0).pressure,1e5)
 assert.equal(sample(b.atmos+1).density,0)
 let prev=Infinity
 for(let h=-1310000;h<b.atmos-1;h+=1321){
  const a=sample(h),r=b.r+h
  assert.ok(a.pressure>0&&a.pressure<prev&&a.density>0&&a.sound>0)
  const g=b.mu/(r*r)-2*b.spin*b.spin*r/3
  const gradient=.5*(sample(h+1).pressure-sample(h-1).pressure)
  assert.ok(Math.abs(gradient/a.density+g)<1e-5,'hydrostatic gradient at '+h)
  assert.ok(Math.abs(a.pressure/a.density/a.temperature-8314.462618/2.3)<1e-6)
  prev=a.pressure
 }
})
test('From a twin-star parking orbit a finite burn leads to drag, staged parachutes and the pressure limit',()=>{
 const f=new Flight('kepler16b')
 const initial=f.s.prop
 assert.match(f.navigate('land','kepler16b'),/no solid surface/)
 assert.ok(!f.ap)
 f.navigate('entry','kepler16b')
 const layers=new Set<string>()
 for(let i=0;i<4200&&f.ap;i++){
  f.advance(.11)
  layers.add(f.d.air.layer)
 }
 assert.ok(!f.ap&&!f.s.onGround&&f.s.prop<initial&&f.s.prop>0)
 assert.match(f.s.destroyed,/1000 bar/)
 assert.ok(f.d.air.pressure>=1e8&&f.d.air.pressure<1.002e8)
 assert.ok(f.d.alt < -1.30e6&&f.d.alt > -1.31e6)
 assert.ok(layers.has('Upper cloud deck')&&layers.has('Lower cloud deck')&&layers.has('Deep convection'))
 const rows=f.record.series()
 assert.equal(f.record.world,'kepler16b')
 assert.ok(!f.record.active&&rows.length>1000&&rows.length<6500)
 assert.ok(rows.some(x=>x.chute===1)&&rows.some(x=>x.chute===2))
 assert.equal(rows.at(-1)?.pressure,f.d.air.pressure)
 assert.ok(f.s.peakG>15&&f.s.peakG<20)
 assert.ok(f.s.peakHeat>4e6&&f.s.peakHeat<5e6)
 assert.equal(f.s.peakHeat,f.record.hottest?.heat)
 assert.ok(f.s.ablation>0&&f.s.ablation<1)
 assert.match(f.record.csv(),/\r\nkepler16b,/)
})
test('An interstellar entry plan previews a terminal descent without altering the source orbit',()=>{
 const f=new Flight('earth')
 const course={target:'kepler16b' as const,mode:'entry' as const,km:3900}
 const pred=forecast({seed:f.snapshot(),course,trajectory:true})
 assert.equal(pred.error,'')
 assert.equal(pred.path.length,0)
 assert.ok(pred.end>20900&&pred.end<21500)
 assert.ok(pred.fuel>600&&pred.fuel<700)
 assert.equal(f.time,0)
 assert.equal(f.d.id,'earth')
 assert.equal(f.record.count,0)
})

test('The computer reads back both legs of a combined course',()=>{
 for(const id of ['kepler16b','earth','jupiter'] as const){
  const f=new Flight('io')
  assert.equal(f.navigate('entry',id),'Jump to '+B[id].name+', then enter its atmosphere')
  assert.equal(f.guidance?.mode,'entry')
 }
 const f=new Flight('earth')
 assert.equal(f.navigate('land','draugr'),'Jump to Draugr, then land')
 assert.equal(f.guidance?.mode,'land')
})
