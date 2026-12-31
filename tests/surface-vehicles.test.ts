import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {v} from '../src/sim/math'
import {Flight} from '../src/sim/flight'
import {placeSite} from '../src/expedition/sites'
import {Look} from '../src/expedition/eva/motion'
import {RideMotion,berth,cellRadius,type DriveSite,type RideKind} from '../src/expedition/surface/mobility'
import {WaterColumn} from '../src/expedition/surface/hydrography'
import {SurfaceVehicle} from '../src/expedition/surface/vehicle'
import {seaSwell} from '../src/expedition/surface/swell'
import {groundHeight} from '../src/view/ground-height'
import type {Surface} from '../src/view/surface'

const forward={right:0,forward:1,vertical:0,boost:true,brake:false}
const stop={...forward,forward:0,brake:true}
const launch=v(8.55,0,-1.75)
function site():DriveSite{
 return {center:v(),shipRadius:7.54,gravity:3.71,density:.018,range:250,
  terrain:{body:'mars',storm:0,surfaceHeight:()=>0,liquidAt:()=>false,resolveWalker:()=>{}}}
}

test('The rover samples all six contacts and suspension is stable high above the datum',()=>{
 const env=site()
 env.terrain.surfaceHeight=(x,z)=>4820+.15*x-.08*z
 const point=berth(env,launch,'rover')!
 const state=new RideMotion('rover',env,point)
 assert.ok(point.distanceTo(v(0,point.y,0))>env.shipRadius)
 assert.ok(Math.abs(state.roll-Math.atan(.15))<1e-5)
 assert.ok(Math.abs(state.pitch-Math.atan(.08))<1e-5)
 assert.ok(state.wheels.every(y=>Math.abs(y)<.008))
 state.tick(2,forward)
 assert.ok(state.travel>2&&state.travel<7)
 assert.ok(state.p.y>point.y)
 state.tick(3,stop)
 assert.ok(state.speed<.12)
})

test('All survey craft turn right, stay inside their range and converge independently of frame rate',()=>{
 for(const id of ['rover','boat','balloon','probe','sub'] as RideKind[]){
  const env=site()
  if(id==='boat'||id==='sub'){env.terrain.body='earth';env.terrain.liquidAt=()=>true}
  if(id==='probe')env.terrain.body='europa'
  const point=berth(env,launch,id)!
  const a=new RideMotion(id,env,point),b=new RideMotion(id,env,point)
  const input={...forward,right:.3}
  for(let i=0;i<60;i++)a.tick(1/30,input)
  for(let i=0;i<240;i++)b.tick(1/120,input)
  assert.ok(a.p.x>point.x&&a.p.z<point.z,id)
  assert.ok(b.p.distanceTo(a.p)<.12,id)
  a.tick(110,forward)
  assert.ok(a.distance<=248.001,id)
 }
})

test('Rover and boat cannot cross a methane shoreline, but both can deploy from the coast',()=>{
 const env=site(),shore=-29
 env.terrain.body='titan';env.terrain.liquidAt=(_,z)=>z<shore
 const land=berth(env,launch,'rover')!,sea=berth(env,launch,'boat')!
 assert.ok(land.z>shore&&sea.z<shore)
 const car=new RideMotion('rover',env,land),boat=new RideMotion('boat',env,sea)
 car.tick(12,forward);boat.tick(12,{...forward,forward:-1})
 assert.ok(car.p.z>shore&&car.p.z<shore+2)
 assert.ok(boat.p.z<shore&&boat.p.z>shore-3)
 assert.equal(car.barrier,'Shoreline')
 assert.equal(boat.barrier,'Shoreline')
})

test('Ocean contacts follow the displaced triangles and wind increases the swell',()=>{
 const g=new T.PlaneGeometry(21,27,6,6)
 g.rotateX(-Math.PI/2)
 const wave=(x:number,z:number,t:number,wind:number)=>seaSwell(x,z,Math.hypot(x,z),t,wind)
 let time=0
 const height=groundHeight(g,undefined,(x,z,y)=>y+wave(x,z,time,.83))
 const pos=g.attributes.position
 let calm=0,rough=0
 for(let i=0;i<32;i++){
  time=i*.145
  for(let k=0;k<pos.count;k++){
   const x=pos.getX(k),z=pos.getZ(k)
   const y=wave(x,z,time,.83)
   assert.ok(Math.abs(y-height(x,z))<1e-6)
   calm+=Math.abs(wave(x,z,time,0))
   rough+=Math.abs(wave(x,z,time,1))
  }
  const y=(wave(0,0,time,.83)+wave(3.5,0,time,.83)+wave(0,4.5,time,.83))/3
  assert.ok(Math.abs(height(3.5/3,1.5)-y)<1e-6)
 }
 assert.ok(rough>2*calm)
 assert.equal(wave(1762,0,time,1),0)
 g.dispose()
})

