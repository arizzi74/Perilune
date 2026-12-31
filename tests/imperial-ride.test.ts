import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {Flight} from '../src/sim/flight'
import {duneVehicles} from '../src/sim/vehicles'
import {v} from '../src/sim/math'
import {VerniiLift,liftDuration} from '../src/imperium/lift'
import {worldOf} from '../src/imperium/orbits'
import {siteEye,stageVernii} from '../src/imperium/approach'
import {imperialCamera} from '../src/imperium/camera'
import {Site} from '../src/view/imperium/site'
import {createServer} from 'vite'
import {Rig} from '../src/view/rig'

test('Freight lift cameras stay inside the moving cylinder and clear the pressure gate',()=>{
 for(const id of duneVehicles){
  const f=new Flight('earth',id)
  stageVernii(f,id)
  const p=f.port!
  const lenses=[320/660,16/9].flatMap(aspect=>['chase','orbit','pilot','flyby'].map(mode=>{
   const rig=new Rig()
   rig.camera.aspect=aspect
   rig.change(mode==='chase'?'chase':mode==='pilot'?'cockpit':'orbit')
   rig.trackingApproach=mode==='flyby'
   return rig
  }))
  for(let n=0;n<324&&p.lift;n++){
   if(n===161)assert.ok(p.useLift())
   const where=f.s.p.clone(),velocity=f.s.u.clone(),fuel=f.s.prop
   for(const rig of lenses){
    if(n===121||n===231){
     rig.zoom=n===121?3:.61
     rig.pitch=n===121?1.27:-.46
     rig.yaw=n===121?-2.8:.66
    }
    const c=rig.camera
    assert.ok(imperialCamera(rig,f,.25))
    const eye=siteEye(f.s,c.position,p.frame,p.r)
    const deck=eye.y+p.depth
    assert.ok(Math.hypot(eye.x,eye.z)<102,id+' outside shaft at step '+n+' '+eye.toArray())
    assert.ok(deck>1.3,id+' beneath deck')
    if(p.depth>132)assert.ok(eye.y< -14,id+' intersects pressure gate')
    assert.ok(Number.isFinite(c.fov+c.quaternion.w+c.position.length()+c.near+c.far))
    if(!rig.first)assert.ok(c.position.length()>.62*f.s.spec.length,id+' inside hull')
   }
   assert.deepEqual(f.s.p,where)
   assert.deepEqual(f.s.u,velocity)
   assert.equal(f.s.prop,fuel)
   if(n<322&&p.lift)f.advance(.25)
  }
  assert.equal(p.lift,undefined)
 }
})

test('Surface and city use one moving deck and release every resource on departure',async t=>{
 const vite=await createServer({optimizeDeps:{noDiscovery:true},server:{middlewareMode:true,hmr:false},appType:'custom'})
 t.after(()=>vite.close())
 const {FreightDeck}=await vite.ssrLoadModule('/src/view/imperium/freight.ts') as typeof import('../src/view/imperium/freight')
 const outside=new Site(worldOf('ix'))
 const noise=new T.DataTexture(),solar=v(.44,.8,.42).normalize()
 const moving=new FreightDeck(outside,noise,solar)
 const eyes=v(23,18,56)
 const ride=new VerniiLift()
 const geometries=new Set<T.BufferGeometry>()
 let released=0
 try{
  moving.update(undefined,0,eyes,false,1)
  assert.equal(moving.hall,undefined)
  const deck=moving.group.getObjectByName('Freight cradle')!
  assert.ok(deck)
  moving.update(ride,0,eyes,false,1)
  assert.equal(moving.rail.visible,false)
  for(const time of [2,22,liftDuration]){
   ride.step(time)
   moving.update(ride,time,eyes,false,1)
   const hall=moving.group.getObjectByName('Vernii · machine works')!
   assert.equal(moving.group.getObjectByName('Freight cradle'),deck)
   assert.ok(moving.rail.visible)
   assert.equal(moving.pad.position.y,-ride.depth)
   assert.equal(hall.visible,ride.depth>184)
   moving.group.updateMatrixWorld(true)
  }
  assert.equal(ride.bottom,true)
  const tongue=moving.group.getObjectByName('Docking tongues')!
  assert.equal(tongue.getWorldPosition(v()).y,-960)
  moving.group.traverse(o=>{
   if(!(o instanceof T.Mesh))return
   if(geometries.has(o.geometry))return
   assert.ok(o.matrixWorld.elements.every(Number.isFinite))
   geometries.add(o.geometry)
   o.geometry.addEventListener('dispose',()=>released++)
  })
  assert.ok(geometries.size>20)
 }finally{
  moving.dispose()
  outside.dispose()
  noise.dispose()
 }
 assert.equal(released,geometries.size)
})
