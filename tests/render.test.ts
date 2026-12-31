import test from 'node:test'
import assert from 'node:assert/strict'
import {PlaneGeometry,Mesh,Raycaster,MeshBasicMaterial,MeshStandardMaterial} from 'three'
import {groundHeight} from '../src/view/ground-height'
import {seeded,v} from '../src/sim/math'
import {Flight} from '../src/sim/flight'
import {instruments} from '../src/sim/telemetry'
import {frontierIds} from '../src/sim/world'
import {Rig} from '../src/view/rig'
import {Battlestar} from '../src/view/battlestar'

test('Close flight-pod views honor the sampling budget without reuploading both maps each frame',()=>{
 const model=new Battlestar()
 const hull=model.group.children.find(item=>item instanceof Mesh&&item.material.normalMap)
 assert.ok(hull instanceof Mesh&&hull.material instanceof MeshStandardMaterial)
 const {map,normalMap}=hull.material
 assert.ok(map&&normalMap)
 assert.equal(map.anisotropy,1)
 assert.equal(normalMap.anisotropy,1)
 model.filter(8)
 const colors=map.version,normals=normalMap.version
 assert.equal(map.anisotropy,4)
 assert.equal(normalMap.anisotropy,4)
 model.filter(4)
 assert.equal(map.version,colors)
 assert.equal(normalMap.version,normals)
 model.filter(1)
 assert.equal(map.anisotropy,1)
 assert.equal(normalMap.anisotropy,1)
 assert.equal(map.version,colors+1)
 assert.equal(normalMap.version,normals+1)
})

test('Rock contact matches the actual terrain triangles on both sides of each diagonal',()=>{
 const grid=new PlaneGeometry(1,1,16,12).rotateX(-Math.PI/2)
 const points=grid.attributes.position,random=seeded(27548)
 const stretch=(u:number)=>35*u+595*u**3+12300*u**7
 for(let i=0;i<points.count;i++){
  const x=stretch(points.getX(i)*2),z=stretch(points.getZ(i)*2)
  points.setXYZ(i,x,random()*105-70,z)
 }
 const sample=groundHeight(grid)
 const surface=new Mesh(grid,new MeshBasicMaterial())
 for(let i=0;i<450;i++){
  const x=stretch(random()*2-1),z=stretch(random()*2-1)
  const ray=new Raycaster(v(x,200,z),v(0,-1,0))
  const hits=ray.intersectObject(surface)
  assert.ok(hits.length)
  assert.ok(Math.abs(sample(x,z)-hits[0].point.y)<1e-6)
 }
 surface.material.dispose();grid.dispose()
})

test('A portal changes the chase view only at the crossing for all three Gargantua planets',()=>{
 for(const aspect of [390/844,16/9]){
  for(const mode of ['warp','land'] as const){
   for(const [i,id] of frontierIds.entries()){
    const f=new Flight(frontierIds[(i+1)%frontierIds.length])
    const rig=new Rig()
    rig.camera.aspect=aspect
    rig.update(f,1)
    const before=rig.camera.clone()
    f.navigate(mode,id)
    assert.ok(f.jump)
    rig.update(f,1/60)
    assert.equal(rig.camera.fov,before.fov)
    assert.ok(rig.camera.position.distanceTo(before.position)<.001)
    const expected=new Rig()
    expected.camera.aspect=aspect
    expected.update(new Flight(id),1)
    for(let n=0;f.jump&&n<220;n++){
     f.advance(1/60)
     rig.update(f,1/60)
     if(f.d.id!==id)continue
     // Allow for coasting in the new orbit during the fade.
     assert.equal(rig.camera.fov,expected.camera.fov)
     assert.ok(rig.camera.quaternion.angleTo(expected.camera.quaternion)<.006)
     assert.ok(rig.camera.position.distanceTo(expected.camera.position)<.3)
    }
    assert.equal(f.d.id,id)
    assert.ok(!f.jump)
   }
  }
 }
})

test('The flight camera eases into and out of the three upper atmospheres',t=>{
 const height=Object.getOwnPropertyDescriptor(globalThis,'innerHeight')
 const width=Object.getOwnPropertyDescriptor(globalThis,'innerWidth')
 t.after(()=>{
  if(height)Object.defineProperty(globalThis,'innerHeight',height)
  else Reflect.deleteProperty(globalThis,'innerHeight')
  if(width)Object.defineProperty(globalThis,'innerWidth',width)
  else Reflect.deleteProperty(globalThis,'innerWidth')
 })
 for(const [w,h] of [[320,568],[375,780],[390,844],[1024,580],[1440,900]]){
  Object.defineProperty(globalThis,'innerHeight',{value:h,configurable:true})
  Object.defineProperty(globalThis,'innerWidth',{value:w,configurable:true})
  for(const id of frontierIds){
   const f=new Flight(id),rig=new Rig(),cam=rig.camera
   cam.aspect=w/h
   const {atmos,r}=f.d.b
   let last
   for(let i=0;i<=320;i++){
    const alt=atmos*(.99+.001*Math.abs(160-i))
    f.s.p.setLength(r+alt)
    f.d=instruments(f.s,f.e)
    rig.update(f,1)
    if(last){
     assert.ok(Math.abs(cam.fov-last.fov)<.6)
     assert.ok(cam.quaternion.angleTo(last.quaternion)<.025)
     assert.ok(cam.position.distanceTo(last.position)<1.4)
    }
    last=cam.clone()
   }
  }
 }
})