test('Hydrostatic readings use fluid density and local gravity, with no fabricated Europan seabed',()=>{
 const sea=new WaterColumn('earth',9.81,()=>true)
 const ice=new WaterColumn('europa',1.31,()=>false)
 const lake=new WaterColumn('titan',1.35,(_,z)=>z<0)
 assert.ok(Math.abs(sea.pressure(10)-1.005525)<.00001)
 assert.ok(lake.pressure(100)>.65&&lake.pressure(100)<.7)
 assert.equal(ice.bed(0,0),-Infinity)
 assert.equal(ice.pressure(0),0)
 assert.ok(ice.roof(12,5)<0&&ice.roof(12,5)!==ice.roof(12,30))
 assert.ok(lake.bed(0,-100)<lake.bed(0,-10))
 const env=site()
 env.terrain.body='titan';env.terrain.liquidAt=()=>true
 const sub=new RideMotion('sub',env,v(16,0,0))
 sub.tick(70,{...forward,forward:0,vertical:-1})
 assert.ok(sub.p.y>sub.water!.bed(16,0))
 assert.equal(sub.barrier,'Seabed')
 sub.tick(80,{...forward,forward:0,vertical:1})
 assert.ok(sub.p.y<0&&sub.p.y>-2)
 assert.equal(sub.barrier,'Surface')
})

test('Helium cells get larger in thinner air and the pilot can hold altitude',()=>{
 assert.ok(cellRadius('mars',.017)>cellRadius('earth',1.18)*1.8)
 assert.ok(cellRadius('earth',1.18)>cellRadius('venus',65))
 const state=new RideMotion('balloon',site(),v(31,0,0))
 state.tick(6,{...forward,forward:0,vertical:1});state.tick(6,stop)
 assert.ok(state.height>8)
 const y=state.p.y
 state.tick(4,stop)
 assert.ok(Math.abs(state.p.y-y)<.01)
})

test('A guided ice survey steers through all three stations from each edge of the range',()=>{
 const f=new Flight('moon','pl01'),look=new Look(),cam=new T.PerspectiveCamera()
 const coast={...forward,forward:0,boost:false}
 for(const [x,z] of [[10,-1.7],[212,88],[-223,65],[0,229],[0,-244]]){
  assert.ok(placeSite(f,x>0?'europa':'enceladus'))
  f.paused=false
  const p=v(x,1.67,z),origin=p.clone(),group=new T.Group()
  const g={...site().terrain,body:f.d.id,sites:[],group,observer:p,range:250,chartRange:250,shift:()=>false} as unknown as Surface
  const rider=new SurfaceVehicle(g,f)
  assert.ok(rider.deploy('fissure',p))
  const channel=g.driver!.water!.channel!
  const dt=x<0?1/60:.137
  for(let t=0;t<42;t+=dt){
   rider.drive(dt,coast,look)
   assert.ok(!g.driver!.barrier,g.driver!.barrier)
   assert.ok(rider.distance<248)
   rider.camera(cam)
   assert.ok(cam.position.y<g.driver!.water!.roof(cam.position.x,cam.position.z))
  }
  assert.ok(channel.automatic&&channel.complete)
  assert.equal(channel.count,3)
  assert.match(rider.info,/complete/)
  assert.ok(rider.speed<.01)
  rider.drive(.5,{...forward,right:1},look)
  assert.ok(!channel.automatic&&rider.speed>.1)
  rider.exit(p)
  assert.deepEqual(p,origin)
 }
})

test('Deploy, pause, operate, dock and release every survey vehicle with desktop and portrait cameras',()=>{
 const f=new Flight('moon','pl01'),look=new Look(),cam=new T.PerspectiveCamera()
 for(const [place,id] of [['europa','probe'],['mars','rover'],['earth','balloon'],['mare','boat'],['mare','sub'],['enceladus','probe'],['europa','fissure']]){
  assert.ok(placeSite(f,place))
  const p=launch.clone(),group=new T.Group()
  const g={...site().terrain,body:f.d.id,liquidAt:()=>place==='mare',sites:[],group,observer:p,range:250,chartRange:250,shift:()=>false} as unknown as Surface
  const rider=new SurfaceVehicle(g,f)
  assert.ok(!rider.deploy('missing',p))
  assert.ok(rider.deploy(id,p),id)
  assert.ok(!rider.deploy(id,p))
  assert.equal(!!g.submerged,id==='probe'||id==='sub'||id==='fissure')
  const anchor=p.clone()
  look.set(-.31,-.34)
  f.paused=true;rider.drive(.5,forward,look)
  assert.deepEqual(p,anchor)
  f.paused=false
  for(let j=0;j<20;j++)rider.drive(.24,forward,look)
  if(id==='fissure')assert.match(rider.info,/Manual/)
  assert.ok(p.distanceTo(anchor)>1,id)
  for(const aspect of [16/9,390/844]){
   cam.aspect=aspect;rider.camera(cam)
   assert.ok(cam.position.toArray().every(Number.isFinite))
   assert.ok(Math.abs(cam.quaternion.length()-1)<.00001)
  }
  assert.ok(rider.info.length>4)
  rider.exit(p)
  assert.equal(g.submerged,undefined)
  assert.equal(group.children.length,0)
  assert.equal(rider.active,false)
  assert.ok(Number.isFinite(p.y))
 }
})
