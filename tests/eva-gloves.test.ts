import assert from 'node:assert/strict'
import {test} from 'node:test'
import {GloveMotion} from '../src/expedition/eva/equipment'
import {Suit,hatch} from '../src/expedition/eva/motion'
import {v} from '../src/sim/math'

test('gloves respond to acceleration consistently across frame rates',()=>{
 const sample=(fps:number)=>{
  const hands=new GloveMotion(),values:number[]=[]
  hands.update(0,0,false,false)
  for(let i=1;i<=2*fps;i++){
   const t=i/fps
   hands.update(t,t<=1?.87/fps:0,t<=1,false)
   if(i%(fps/2)===0)values.push(hands.lift,hands.reach)
  }
  return values
 }
 const baseline=sample(24)
 for(const rate of [30,60,90,120,144]){
  sample(rate).forEach((value,i)=>assert.ok(Math.abs(value-baseline[i])<1e-10))
 }
 assert.ok(baseline[2]>.019&&baseline[2]<.0193)
 assert.ok(baseline[3]>.076&&baseline[3]<.077)
 assert.ok(baseline[6]<.00001&&baseline[7]<.00002)
})

test('a suit jet pulse, braking and repair input produce continuous glove motion',()=>{
 const suit=new Suit(),hands=new GloveMotion(),dt=1/24,a=hatch('pl01')
 suit.reset(a,a.clone().add(v(4.7,4.35,7.15)),'pl01')
 hands.update(0,0,false,false)
 let peak=0
 for(let i=1;i<=190;i++){
  const lastLift=hands.lift,lastReach=hands.reach
  const direction=i<=44?v(.772,.526,.288):v(.041,.032,-.098)
  suit.space(dt,{direction,brake:i>=150,up:0,boost:false},'pl01',v(0,1),0)
  hands.update(i*dt,suit.firing,i>=120&&i<168,false)
  assert.ok(Math.abs(hands.lift-lastLift)<.007)
  assert.ok(Math.abs(hands.reach-lastReach)<.014)
  peak=Math.max(peak,hands.lift)
 }
 assert.ok(peak>.031&&peak<=.032)
})

test('paused draws, crew changes and reduced motion do not displace gloves',()=>{
 const hands=new GloveMotion()
 hands.update(0,0,false,false)
 hands.update(.1,.13,true,false)
 const raised=[hands.lift,hands.reach]
 assert.ok(raised.every(x=>x>0))
 hands.update(.1,0,false,false)
 assert.deepEqual([hands.lift,hands.reach],raised)
 for(const [clock,reduced] of [[.15,true],[.2,true],[2,false],[0,false]] as const){
  hands.update(clock,.1,true,reduced)
  assert.deepEqual([hands.lift,hands.reach],[0,0])
 }
 hands.update(.1,.13,true,false)
 hands.reset()
 assert.deepEqual([hands.lift,hands.reach],[0,0])
})
