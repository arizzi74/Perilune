import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import * as T from 'three'
import {Field} from '../src/expedition/surface/field'
import {components,Traverse} from '../src/expedition/surface/traverse'
import {placeSurface} from '../src/expedition/sites'
import {Flight} from '../src/sim/flight'
import {v} from '../src/sim/math'
import {setLunarHeights} from '../src/sim/terrain'
import {LUNAR_SITE,lunarDistance,lunarFootprint,lunarFocusOffset,lunarTarget} from '../src/odyssey/lunar-site'
import {lunarCamera} from '../src/odyssey/lunar-camera'
import {LunarLandmark} from '../src/odyssey/lunar'
import {LunarShadow} from '../src/odyssey/lunar-shadow'

setLunarHeights(readFileSync('public/maps/lola.bin'))
function setup(){
 const f=new Flight(),s=LUNAR_SITE
 assert.ok(placeSurface(f,'moon',s.lat,s.lon))
 const {d}=f,axes=f.e.axes('moon')
 const localE=components(d.east,axes),localN=components(d.n,axes),localS=components(d.north,axes).negate()
 const surface={localE,localN,localS,travelling:false,traverse:undefined as Traverse|undefined,
  surfaceHeight:(x:number,z:number)=>d.ground+.014*x-.004*z}
 return {f,surface,field:new Field(),scene:new LunarLandmark()}
}

test('the lunar landing sees Earth at low sun and preserves a fixed rotating survey location',()=>{
 const {f,surface:g}=setup()
 const target=lunarTarget(f)!,d=f.d
 assert.ok(Math.abs(lunarDistance(f)-86)<.01)
 assert.ok(Math.abs(target.dot(d.n)+d.contact)<1.1)
 const solar=f.e.sunDir('moon').dot(d.n)
 const earth=f.s.relative(f.e,'earth').normalize().dot(d.n)
 assert.ok(solar>.16&&solar<.24&&earth>.2&&earth<.25)
 const base=lunarFootprint({x:g.localE,y:g.localN,z:g.localS})!
 assert.ok(Math.abs(base.x-target.dot(d.east))<.11)
 assert.ok(Math.abs(base.z+target.dot(d.north))<.06)
 for(let i=0;i<100;i++)f.advance(.1)
 assert.ok(Math.abs(lunarDistance(f)-86)<.01)
 assert.equal(lunarFootprint({x:g.localE,y:g.localN.clone().negate(),z:g.localS}),undefined)
 f.reset('earth')
 assert.equal(lunarDistance(f),Infinity)
 assert.equal(lunarTarget(f),undefined)
})

test('mobile and desktop chase frame the entire slab, the landing craft and Earth',()=>{
 const {f}=setup(),cam=new T.PerspectiveCamera()
 const base=lunarTarget(f)!,n=f.d.n
 for(const aspect of [320/700,390/844,1,1.3,1.56,16/9,21/9]){
  cam.aspect=aspect
  for(const t of [-1,0,4,8,11,14,16]){
   assert.ok(lunarCamera(cam,f,t))
   for(const p of [base,base.clone().addScaledVector(n,LUNAR_SITE.height),v().addScaledVector(n,-f.d.contact),
    v().addScaledVector(n,20-f.d.contact),f.s.relative(f.e,'earth')]){
    const q=p.clone().project(cam)
    assert.ok(Math.abs(q.x)<.95&&Math.abs(q.y)<.95,[aspect,t,...q.toArray()].join(' '))
   }
  }
 }
 lunarCamera(cam,f,-1,true)
 const pos=cam.position.clone()
 lunarCamera(cam,f,8,true)
 assert.ok(pos.equals(cam.position))
 f.s.onGround=false
 assert.ok(!lunarCamera(cam,f,8))
})

test('the monument lies on the drawn floor and blocks walking through the glass',()=>{
 const {scene,surface,field,f}=setup()
 scene.rebuild(f,surface,field,false)
 const [site]=field.sites
 assert.equal(site.id,'monolith')
 assert.equal(site.radius,LUNAR_SITE.surveyRadius)
 assert.equal(site.y,surface.surfaceHeight(site.x,site.z))
 assert.equal(scene.group.position.y,site.y)
 const p=v(site.x,site.y,site.z)
 field.resolve(p,.4)
 assert.ok(p.distanceTo(scene.group.position)>LUNAR_SITE.depth*.5)
 const slab=scene.group.getObjectByName('Lunar monolith · vitrified basalt') as T.Mesh
 assert.ok(slab?.castShadow&&slab.receiveShadow)
 const signal=scene.group.getObjectByName('Signal · four satellites')!
 const glass=slab.material as T.MeshPhysicalMaterial
 scene.update(f,surface,-1)
 const distant=glass.emissiveIntensity
 scene.update(f,{...surface,observer:p},-1)
 assert.ok(glass.emissiveIntensity>distant*2&&!signal.visible&&!f.odyssey)
 for(const [age,visible] of [[-1,false],[3,true],[7,true],[13,true],[17,false],[-1,false]] as const){
  scene.update(f,surface,age)
  assert.equal(signal.visible,visible)
 }
 scene.dispose()
 assert.equal(scene.group.children.length,0)
})

