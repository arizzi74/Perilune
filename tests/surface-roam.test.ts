import test from 'node:test'
import assert from 'node:assert/strict'
import {MeshStandardMaterial,ShaderMaterial} from 'three'
import {Flight} from '../src/sim/flight'
import {v,TAU} from '../src/sim/math'
import {B} from '../src/sim/world'
import {placeSite} from '../src/expedition/sites'
import {PortFlight} from '../src/imperium/approach'
import {districts} from '../src/imperium/districts'
import {PortTerrain} from '../src/view/imperium/terrain-grid'
import {portSurface,registerPortSurface} from '../src/expedition/surface/port-terrain'
import {PortSurvey} from '../src/expedition/surface/port-survey'
import {Field} from '../src/expedition/surface/field'
import {RideMotion} from '../src/expedition/surface/mobility'
import {eyeHeight,Suit,surfaceRange} from '../src/expedition/eva/motion'
import {Waypoint} from '../src/expedition/eva/waypoint'
import {inAxes,observerView,Traverse} from '../src/expedition/surface/traverse'
import {RangeTerrain} from '../src/expedition/surface/range-terrain'
import {Scatter} from '../src/expedition/surface/scatter'
import {patchSampler} from '../src/view/ground-profile'
import {WaterColumn} from '../src/expedition/surface/hydrography'

// Ephemeris body axes use the north pole as Y, with positive longitude towards Z.
const axes={x:v(1),y:v(0,1),z:v(0,0,-1)}
const window={x:0,z:0,radius:420,release:300}

test('Walking and roving on open ground pass the old fence, with the original ship protected on return',()=>{
 const field=new Field()
 const p=v(0,eyeHeight,10)
 const floor={height:()=>0,collide:field.resolve.bind(field),centre:v(),gravity:9.81,range:surfaceRange(B.moon.r),water:false}
 assert.ok(floor.range>20000)
 const suit=new Suit()
 suit.reset(p,p,'pl01',true)
 const direction=v(0,0,1)
 for(let i=0;i<260;i++)suit.surface(.5,{direction,up:0,boost:true,brake:false},floor,'pl01')
 assert.ok(suit.p.z>555)
 const rover=new RideMotion('rover',{center:v(),shipRadius:8,gravity:9.81,density:1,range:Infinity,
  terrain:{body:'moon',storm:0,surfaceHeight:floor.height,liquidAt:()=>false,resolveWalker:floor.collide}},suit.p)
 const gas={forward:1,right:0,vertical:0,boost:true,brake:false}
 rover.realign(Math.PI)
 for(let i=0;i<200;i++)rover.tick(.5,gas)
 assert.ok(rover.distance>1900)
 assert.equal(rover.barrier,'')
 rover.realign(0)
 for(let i=0;i<340;i++)rover.tick(.5,gas)
 assert.ok(rover.distance>=9.4&&rover.distance<9.5)
 assert.equal(rover.barrier,'Lander')
})

test('Traverse passes both poles and the antipode and recovers the original frame and route marker',()=>{
 const body={...B.moon,r:1000,b:1000}
 const frame=new Traverse(body,axes,body.r,{x:0,z:0,radius:91,release:64})
 const pin=new Waypoint(),home=v(),p=v(),dir=v(0,0,-1)
 pin.save(frame,p)
 let changes=0,furthest=0
 for(let i=0;i<1000;i++){
  const n=frame.direction(p),next=(i+1)*TAU/1000
  const destination=v(0,Math.cos(next),-Math.sin(next)).applyQuaternion(frame.inverse)
  p.copy(destination.multiplyScalar(body.r));p.y-=frame.base
  if(frame.recenter(p)){
   changes++
   frame.velocity(dir)
   assert.ok(p.length()<100)
   assert.ok(Math.abs(frame.axes.x.dot(frame.axes.y))<1e-10)
   assert.ok(Math.abs(frame.axes.x.length()-1)<1e-10)
  }
  assert.ok(Math.abs(n.angleTo(frame.direction(p))-TAU/1000)<1e-11)
  const goal=frame.fromLanding(home).setY(p.y)
  const distance=goal.distanceTo(p)
  furthest=Math.max(furthest,distance)
  const marker=pin.location(frame,p,()=>0)!
  assert.ok(Number.isFinite(marker.length()))
  if(i<494&&i>19)assert.ok(goal.clone().sub(p).z>0)
  if(i>506&&i<985)assert.ok(goal.clone().sub(p).z<0)
 }
 assert.ok(changes>130)
 assert.ok(furthest>3100)
 assert.equal(frame.away,false)
 assert.ok(p.length()<1e-6)
 assert.ok(frame.rotation.angleTo(new Traverse(body,axes,body.r,window).rotation)<1e-8)
})

test('Changing the ground observer updates the local sky and leaves the parked flight untouched',()=>{
 const f=new Flight('moon','pl01')
 assert.ok(placeSite(f,'mars'))
 const p=f.s.p.clone(),velocity=f.s.u.clone(),primary=f.d.id
 const frame=new Traverse(f.d.b,axes,f.d.b.b,window)
 const pilot=v(25000,180,-350)
 assert.ok(frame.recenter(pilot))
 const {observer,orientation,origin}=observerView(f,frame,pilot)
 assert.notEqual(observer,f)
 assert.notEqual(observer.s,f.s)
 assert.notEqual(observer.d,f.d)
 assert.equal(observer.d.id,primary)
 assert.ok(origin.add(pilot.clone().applyQuaternion(orientation)).length()<1e-6)
 assert.ok(observer.s.p.distanceTo(p)>1000)
 assert.ok(f.s.p.equals(p)&&f.s.u.equals(velocity))
 assert.equal(f.s.onGround,true)
})

