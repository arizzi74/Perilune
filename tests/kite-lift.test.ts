import test from 'node:test'
import assert from 'node:assert/strict'
import {Flight} from '../src/sim/flight'
import {v,Q} from '../src/sim/math'
import {stagePort} from '../src/imperium/approach'
import {kitePlanform,foilForces,applyFoilLoad} from '../src/sim/kite-lift'
import {kiteBench,kiteMotion} from '../src/sim/kite-flight'

const close=(a:number,b:number,eps=1e-8)=>assert.ok(Math.abs(a-b)<eps,a+' vs '+b)
test('The eight foils use the tapered mesh and a cycle average independent of the drawing clock',()=>{
 const {area,second,third}=kitePlanform
 close(area,117.02985664)
 assert.ok(second/area>49&&second/area<64)
 assert.ok(third/second>9&&third/second<10)
 const stroke=kiteBench(1)
 const effect=(r:number,hz:number,fold=0)=>foilForces(20500,r,v(),new Q(),{...stroke,hz,fold},45)
 const slow=effect(1,7),fast=effect(1,14),thin=effect(.3,14)
 assert.ok(fast.powered.y>5&&fast.shaft>1e6)
 close(slow.powered.y*4,fast.powered.y)
 close(slow.shaft*8,fast.shaft,.001)
 close(thin.powered.y,.3*fast.powered.y)
 for(const x of [effect(0,16),effect(1,16,1),effect(1,0)]){
  assert.ok(!x.shaft&&!x.powered.length()&&!x.passive.length())
 }
})
test('Forward flight unloads the shafts. Induced drag opposes the wind and the foils stall at steep incidence',()=>{
 const glide=(flow:ReturnType<typeof v>)=>foilForces(20000,1.1,flow,new Q(),kiteBench(0),9.2)
 const wind=v(0,0,-103),level=glide(wind)
 close(level.passive.y,9.2)
 assert.ok(level.passive.dot(wind)<0)
 assert.equal(level.shaft,0)
 assert.ok(glide(v(0,90,-103)).passive.length()<1e-8)
 assert.equal(glide(v(0,0,103)).passive.length(),0)
 const bank=foilForces(20000,1.1,wind,new Q().setFromAxisAngle(v(0,0,1),.35),kiteBench(1),9.2)
 assert.ok(bank.passive.x<-2)
})
test('The motors use real propellant and can only support part of the load with an almost empty tank',()=>{
 const s=new Flight('caladan','ornithopter').s
 const load=()=>foilForces(s.mass,1.18,v(),new Q(),kiteBench(1),9.2)
 const demand=v(0,9.2,0),fuel=s.prop
 const wings=applyFoilLoad(s,demand,load(),.02,0)
 assert.ok(wings>.55&&wings<=1)
 close(demand.y,9.2)
 assert.ok(s.prop<fuel&&s.prop>fuel-.02*s.mass*9.2/s.exhaust)
 s.prop=1e-6
 const empty=applyFoilLoad(s,demand,load(),.02,0)
 assert.ok(empty<.01&&demand.y<.01)
 assert.equal(s.prop,0)
})
test('A powered hover draws less propellant with foil support, then unloads in vacuum and folds at touchdown',()=>{
 for(const id of ['arrakis','arvon'] as const){
  const f=new Flight('earth','ornithopter')
  stagePort(f,id,'ornithopter')
  const p=f.port!
  p.power(.01);p.hold()
  const at=f.s.prop
  for(let n=0;n<240;n++)f.advance(1/60)
  assert.ok(f.s.prop<at&&Number.isFinite(f.s.prop))
  if(id==='arrakis'){
   assert.ok(p.wingShare>.25&&p.wingShare<=1)
   assert.ok(kiteMotion(f).hz>12)
  }else{
   assert.equal(p.wingShare,0)
   assert.equal(kiteMotion(f).amplitude,0)
  }
  p.guide()
  for(let n=0;n<650&&!p.landed;n++)f.advance(.14)
  assert.ok(p.landed&&p.touchdown<1.6)
  assert.equal(p.wingShare,0)
  assert.equal(kiteMotion(f).fold,1)
 }
})
test('Manual bank helps the turn and auto land re-centres the approach',()=>{
 const f=new Flight('earth','ornithopter')
 stagePort(f,'arrakis','ornithopter','storm')
 const p=f.port!
 p.power(.4)
 for(let n=0;n<60;n++)f.advance(.09)
 const x=p.p.x
 f.axes.set(0,.66,0)
 for(let n=0;n<18;n++)f.advance(.072)
 assert.ok(p.bank>.14&&p.p.x<x&&p.wingShare>0)
 f.axes.setScalar(0)
 p.guide()
 for(let n=0;n<900&&!p.landed;n++)f.advance(.107)
 assert.ok(p.landed&&p.touchdown<1.6&&!f.s.destroyed)
})

