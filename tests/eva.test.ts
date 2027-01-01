import {test} from 'node:test'
import assert from 'node:assert/strict'
import {deckPoint,Deck,Look,Suit,Walk,eyeHeight,hatch,hatchNormal,jetReserve,projectHull,surfaceRange,tetherLimit} from '../src/expedition/eva/motion'
import {socket} from '../src/expedition/eva/equipment'
import {evaShipRadius} from '../src/expedition/eva/variant-hulls'
import {v} from '../src/sim/math'
import {vehicleIds} from '../src/sim/vehicles'

const coast={direction:v(),boost:false,brake:false,up:0}
const up=v(0,1,0)
test('deck walking and route guidance fit the corridors in both directions',()=>{
 for(const a of Object.keys(deckPoint) as Deck[])for(const b of Object.keys(deckPoint) as Deck[]){
  if(a===b)continue
  const w=new Walk()
  w.reset(a);w.destination=b
  for(let i=0;i<1100&&w.destination;i++){
   const to=w.guide()
   if(!to)break
   const aim=to.clone().sub(w.p);aim.y=0
   w.step(1/40,aim.clampLength(0,1),true,false)
   assert.ok(Math.hypot(w.p.x+3,w.p.z-31)>7.87,'Cannot walk through the launch cradle')
  }
  assert.ok(w.p.distanceTo(deckPoint[b])<.3,a+' to '+b+' stopped at '+w.p.toArray())
 }
})
test('pressure door and bulkhead contain the walker',()=>{
 const w=new Walk()
 w.reset('airlock');w.step(3,v(0,0,-1),true,true)
 assert.ok(w.p.z>44.5)
 w.reset('bridge');w.step(4,v(0,0,-1),true,false)
 assert.ok(w.p.z> -4.7)
})
test('heading, movement and vertical thrust use a consistent local frame',()=>{
 const look=new Look()
 look.set(0,.4)
 assert.ok(look.move(0,1,0,false).distanceTo(v(0,0,-1))<1e-9)
 assert.ok(look.move(0,1,0,true).distanceTo(v(0,0,-1).applyQuaternion(look.q))<1e-9)
 look.toward(v(1))
 assert.ok(look.move(0,1,0,true).distanceTo(v(1))<1e-9)
})
test('spacewalks coast, brake with finite propellant and preserve fuel at rest',()=>{
 const s=new Suit()
 s.reset(hatch('pl01'),v(0,5,0),'pl01')
 s.space(1,{...coast,direction:v(1)},'pl01',up,0)
 const remaining=s.propellant,speed=s.speed
 assert.ok(speed>.8&&speed<1)
 assert.ok(Math.abs(jetReserve-remaining-speed)<1e-8)
 s.space(2,coast,'pl01',up,0)
 assert.equal(remaining,s.propellant)
 assert.ok(Math.abs(s.p.x-2.5*speed)<.01)
 s.space(1,{...coast,brake:true},'pl01',up,0)
 assert.ok(s.speed<1e-5)
 assert.ok(Math.abs(remaining-s.propellant-speed)<1e-5)
})
test('the safety line restrains the suit on every craft and reels in after fuel runs out',()=>{
 for(const id of vehicleIds){
  const s=new Suit(),a=hatch(id)
  s.reset(a,a.clone().addScaledVector(up,3),id)
  s.velocity.copy(up).multiplyScalar(5)
  s.space(8,coast,id,up,0)
  assert.ok(s.line.taut&&Math.abs(s.distance-tetherLimit)<1e-5&&s.speed<.01,id)
  s.propellant=0;s.reel=true
  s.space(14,coast,id,up,0)
  assert.ok(!s.reel&&s.distance<1.6&&s.speed<.6,id)
  assert.equal(s.propellant,0)
  const p=s.p.clone()
  projectHull(p,id,.49)
  assert.ok(p.distanceTo(s.p)<1e-6,id)
 }
})
test('surface walking tracks the rendered terrain and obeys local gravity',()=>{
 const s=new Suit(),a=v(9,eyeHeight,0)
 const floor={height:(_x:number,z:number)=>-.04*z,collide:()=>{},gravity:1.62,water:false,centre:v(),range:surfaceRange(80)}
 s.reset(a,a,'pl01',true)
 s.surface(4,{...coast,direction:v(0,0,-1)},floor,'pl01')
 assert.ok(Math.abs(s.p.y-eyeHeight+.04*s.p.z)<1e-6)
 s.surface(.4,{...coast,up:1},floor,'pl01')
 assert.ok(s.airborne&&s.velocity.y>1)
 s.surface(8,coast,floor,'pl01')
 assert.ok(!s.airborne)
 s.surface(20,{...coast,direction:v(1)},floor,'pl01')
 assert.ok(Math.hypot(s.p.x,s.p.z)<=floor.range+.001)
})
test('Selene EVA uses its radial pressure hull and cannot cross the landing gear footprint',()=>{
 const rad=v(0,0,3.57)
 projectHull(rad,'pl01',.49,true)
 assert.ok(Math.hypot(rad.x,rad.y)>5.2)
 const original=v(0,0,3.57)
 projectHull(original,'pl01',.49)
 assert.ok(original.y<3)
 assert.ok(hatch('pl01',true).x>3)
 assert.equal(hatch('pl01').x,0)
 assert.deepEqual(hatchNormal('pl01',true).toArray(),[1,0,0])
 assert.ok(socket('pl01',2,false,true).x>4.5)
 const suit=new Suit(),p=v(9,eyeHeight,0)
 const floor={height:()=>0,collide:()=>{},gravity:1.62,water:false,centre:v(),range:25}
 suit.reset(p,p,'pl01',true,true)
 suit.surface(4,{...coast,direction:v(-1)},floor,'pl01')
 assert.ok(suit.p.x>=evaShipRadius('pl01',true)-1e-8)
})
test('Viper EVA boards from the canopy side and clears wing and exhaust hardware',()=>{
 assert.ok(hatch('viper').x>.8&&hatch('viper').z<0)
 assert.deepEqual(hatchNormal('viper').toArray(),[1,0,0])
 const wing=v(2.5,-.35,2.7)
 projectHull(wing,'viper',.49)
 assert.ok(Math.abs(wing.y+.35)>.46)
 const aft=v(.91,-.165,4.87)
 projectHull(aft,'viper',.49)
 assert.ok(Math.hypot(aft.x-.91,aft.y+.165)>=1.05)
 for(let i=0;i<6;i++)assert.ok(socket('viper',i).toArray().every(Number.isFinite))
})
import {Airlock} from '../src/expedition/eva/airlock'
test('a pressure door closes completely before pressure changes and the other opens',()=>{
 const lock=new Airlock()
 lock.vent()
 let vented=false
 for(let i=0;i<2000;i++){
  lock.update(.005)
  if(lock.inner>0)assert.equal(lock.pressure,1)
  if(lock.outer>0)assert.equal(lock.pressure,0)
  assert.ok(lock.inner===0||lock.outer===0)
  if(lock.open&&!vented){lock.returnInside();vented=true}
 }
 assert.ok(vented&&!lock.busy)
 assert.equal(lock.pressure,1)
 assert.equal(lock.inner,1)
})