test('Remote terrain keeps one contact mesh and stable body-relative rock cells during recentering',()=>{
 const body=B.moon,frame=new Traverse(body,axes,body.r,window)
 const material=new MeshStandardMaterial(),terrain=new RangeTerrain(body.r,true,material)
 const buffer=terrain.mesh.geometry.getAttribute('position').array
 const field=new Field(),stones=new Scatter(frame,true)
 const p=v(847,-6,862)
 const sample=(x:number,z:number)=>terrain.height(x,z)
 for(let i=0;i<3;i++){
  assert.ok(frame.recenter(p))
  terrain.rebuild(frame)
  assert.equal(terrain.mesh.geometry.getAttribute('position').array,buffer)
  assert.ok(buffer.every(Number.isFinite))
  const live=patchSampler(body.id,frame.axes)
  for(const [x,z] of [[0,0],[4,32],[-64,100],[-116,-84]]){
   const expected=live(x,z).height
   assert.ok(Math.abs(terrain.height(x,z)-expected)<.01)
  }
  p.y=terrain.height(p.x,p.z)+1.5
  stones.reset();stones.update(p,field,sample,()=>false)
  const placements=stones.mesh.instanceMatrix.array.slice(0,stones.mesh.count*16)
  assert.ok(stones.mesh.count>75)
  assert.ok(placements.every(Number.isFinite))
  stones.reset();stones.update(p,field,sample,()=>false)
  assert.deepEqual(stones.mesh.instanceMatrix.array.slice(0,stones.mesh.count*16),placements)
  assert.ok(Math.abs(inAxes(frame.direction(p),frame.home).length()-1)<1e-10)
  p.x+=120
 }
 stones.dispose();terrain.dispose();material.dispose()
})

test('Long-distance walking paths query nearby obstacles and lead back from a remote district',()=>{
 const field=new Field(),center=v(),from=v(12485,0,250),to=v(9,0,250)
 field.building(12455,250,10,26,.17)
 field.block(12120,250,7)
 for(let i=0;i<5000;i++)field.block(i*10,3200,2)
 let steps=0
 for(;steps<15000&&from.distanceTo(to)>2;steps++){
  const point=field.path.waypoint(from,to,1,center,8,Infinity,()=>0)
  const wish=point.clone().sub(from).setY(0).clampLength(0,1)
  from.add(wish);field.resolve(from,.35)
 }
 assert.ok(steps>12450&&steps<12600)
 assert.ok(from.distanceTo(to)<=2)
})

test('A long running stride can pass a waypoint without oscillating across it',()=>{
 const field=new Field(),from=v(),target=v(1200,0,0),ship=v(0,0,190)
 // Half a second of running is longer than the entire waypoint diameter.
 for(let i=0;i<580&&from.distanceTo(target)>2.8;i++){
  const next=field.path.waypoint(from,target,1.9,ship,8,Infinity,()=>0)
  assert.ok(next.x>from.x,'Reversing at '+from.x)
  from.x+=2.15
 }
 assert.ok(from.distanceTo(target)<2.8)
})

test('Imperial walkers contact the rendered triangles and cross multiple pad meridians',()=>{
 const port=new PortFlight('arrakis'),material=new ShaderMaterial()
 const terrain=new PortTerrain(port.world,true,material)
 registerPortSurface(port,terrain)
 for(const tile of terrain.tiles){
  const pos=tile.geometry.getAttribute('position'),index=tile.geometry.index!
  const k=Math.floor(index.count/6)*3
  const a=v().fromBufferAttribute(pos,index.getX(k))
  const b=v().fromBufferAttribute(pos,index.getX(k+1))
  const c=v().fromBufferAttribute(pos,index.getX(k+2))
  const m=a.add(b).add(c).divideScalar(3)
  const y=portSurface(port,m.x,m.z)-(m.x*m.x+m.z*m.z)/(2*port.r)
  assert.ok(Math.abs(y-m.y)<.001,'Ground contact at '+m.x+', '+m.z)
 }
 port.landed=true
 port.p.set(0,2,0)
 const pad=new PortSurvey(port,'ixian',new Field())
 assert.equal(pad.crossings.length,2)
 for(const {x} of districts)assert.ok(Math.abs(pad.height(x,0)+x*x/(2*port.r))<1e-8)
 const field=new Field()
 port.p.set(2480,32,-2300)
 const site=new PortSurvey(port,'ornithopter',field)
 assert.ok(site.offPad)
 assert.equal(field.sites.length,0)
 assert.equal(site.crossings.length,3)
 assert.equal(site.thumperAction(v()),undefined)
 terrain.dispose()
})

test('Methane bathymetry follows a distant launch and samples the actual shoreline locally',()=>{
 const wet=(x:number,z:number)=>x>=2000&&z<800
 const water=new WaterColumn('titan',1.35,wet,2150,70)
 assert.ok(water.bed(2001,50)>-8)
 assert.ok(water.bed(2210,50)<-52)
 water.center(7600,720)
 assert.ok(water.bed(7650,798)>-8)
 assert.ok(water.bed(7620,615)<-50)
})
