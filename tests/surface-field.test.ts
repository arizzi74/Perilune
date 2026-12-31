import test from 'node:test'
import assert from 'node:assert/strict'
import {Group,PlaneGeometry,Texture} from 'three'
import {Flight} from '../src/sim/flight'
import {AirSweep} from '../src/view/weather-clock'
import {seeded,v,RAD} from '../src/sim/math'
import {Field,SurfaceWeather} from '../src/expedition/surface/field'
import {Batch,type Layout} from '../src/expedition/surface/batch'
import {Imprints} from '../src/expedition/surface/tracks'
import {RideMotion} from '../src/expedition/surface/mobility'
import {nearby,horizon} from '../src/expedition/surface/landmarks'
import {sites} from '../src/expedition/sites'
import {fissures} from '../src/expedition/surface/geology'
import {terrainNormals} from '../src/expedition/surface/normals'
import {SurfaceScene} from '../src/expedition/surface/scene'

test('Cloud filtering follows the distance crossed per frame, holds on pause and resets for a new flight',()=>{
 const f=new Flight('jupiter-storm'),sweep=new AirSweep(),reduced=new AirSweep()
 const base=sweep.update(f,1)
 assert.ok(base>0&&base<.01)
 assert.ok(reduced.update(f,1,true)>base)
 f.actualRate=500
 assert.equal(sweep.update(f,1),base,'two draws of the same instant are identical')
 for(let i=0;i<36;i++){f.clock+=1/30;sweep.update(f,1)}
 const width=sweep.value
 assert.ok(width>base*900&&width<base*1001)
 f.paused=true;f.actualRate=1
 assert.equal(sweep.update(f,1),width)
 f.advance(.35)
 assert.equal(sweep.update(f,1),width)
 f.reset('jupiter-storm')
 assert.equal(sweep.update(f,2),base/2)
})

test('Terrain shading filters an anisotropic strip without changing the radar triangles',()=>{
 const grid=new PlaneGeometry(1,1,16,16)
 grid.rotateX(-Math.PI/2)
 const p=grid.attributes.position,n=grid.attributes.normal
 const axis=(u:number)=>3*u+200*u**5
 for(let i=0;i<p.count;i++){
  const x=axis(2*p.getX(i)),z=axis(2*p.getZ(i))
  p.setXYZ(i,x,.146*x-.057*z,z)
 }
 const before=p.array.slice()
 terrainNormals(grid)
 const expected=v(-.146,1,.057).normalize()
 const error=(index:number)=>v().fromBufferAttribute(n,index).distanceTo(expected)
 for(let i=0;i<n.count;i++)assert.ok(error(i)<.00001)
 assert.deepEqual(p.array,before)
 for(let j=0;j<17;j++){
  for(const sign of [-1,1]){
   const i=j*17+8+sign
   p.setY(i,p.getY(i)+sign*.34)
  }
 }
 terrainNormals(grid)
 assert.ok(error(16*17+8)<.00001,'subpixel slopes filtered along the cardinal bearing')
 assert.ok(error(8*17+8)>.4,'foreground detail retained')
 grid.dispose()
})

test('Slowing after a fast approach enables the survey and local haze respects the night side',()=>{
 const scene=new SurfaceScene(new Texture(),new Field(),new SurfaceWeather())
 const terrain={group:new Group(),localAnchor:v(),localN:v(1),localE:v(0,0,1),localS:v(0,-1),
  water:false,body:'earth' as const,level:1}
 const d={id:'earth',horizontal:317,water:false,height:269}
 const light=v(0,-1)
 const f={d,e:{sunDir:()=>light}} as unknown as Flight
 scene.rebuild(f,terrain,()=>42,true,new Texture())
 assert.equal(scene.needsSurvey(f),false)
 scene.update(f,terrain)
 assert.equal(scene.lights.grFade.value,0)
 assert.ok(scene.lights.grHaze.value.b<.06)
 d.horizontal=71
 light.y=1
 assert.equal(scene.needsSurvey(f),true)
 scene.update(f,terrain)
 assert.equal(scene.lights.grFade.value,1)
 assert.ok(scene.lights.grHaze.value.b>.76)
})

test('Surface weather animates on the flight clock, respects no flash, and resets at a new site',()=>{
 const w=new SurfaceWeather()
 const run=(time:number)=>w.update('earth',true,false,time,1)
 run(0)
 w.cycle();w.cycle();w.cycle()
 run(3.54)
 assert.equal(w.label,'Tornado')
 assert.ok(w.rain>.9&&w.whirl>.9&&w.flash>.65)
 const before=[w.time,w.flash,w.rain,w.whirl]
 run(3.54)
 assert.deepEqual([w.time,w.flash,w.rain,w.whirl],before)
 w.lightning=false
 run(3.54);assert.equal(w.flash,0)
 w.update('earth',true,true,4,1)
 assert.equal(w.label,'Ocean swell')
 assert.equal(w.time,0)
 w.cycle();w.cycle();w.cycle()
 w.update('earth',true,true,8,1)
 assert.equal(w.label,'Waterspout')
 assert.ok(w.whirl>.95)
 w.update('earth',false,true,8.1,1)
 assert.equal(w.label,'')
 assert.equal(w.flash,0)
 w.update('earth',true,true,8.2,2)
 assert.equal(w.whirl,0)
 w.update('titan',true,false,0,3)
 assert.equal(w.label,'Methane rain')
 assert.ok(w.rain>0&&w.rain<.6)
 w.update('moon',true,false,0,4)
 assert.equal(w.label,'')
 assert.equal(w.rain,0)
})

