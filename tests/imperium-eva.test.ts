import test from 'node:test'
import assert from 'node:assert/strict'
import {Group,InstancedMesh,Mesh} from 'three'
import {Flight} from '../src/sim/flight'
import {TAU,v} from '../src/sim/math'
import {shipExclusion} from '../src/sim/imperial-hulls'
import {duneVehicles,vehicles} from '../src/sim/vehicles'
import {PortFlight,siteEye,stagePort} from '../src/imperium/approach'
import {liftDuration,shaftDepth} from '../src/imperium/lift'
import {districts} from '../src/imperium/districts'
import {imperialIds} from '../src/imperium/orbits'
import {padRadius,groundHeight,riverZ} from '../src/imperium/terrain'
import {Field} from '../src/expedition/surface/field'
import {PortSurvey} from '../src/expedition/surface/port-survey'
import {surveyKit} from '../src/expedition/surface/survey-kit'
import {Suit,eyeHeight} from '../src/expedition/eva/motion'
import {RideMotion} from '../src/expedition/surface/mobility'

test('Lift, sample, rangefinder and beacon stay clear of all three Imperial hulls, including manual landings',()=>{
 for(const id of imperialIds)for(const ship of duneVehicles){
  const port=new PortFlight(id)
  const {length,beam}=vehicles[ship],limit=shipExclusion(ship)
  const field=new Field()
  for(let i=0;i<17;i++){
   const distance=i===0?0:padRadius-Math.max(length*.54,beam*.5)-2.01
   const x=port.p.x=distance*Math.sin(i*TAU/16),z=port.p.z=distance*Math.cos(i*TAU/16)
   const pad=new PortSurvey(port,ship,field)
   assert.equal(field.sites.length,3)
   assert.ok(Math.hypot(x+pad.liftSide*(limit+1.4),z)<padRadius-1)
   for(const target of field.sites){
    const fromShip=Math.hypot(target.x-x,target.z-z)
    assert.ok(fromShip>limit+2&&fromShip<246,id+' '+ship+' '+target.id)
    if(pad.platform||target.id!=='beacon')assert.ok(Math.hypot(target.x,target.z)<padRadius-1)
   }
  }
 }
})

test('All Arrakis pads keep the helmet in the rendered tangent as time advances',()=>{
 const f=new Flight(),group=new Group()
 for(const district of districts){
  stagePort(f,'arrakis','ixian','day',district.id)
  const p=f.port!
  p.p.set(district.x+27,f.s.spec.gearHeight,-4)
  p.landed=true
  p.write(f.s,f.e)
  const pad=new PortSurvey(p,'ixian',new Field())
  for(const time of [0,1e3,1e4]){
   f.e.at(time);p.write(f.s,f.e)
   pad.align(group,f.s.p)
   const helmet=v(22,eyeHeight,48).applyQuaternion(group.quaternion).add(group.position)
   const actual=siteEye(f.s,helmet,p.frame,p.r)
   const expected=v(22,eyeHeight,48).applyAxisAngle(v(0,0,1),-district.x/p.r)
   expected.add(v(district.x,-(district.x**2)/(2*p.r),0))
   assert.ok(actual.distanceTo(expected)<1e-6)
   const x=202,z=-49
   const terrain=groundHeight(district.x+x,z,p.world)-(x*x+z*z)/(2*p.r)
   assert.equal(pad.height(x,z),terrain)
   p.heightAt=(a,b)=>a===x+district.x&&b===z?47:-Infinity
   assert.equal(pad.height(x,z),47)
   p.heightAt=undefined
  }
 }
})

