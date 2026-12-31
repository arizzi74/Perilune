import test from 'node:test'
import assert from 'node:assert/strict'
import {scaleHeight,spectrum,stacks,channelCount,interpret,identify,primaryLight,indexAt} from '../src/expedition/spectra/model'
import {targetFor} from '../src/expedition/spectra/targets'
import {systemAt} from '../src/expedition/galaxy/model'
import {explorationIntent} from '../src/shared/exploration.mjs'
import {B} from '../src/sim/world'
import {surveyPlanets} from '../src/sim/survey'

test('Transmission area and scale height have physical dimensions',()=>{
 const t=targetFor('earth')!
 const H=scaleHeight(t)
 assert.ok(H>7300&&H<7500)
 const c=spectrum(t,16)
 assert.ok(c.every(p=>p.baseline>83&&p.baseline<85&&p.model>0&&p.model<2))
 assert.ok(Math.abs(primaryLight(t,1.4)-1)<1e-12)
 const twin={...t,companion:{radius:t.starRadius,temperature:t.starTemp}}
 assert.equal(primaryLight(twin,1.4),.5)
 assert.equal(spectrum(twin,16)[0].model,.5*c[0].model)
 const white={...t,starRadius:t.radius/2}
 assert.ok(spectrum(white,1).every(p=>p.model===0&&p.baseline===1e6))
})
test('Stacking reduces Gaussian noise and preserves the stellar and atmospheric signal',()=>{
 const t=targetFor('titan')!
 for(const k of stacks){
  const c=spectrum(t,k)
  assert.deepEqual(c,spectrum(t,k))
  const single=spectrum(t,1)
  assert.ok(c.every((p,i)=>p.model===single[i].model&&p.sigma===single[i].sigma/Math.sqrt(k)))
  const rms=Math.sqrt(c.reduce((s,p)=>s+((p.observed-p.model)/p.sigma)**2,0)/c.length)
  assert.ok(rms>.8&&rms<1.2)
 }
 const sat=spectrum(t,16),clear=spectrum(t,16,true)
 assert.ok(clear.every((p,i)=>p.model<=sat[i].model))
 assert.ok(clear.some((p,i)=>p.model<sat[i].model))
 assert.ok(identify(sat).find(b=>b.key==='methane')?.flag)
 assert.equal(indexAt(1.40),40);assert.equal(indexAt(500),channelCount-1)
})
test('Airless controls remain flat, and strong bands alone never establish life',()=>{
 const moon=targetFor('moon')!
 const airless=spectrum(moon,64)
 assert.equal(scaleHeight(moon),0)
 assert.ok(airless.every(c=>c.model===0))
 assert.ok(!identify(airless).some(l=>l.flag))
 const bio=targetFor('mw67w3')!,falsePositive=targetFor('mw29w4')!
 assert.match(interpret(bio,identify(spectrum(bio,16))),/chemical and geological/)
 assert.match(interpret(falsePositive,identify(spectrum(falsePositive,16))),/UV splitting/)
 assert.match(interpret(moon,identify(airless)),/no significant atmosphere/)
})
test('A remote scan does not install a generated system or modify the flight body list',()=>{
 const n=Object.keys(B).length
 const systems=[1,4,29,67,84,108,5000,3500000001,51705241857,100000000000].map(systemAt)
 for(const id of [...surveyPlanets,...systems.flatMap(s=>s.planets.map(p=>p.id))]){
  const t=targetFor(id)!
  assert.ok(t,id)
  const c=spectrum(t,1)
  assert.equal(c.length,231)
  assert.ok(c.every(p=>Number.isFinite(p.model)&&p.model+p.baseline<=1e6+1e-9&&p.model>=0))
 }
 assert.equal(Object.keys(B).length,n)
 for(const k of ['constructor','__proto__','sun','mw999999999999w2','mw29w8','bad-id','cygnus'])assert.equal(targetFor(k),undefined)
})
test('Spectrometer phrases open an instrument and never imply a flight',()=>{
 for(const q of ['Open the spectrometer','Scan for biosignatures','Check this planet for methane','Show the transmission spectrum']){
  const cmd=explorationIntent(q)
  assert.equal(cmd?.mode,'spectra',q)
  assert.equal(cmd?.target,null)
 }
 for(const q of ['Is there life here?','Do not scan for biosignatures','Is this world habitable?','Could you analyze the atmosphere for methane?'])assert.ok(!explorationIntent(q))
})