test('Surface markers use terrain height and jets originate on the Enceladus fractures',()=>{
 for(const id of ['enceladus','europa'] as const)for(const small of [true,false]){
  const field=new Field()
  const land:Layout={id,small,level:0,field,water:false,rand:seeded(71),
   x:0,z:0,bearing:1.04,latitude:-1.17,radius:250000,jets:[],rock:new Batch(),
   height:(x,z)=>15+x*.025-z*.023}
  fissures(land)
  assert.equal(field.sites.length,3)
  for(const s of field.sites)assert.equal(s.y,land.height(s.x,s.z))
  assert.equal(land.jets.length,id==='enceladus'?10:0)
  for(const j of land.jets){
   assert.ok(Math.abs(j.y-land.height(j.x,j.z))<.2)
   assert.ok(j.altitude>50)
  }
  assert.ok(land.rock.count>15000&&land.rock.count<150000)
 }
})

test('The guide detours around structure footprints and landing gear and leaves the path immutable',()=>{
 const field=new Field()
 field.block(0,12,5);field.block(0,-12,5)
 const p=v(14,1.67,0),to=v(-14,1.67,0),centre=v()
 const step=()=>field.path.waypoint(p,to,.75,centre,7.54,57,()=>0)
 const a=step(),b=a.clone()
 a.setScalar(0)
 assert.deepEqual(step(),b)
 for(let i=0;i<320&&p.distanceTo(to)>.8;i++){
  const q=step()
  p.add(q.sub(p).clampLength(0,.35))
  assert.ok(Math.hypot(p.x,p.z)>7.1)
  for(const z of [-12,12])assert.ok(Math.hypot(p.x,p.z-z)>5.27)
 }
 assert.ok(p.distanceTo(to)<.81)
 p.set(0,2,12)
 field.resolve(p,.45)
 assert.ok(p.x>5.4)
 field.clear()
 p.set(0,2,12)
 field.resolve(p,.45)
 assert.deepEqual(p,v(0,2,12))
})

test('Tracks are anchored to the patch, survive dismounts, skip liquid and reset in a new flight',()=>{
 const p=v(14,1.67,-4)
 const g={body:'moon' as const,observer:p,surfaceHeight:()=>0,liquidAt:()=>false,resolveWalker:()=>{},storm:0}
 const marks=new Imprints(g,52)
 marks.update(0,1,true,0,0)
 p.z-=1.4
 marks.update(1,1,true,0,0)
 assert.equal(marks.count,2)
 p.y+=1;p.z-=2
 marks.update(2,1,true,0,0)
 assert.equal(marks.count,2)
 p.y-=1
 const state=new RideMotion('rover',{terrain:g,gravity:1.62,range:250,shipRadius:7.54,density:0,center:v()},p)
 marks.update(3,1,true,0,0,state)
 state.tick(2,{right:0,forward:1,vertical:0,boost:true,brake:false})
 marks.update(5,1,true,0,0,state)
 const n=marks.count
 assert.ok(n>6)
 marks.update(8,1,true,0,0)
 assert.equal(marks.count,n)
 for(let i=0;i<70;i++){
  p.x+=.85
  marks.update(9+i,1,true,0,0)
 }
 assert.equal(marks.count,52)
 marks.update(0,2,true,0,0)
 assert.equal(marks.count,0)
 g.liquidAt=()=>true
 p.x+=2
 marks.update(1,2,true,0,0)
 assert.equal(marks.count,0)
})

test('Regional landforms are discoverable from their coordinates and stay outside the walking radius',()=>{
 for(const a of sites){
  const u=a.lat*RAD,w=a.lon*RAD
  const n=v(Math.cos(u)*Math.cos(w),Math.sin(u),Math.cos(u)*Math.sin(w))
  const id=nearby(a.world,n)
  assert.equal(id,['alps','city','canyon','olympus','volcano'].includes(a.id)?a.id:'plain')
  if(id==='plain'||id==='city')continue
  const field=new Field(),rock=new Batch()
  horizon({landmark:id,id:a.world,level:0,small:true,water:false,field,height:()=>0,
   rand:seeded(10),x:0,z:0,bearing:1,latitude:u,radius:3500000,jets:[],rock})
  const g=rock.geometry(),p=g.attributes.position
  assert.ok(p.count>2000&&p.count<65000)
  for(let i=0;i<p.count;i++){
   assert.ok(Number.isFinite(p.getY(i)))
   assert.ok(Math.hypot(p.getX(i),p.getZ(i))>260)
  }
  g.dispose()
 }
})
