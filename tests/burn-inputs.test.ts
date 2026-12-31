import test from 'node:test'
import assert from 'node:assert/strict'
import {Flight} from '../src/sim/flight'
import {elements} from '../src/sim/orbit'
import {burnDelayLimit,validateBurn} from '../src/sim/burn'
import {apsisTimes,displayQuantity,entryExample,fromSlider,initialOrder,parseQuantity,presets,sliderMax,toSlider} from '../src/expedition/burn/inputs'
import {burnPreview} from '../src/shared/exploration.mjs'
import {localPilot} from '../src/ui/local-pilot'
import {pilotIntent,validate} from '../src/ai/planner.mjs'

test('decimal fields and the cubic velocity slider resolve small signed adjustments',()=>{
 for(const [text,x] of [['−2,35',-2.35],['.02',.02],['+10',10],[' -1 ', -1],['0',0]] as const)assert.equal(parseQuantity(text),x)
 for(const s of ['','-','.',',','1,,0','1e9','--1','1,2.1','30m/s','Infinity','1000000000'])assert.ok(Number.isNaN(parseQuantity(s)))
 assert.equal(displayQuantity(17.45999),'17.46')
 for(const span of [1.32,10,2500]){
  let prev=-Infinity
  for(let n=-1000;n<=1000;n++){
   const x=fromSlider(n,span)
   assert.ok(x>=prev&&Math.abs(x)<=span+.005)
   assert.ok(Math.abs(fromSlider(toSlider(x,span),span)-x)<.011)
   prev=x
  }
 }
})
test('burn presets apply to local parking speeds and fuel budgets',()=>{
 for(const id of ['earth','moon','mars','bennu','titan','phobos','io','jupiter'] as const){
  const f=new Flight(id)
  assert.equal(entryExample(f),id==='earth')
  assert.ok(sliderMax(f)>0)
  for(const name of presets){
   if(name==='entry'&&!entryExample(f))continue
   const o=initialOrder(f,name)
   assert.equal(validateBurn(f,o),'',id+' '+name)
   if(name==='raise')assert.ok(o.along>0)
   if(name==='lower'||name==='entry')assert.ok(o.along<0)
   if(name==='tilt')assert.ok(o.normal>0)
  }
 }
})
test('apsis shortcuts use time since periapsis and a bounded prediction interval',()=>{
 const f=new Flight('earth')
 f.s.u.copy(f.d.pro).multiplyScalar(Math.sqrt(f.d.b.mu/f.d.r))
 assert.ok(Number.isNaN(apsisTimes(f,86400).pe))
 f.s.u.multiplyScalar(1.05)
 const period=elements(f.d.b,f.s.p,f.s.u).period
 const a=apsisTimes(f,burnDelayLimit(f))
 assert.ok(Math.abs(a.ap-period/2)<.011)
 assert.ok(Number.isNaN(a.pe)||Math.abs(a.pe-period)<.011)
 const early=apsisTimes(f,period*.4)
 assert.ok(Number.isNaN(early.ap)&&Number.isNaN(early.pe))
 f.s.u.multiplyScalar(2)
 const escape=apsisTimes(f,86400)
 assert.ok(Number.isNaN(escape.ap)&&Number.isNaN(escape.pe))
})
test('typed and spoken burn previews are instrument requests, with no executable throttle',()=>{
 const state={primary:'earth' as const,target:'moon' as const}
 for(const text of ['Open the burn planner','Open the maneuver planner','Plan a burn','Plot a manoeuvre']){
  const cmd=localPilot(text,state)
  assert.equal(cmd.action,'explore',text)
  assert.equal(cmd.mode,'burnPlanner')
  assert.deepEqual(pilotIntent({action:'throttle',amount:100},text,'earth','moon'),cmd)
 }
 for(const [text,along,radial,normal,delay] of [
  ['Computer, plan a 135 m/s retrograde burn in 60 seconds.',-135,0,0,60],
  ['Preview a 20 meters per second normal burn in 1.5 minutes',0,0,20,90],
  ['Plot a 1.25 metres per second radial out burn in 3 hours',0,1.25,0,10800],
  ['Set up a 35 m/s anti-normal maneuver',0,0,-35,0],
  ['Plan a 50 m/s along-track burn',50,0,0,0],
  ['Prepare a 15m/s radial in burn in 5s',0,-15,0,5]
 ] as const){
  const cmd=localPilot(text,state)
  assert.equal(cmd.action,'explore',text)
  assert.equal(cmd.mode,'burnPlanner')
  assert.equal(cmd.amount,null)
  assert.deepEqual(burnPreview(cmd.message),{along,radial,normal,delay})
  assert.deepEqual(pilotIntent({action:'jump',target:'earth'},text,'earth','moon'),cmd)
 }
 const disallowed=['Do not plan a burn','Can you plan a burn?','Plan a 3 m/s retrograde burn then land','Plan a -90 m/s prograde burn','Plan a 30 m/s burn']
 for(const text of disallowed){
  assert.equal(burnPreview(text),undefined)
  assert.equal(pilotIntent({action:'throttle',amount:100},text,'earth','moon').action,'answer')
 }
 assert.throws(()=>validate({action:'explore',mode:'burnPlanner',amount:123}))
 assert.throws(()=>validate({action:'explore',mode:'burnPlanner',target:'earth'}))
})