test('a long traverse rebuilds on the active chart and returns to a single survey marker',()=>{
 const {scene,surface:g,field,f}=setup()
 const home={x:g.localE,y:g.localN,z:g.localS},r=f.d.base
 g.traverse=new Traverse(f.d.b,home,r,{x:0,z:0,radius:3400,release:3050})
 scene.rebuild(f,g,field,true)
 const original=scene.group.position.clone(),walker=v(4000,f.d.ground,0)
 assert.ok(g.traverse.recenter(walker))
 g.travelling=true
 scene.update(f,g,-1,new Field())
 assert.ok(scene.group.position.distanceTo(original)>3900)
 g.travelling=false
 scene.update(f,g,-1)
 assert.ok(scene.group.position.distanceTo(original)<.01)
 assert.equal(field.sites.filter(site=>site.id==='monolith').length,1)
 scene.dispose()
})

test('the suspended orrery matches the EVA aim, stays deterministic and has a fixed light count',()=>{
 const {scene,surface,field,f}=setup()
 scene.rebuild(f,surface,field,true)
 const aim=lunarFocusOffset().add(v(0,1,0)).add(scene.group.position)
 const visible=()=>{
  let draws=0,lights=0,triangles=0
  scene.group.traverseVisible(o=>{
   if(o instanceof T.Light)lights++
   if(o instanceof T.Mesh){
    draws++
    triangles+=(o.geometry.index?.count??o.geometry.attributes.position.count)/3*
     (o instanceof T.InstancedMesh?o.count:1)
   }
  })
  return {draws,lights,triangles}
 }
 scene.update(f,surface,-1)
 const resting=visible()
 scene.update(f,surface,7)
 const signal=visible()
 assert.equal(resting.lights,signal.lights)
 assert.ok(resting.draws<=6&&signal.draws<20&&signal.triangles<62000)
 const umbra=scene.group.getObjectByName('Projected umbra')!
 assert.ok(aim.distanceTo(umbra.getWorldPosition(v()))<.01)
 const glass=scene.group.getObjectByName('Suspended impact glass') as T.InstancedMesh
 const pose=glass.instanceMatrix.array.slice()
 scene.update(f,surface,13)
 assert.notDeepEqual(glass.instanceMatrix.array,pose)
 scene.update(f,surface,7)
 assert.deepEqual(glass.instanceMatrix.array,pose)
 scene.dispose()
})

test('a long polar shadow follows the sun and conforms to the terrain grid',()=>{
 const grid=new T.PlaneGeometry(800,800,80,80).rotateX(-Math.PI/2)
 const p=grid.attributes.position
 for(let i=0;i<p.count;i++)p.setY(i,.013*p.getX(i)-.023*p.getZ(i))
 const shade=new LunarShadow(),sun=v(.32,.19,-.93).normalize()
 const center=v(10,.36,-10),yaw=.72
 shade.update(grid,center,yaw,sun)
 const pos=shade.mesh.geometry.attributes.position
 assert.ok(shade.mesh.visible&&pos.count>40)
 for(let i=0;i<pos.count;i++){
  const u=v().fromBufferAttribute(pos,i).applyAxisAngle(v(0,1),yaw).add(center)
  assert.ok(Math.abs(u.y-(.013*u.x-.023*u.z))<.0001)
 }
 shade.mesh.geometry.computeBoundingSphere()
 const prior=shade.mesh.geometry.boundingSphere!.center
 shade.update(grid,center,yaw,sun.multiply(v(-1,1,-1)))
 shade.mesh.geometry.computeBoundingSphere()
 assert.ok(prior.distanceTo(shade.mesh.geometry.boundingSphere!.center)>210)
 grid.dispose();shade.mesh.geometry.dispose()
 shade.mesh.material.map?.dispose();shade.mesh.material.dispose()
})