test('Wet and cloud platforms constrain the walker to the deck and solid worlds allow return over the skirt',()=>{
 for(const id of ['caladan','enfeil','ven'] as const){
  const pad=new PortSurvey(new PortFlight(id),'lighter',new Field())
  assert.ok(pad.platform)
  const p=v(86,1.67,-92)
  pad.resolve(p,.4)
  assert.ok(Math.hypot(p.x,p.z)<padRadius)
  assert.equal(pad.height(p.x,p.z),0)
 }
 const p=new PortFlight('ix')
 const pad=new PortSurvey(p,'ixian',new Field())
 assert.ok(!pad.platform)
 assert.equal(pad.height(12,10),0)
 for(let i=105;i<122;i++)assert.ok(Math.abs(pad.height(i+1,0)-pad.height(i,0))<.24)
})

test('Vernii keeps the survey kit and the helmet on the moving pad and switches surveys at depth',async()=>{
 const f=new Flight(),field=new Field(),group=new Group()
 stagePort(f,'ix','ixian')
 const port=f.port!
 port.landed=true
 port.p.set(0,vehicles.ixian.gearHeight,0)
 port.write(f.s,f.e)
 const surface=new PortSurvey(port,'ixian',field)
 assert.ok(!surface.platform&&surface.matches(port,'ixian'))
 assert.ok(port.useLift())
 for(const depth of [0,shaftDepth/2,shaftDepth]){
  port.advance(f,depth?liftDuration/2:0)
  surface.align(group,f.s.p)
  const helmet=v(3,eyeHeight,-10).applyQuaternion(group.quaternion).add(group.position).add(f.s.p)
  assert.ok(helmet.distanceTo(v(3,port.r-depth+eyeHeight,-10).applyQuaternion(port.frame))<1e-6)
 }
 assert.ok(!surface.matches(port,'ixian'))
 const lower=new PortSurvey(port,'ixian',field)
 assert.ok(lower.platform&&lower.underground)
 assert.deepEqual(field.sites.map(s=>s.label),['Ixian micrometer','Vernii viewfinder','Lift depth console'])
 assert.ok(lower.lookout.x===0&&lower.lookout.z===-91)
 assert.ok(Math.hypot(lower.lamp.x,lower.lamp.z)>90)
 const test=v(lower.lamp.x,0,lower.lamp.z)
 field.resolve(test,.35)
 assert.ok(Math.hypot(test.x-lower.lamp.x,test.z-lower.lamp.z)>1)
 const kit=surveyKit(lower,padRadius+6.5)
 await kit.ready
 assert.equal(kit.group.children.length,3,'Console and optics share existing render batches')
 for(const mesh of kit.group.children){
  if(!(mesh instanceof Mesh))continue
  assert.ok(mesh.geometry.attributes.position.array.every(Number.isFinite))
 }
 kit.dispose()
 assert.ok(port.useLift())
 port.advance(f,liftDuration)
 assert.ok(!lower.matches(port,'ixian'))
})

test('Vernii walkers and rovers stay inside the rail and can reach every exhibit and return',()=>{
 for(const ship of duneVehicles){
  const port=new PortFlight('ix'),field=new Field()
  port.landed=true
  port.p.set(0,vehicles[ship].gearHeight,0)
  assert.ok(port.useLift())
  port.lift!.step(liftDuration)
  // Surface buildings must not interfere with the underground deck.
  port.heightAt=()=>500
  const pad=new PortSurvey(port,ship,field),height=pad.height.bind(pad)
  const collide=(p:ReturnType<typeof v>,r:number)=>{field.resolve(p,r);pad.resolve(p,r)}
  const centre=v(),radius=shipExclusion(ship),anchor=v(radius+1.4,eyeHeight,0)
  const suit=new Suit()
  suit.reset(anchor,anchor.clone().add(v(0,0,-1.75)),ship,true)
  const floor={height,collide,centre,gravity:10.59,range:250,water:false,roofs:true}
  const goals=field.sites.map(s=>v(s.x,s.y+1,s.z))
  for(const to of [...goals,anchor]){
   for(let i=0;i<1200&&suit.p.distanceTo(to)>3;i++){
    const waypoint=field.path.waypoint(suit.p,to,3,centre,radius,250,height,pad.blocked)
    const direction=waypoint.sub(suit.p).setY(0).normalize()
    suit.surface(.05,{direction,up:0,boost:true,brake:false},floor,ship)
    assert.ok(Math.hypot(suit.p.x,suit.p.z)<=107)
   }
   assert.ok(suit.p.distanceTo(to)<=3,ship+' stopped en route to '+to.toArray())
  }
  const env={center:centre,shipRadius:radius,gravity:10.59,density:1,range:250,canDrive:pad.driveable.bind(pad),
   terrain:{body:port.id,storm:0,surfaceHeight:height,liquidAt:()=>false,resolveWalker:collide}}
  const rover=new RideMotion('rover',env,v(-14,0,-71))
  for(let i=0;i<120;i++)rover.tick(.05,{forward:1,right:0,vertical:0,boost:true,brake:false})
  assert.ok(rover.distance>104&&rover.distance<=105)
  assert.equal(rover.p.y,0)
 }
})

