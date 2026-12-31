import test from 'node:test'
import assert from 'node:assert/strict'
import {Group,PlaneGeometry,Texture} from 'three'
import {Flight} from '../src/sim/flight'
import {v} from '../src/sim/math'
import {ensureGalaxyBody} from '../src/expedition/galaxy/install'
import {galaxyPlanets} from '../src/expedition/galaxy/registry'
import {Field,SurfaceWeather} from '../src/expedition/surface/field'
import {SurfaceScene} from '../src/expedition/surface/scene'
import {seaSwell,shorelineLimit,swellWeight,waveRate} from '../src/expedition/surface/swell'
import {groundHeight} from '../src/view/ground-height'

test('Generated survey landmarks and local weather follow the terrain and atmosphere',()=>{
 const field=new Field(),weather=new SurfaceWeather(),texture=new Texture()
 const scene=new SurfaceScene(texture,field,weather)
 for(const [id,wet,landmark,regime] of [
  ['mw4w3',true,'buoy','Ocean swell'],
  ['mw24w3',false,'serac',''],
  ['mw3r5',false,'serac',''],
  ['mw226w2',false,'scarp','Dust devils'],
  ['mw1r1',false,'outcrop',''],
  ['mw63w3',false,'strata','Fair skies'],
  ['mw4r4',false,'outcrop','']
 ] as const){
  assert.ok(ensureGalaxyBody(id))
  const f=new Flight(id)
  f.d.water=wet;f.d.horizontal=0;f.d.height=0
  const terrain={body:id,level:0,group:new Group(),localAnchor:v(f.d.b.r),localN:v(1),
   localE:v(0,0,1),localS:v(0,-1),water:false,liquidAt:(x:number)=>wet&&x<12}
  field.clear()
  weather.update(id,true,wet,2,1)
  scene.rebuild(f,terrain,x=>terrain.liquidAt(x)?0:25,true,texture)
  const target=field.sites.find(p=>p.id===landmark)
  assert.ok(target,id+' missing '+landmark)
  assert.equal(terrain.liquidAt(target.x),wet)
  assert.equal(target.y,wet?0:25)
  assert.equal(weather.label,regime,id)
  assert.ok(field.sites.every(p=>Math.hypot(p.x,p.z)<250))
  scene.update(f,terrain)
  assert.equal(scene.lights.grKind.value,regime==='Dust devils'?2:regime?1:0)
 }
})

test('Surface weather clears between generated worlds even if the analogue stays the same',()=>{
 const weather=new SurfaceWeather()
 for(const id of ['mw4w3','mw47w3'] as const)assert.ok(ensureGalaxyBody(id))
 weather.update('mw4w3',true,true,0,1)
 weather.cycle()
 weather.update('mw4w3',true,true,3,1)
 assert.ok(weather.rain>.5)
 weather.update('mw47w3',true,true,4,1)
 assert.equal(weather.label,'Ocean swell')
 assert.equal(weather.rain,0)
 assert.equal(weather.storm,0)
 assert.equal(weather.flash,0)
})

test('A mixed desert coast never places the caprock survey in the sea',()=>{
 const id='mw226w2'
 assert.ok(ensureGalaxyBody(id))
 const f=new Flight(id),field=new Field(),texture=new Texture()
 const scene=new SurfaceScene(texture,field,new SurfaceWeather())
 f.d.water=false;f.d.horizontal=0;f.d.height=0
 const terrain={body:id,level:0,group:new Group(),localAnchor:v(f.d.b.r),localN:v(1),
  localE:v(0,0,1),localS:v(0,-1),water:false,liquidAt:(x:number)=>x<0} as const
 scene.rebuild(f,terrain,x=>x<0?0:12,true,texture)
 assert.deepEqual(field.sites.map(s=>s.id),['overlook'])
 assert.ok(field.sites.every(p=>!terrain.liquidAt(p.x)))
})

test('Low-gravity waves keep a fixed shoreline while the surveyed sea rises and falls',()=>{
 const id='mw4w3'
 assert.ok(ensureGalaxyBody(id))
 const p=galaxyPlanets.get(id)!
 const rate=waveRate(p.mu/p.radius**2)
 assert.ok(rate>.68&&rate<.69)
 assert.equal(waveRate(9.80665),1)
 assert.equal(waveRate(9.80665/4),.5)
 assert.equal(swellWeight(0),1)
 assert.equal(swellWeight(shorelineLimit*.5),.5)
 assert.equal(swellWeight(shorelineLimit),0)
 const grid=new PlaneGeometry(4,4,4,4)
 grid.rotateX(-Math.PI/2)
 let t=0
 const height=groundHeight(grid,undefined,(x,z)=>Math.max(0,x)+
  swellWeight(Math.max(0,x))*seaSwell(x,z,Math.hypot(x,z),t*rate,.2))
 const initial=height(-1,1)
 t=3.1
 assert.ok(Math.abs(height(-1,1)-initial)>.05)
 assert.equal(height(1,1),1)
 assert.ok(Math.abs(height(.5,0)-.5*(height(0,0)+height(1,0)))<1e-8)
 grid.dispose()
})