test('A lighter parked near the rim cannot push a walker over the lift rail',()=>{
 const port=new PortFlight('ix')
 port.landed=true
 port.p.set(46.76,vehicles.lighter.gearHeight,0)
 assert.ok(port.useLift())
 port.lift!.step(liftDuration)
 const pad=new PortSurvey(port,'lighter',new Field()),suit=new Suit()
 const point=v(84,eyeHeight,-65)
 suit.reset(point,point,'lighter',true)
 const floor={height:pad.height.bind(pad),collide:pad.resolve.bind(pad),blocked:pad.blocked,
  centre:port.p,gravity:10.59,range:250,water:false,roofs:true}
 for(let i=0;i<420;i++){
  suit.surface(.05,{direction:v(.5,0,.85),up:0,boost:true,brake:false},floor,'lighter')
  assert.ok(Math.hypot(suit.p.x,suit.p.z)<=107)
  assert.ok(Math.hypot(suit.p.x-port.p.x,suit.p.z)>=60.68)
 }
})

test('Starda keeps guided walks, suit jets and rover wheels on dry land',()=>{
 const pad=new PortSurvey(new PortFlight('poritrin'),'ixian',new Field())
 for(const x of [-120,0,120]){
  const z=riverZ(x)
  assert.ok(pad.blocked(x,z+92))
  assert.ok(!pad.driveable(x,z+94,1.44))
  assert.ok(pad.driveable(x,z+96,1.44))
  const p=v(x,1.67,z+92)
  pad.resolve(p,.4)
  assert.ok(p.z>=z+93)
 }
})

test('Guidance routes around structures, suit jets cannot scale walls and rover wheels stay out of towers',()=>{
 const field=new Field(),port=new PortFlight('arrakis')
 port.heightAt=(x,z)=>Math.abs(x)<20&&z< -150?110:-Infinity
 const pad=new PortSurvey(port,'ornithopter',field)
 const from=v(36,.37,-180),to=v(-36,.37,-180)
 const height=pad.height.bind(pad)
 const goal=field.path.waypoint(from,to,2,v(),17,250,height,pad.blocked)
 assert.ok(goal.z> -151)
 const suit=new Suit()
 suit.reset(from,from,'ornithopter',true)
 const input={direction:v(-1),up:1,brake:false,boost:true}
 for(let i=0;i<80;i++){
  suit.surface(.1,input,{height,collide:()=>{},centre:v(),gravity:9.8,water:false,range:250,roofs:true},'ornithopter')
  assert.ok(suit.p.y<30&&suit.p.x>=20)
 }
 const env={center:v(),shipRadius:17,gravity:9.8,density:1,range:250,canDrive:pad.driveable.bind(pad),
  terrain:{body:port.id,storm:0,surfaceHeight:height,liquidAt:()=>false,resolveWalker:()=>{}}}
 const rover=new RideMotion('rover',env,v(0,-1.3,-130))
 for(let i=0;i<160;i++)rover.tick(.05,{forward:1,right:0,vertical:0,boost:true,brake:false})
 assert.ok(rover.p.z< -145&&rover.p.z>=-148)
 assert.ok(rover.p.y<1)
})

test('The specimen plinth uses the actual artifact and releases its geometry when boarded',async()=>{
 const pad=new PortSurvey(new PortFlight('ix'),'ixian',new Field())
 const kit=surveyKit(pad,padRadius+6.5)
 await kit.ready
 const model=kit.group.getObjectByName(pad.port.world.artifact)
 assert.ok(model instanceof Mesh)
 assert.ok(model.geometry.getAttribute('position').count>100)
 assert.equal(model.position.x,pad.specimen.x)
 let disposed=0
 model.geometry.addEventListener('dispose',()=>disposed++)
 model.material.addEventListener('dispose',()=>disposed++)
 kit.dispose()
 assert.equal(kit.group.children.length,0)
 assert.equal(disposed,2)
})

test('A thumper requires an explicit command by its Arrakis case and can be restarted after a crossing',()=>{
 for(const {id,x} of districts){
  const port=new PortFlight('arrakis','day',id)
  port.p.set(x,3.2,0)
  const pad=new PortSurvey(port,'ornithopter',new Field())
  const eye=v(pad.specimen.x,eyeHeight,pad.specimen.z+2.6)
  assert.ok(!pad.startThumper(eye))
  port.landed=true
  assert.ok(!pad.startThumper(v(0,eyeHeight,0)))
  assert.equal(pad.thumperAction(eye),'start')
  assert.equal(port.thumperAge,-1)
  assert.ok(pad.startThumper(eye))
  assert.equal(port.thumperSite,id)
  port.elapsed+=12
  assert.equal(pad.thumperAction(eye),'watch')
  assert.ok(!pad.startThumper(eye))
  assert.equal(port.thumperAge,12)
  port.elapsed+=12
  assert.equal(pad.thumperAction(eye),'start')
  assert.ok(pad.startThumper(eye))
 }
 const port=new PortFlight('ix')
 port.landed=true
 const pad=new PortSurvey(port,'ixian',new Field())
 assert.ok(!pad.startThumper(v(pad.specimen.x,eyeHeight,pad.specimen.z)))
})

test('The counterweight rewinds in phase, dust clears and reduced motion keeps the device still',async()=>{
 const port=new PortFlight('arrakis')
 port.p.set(0,3.2,0);port.landed=true
 const pad=new PortSurvey(port,'ornithopter',new Field())
 const kit=surveyKit(pad,padRadius+6.5)
 await kit.ready
 const eye=v(pad.specimen.x,eyeHeight,pad.specimen.z+2.6)
 const weight=kit.group.getObjectByName('Thumper counterweight')
 const dust=kit.group.getObjectByName('Thumper dust')
 assert.ok(weight instanceof Mesh&&dust instanceof InstancedMesh)
 assert.ok(!dust.visible)
 assert.ok(pad.startThumper(eye))
 port.elapsed=.25;kit.update(eye,false)
 assert.ok(dust.visible)
 const version=dust.instanceMatrix.version
 kit.update(eye,false)
 assert.equal(dust.instanceMatrix.version,version)
 port.elapsed=1;kit.update(eye,false)
 assert.ok(!dust.visible&&weight.position.length()>.2)
 const lift=weight.position.clone()
 port.elapsed=1.2;kit.update(eye,false)
 assert.ok(dust.visible&&weight.position.length()<.001)
 port.elapsed=2.2;kit.update(eye,false)
 assert.ok(weight.position.distanceTo(lift)<1e-6)
 port.elapsed=2.7;kit.update(eye,true)
 assert.ok(!dust.visible&&weight.position.length()===0)
 port.elapsed=24;kit.update(eye,false)
 assert.ok(!dust.visible&&weight.position.length()===0)
 let released=0
 dust.addEventListener('dispose',()=>released++)
 dust.material.map.addEventListener('dispose',()=>released++)
 kit.dispose()
 assert.equal(released,2)
})
