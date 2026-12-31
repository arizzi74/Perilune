import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {worldOf} from '../src/imperium/orbits'
import {Site} from '../src/view/imperium/site'
import {vernii} from '../src/view/imperium/vernii'

test('Vernii keeps the lift free, the gantries independent and the window lights in one batch',()=>{
 const s=new Site(worldOf('ix'),{x:.45,y:.83,z:.31})
 const geometries=new Set<T.BufferGeometry>()
 const materials=new Set<T.Material>()
 let released=0,unloaded=0,textures=0
 try{
  // Underground construction has its own vertical datum and cannot
  // depend on the surface height field or cast shadows on that field.
  s.ground=()=>assert.fail('read the surface terrain')
  s.shadow=()=>assert.fail('projected onto the surface')
  vernii(s)
  s.bake()
  const eye=new T.Vector3(-58,464,43)
  const pose=(t:number,low=false)=>{
   s.update(t,eye,low)
   s.group.updateMatrixWorld(true)
   return ['Plating gantry','Inspection track'].map(name=>s.group.getObjectByName(name)!.matrixWorld.clone())
  }
  const start=pose(0)
  const stop=pose(17)
  for(const [i,p] of start.entries())assert.ok(!stop[i].equals(p))
  assert.deepEqual(pose(17,true),stop)
  Object.defineProperty(s,'reduced',{value:{matches:true}})
  assert.deepEqual(pose(9),start)
  assert.deepEqual(pose(43,true),start)

  const p=new T.Vector3()
  let draws=0,triangles=0
  s.group.traverse(g=>{
   if(!(g instanceof T.Mesh))return
   const geo=g.geometry as T.BufferGeometry
   geometries.add(geo)
   materials.add(g.material)
   const position=geo.getAttribute('position'),index=geo.index!
   const points=new Float32Array(position.count*2)
   draws++
   triangles+=index.count/3
   for(let i=0;i<position.count;i++){
    p.fromBufferAttribute(position,i).applyMatrix4(g.matrixWorld)
    const r=p.x*p.x+p.z*p.z
    if(!Number.isFinite(r+p.y)||r<259.999**2||r>3200**2||p.y< -470.001||p.y>700.001){
     assert.fail(g.name+' lies outside the chamber')
    }
    points[i*2]=p.x
    points[i*2+1]=p.z
   }
   // A narrow bridge can cut across the lift even if its corners clear it.
   for(let i=0;i<index.count;i++){
    const a=2*index.getX(i),b=2*index.getX(i%3===2?i-2:i+1)
    const x=points[a],z=points[a+1],dx=points[b]-x,dz=points[b+1]-z
    const t=-(x*dx+z*dz)/(dx*dx+dz*dz)
    if(t>0&&t<1&&(x+t*dx)**2+(z+t*dz)**2<259.999**2)assert.fail(g.name+' crosses the lift')
   }
  })
  assert.ok(draws<=13&&triangles<=330000)
  const glass=s.group.getObjectByName('Vernii apartment lights') as T.Mesh<T.BufferGeometry,T.MeshBasicMaterial>
  const map=glass.material.map!
  assert.ok(map.generateMipmaps)
  const uv=glass.geometry.getAttribute('uv')
  let panes=0
  for(let i=0;i<uv.count;i+=4)panes+=64*(uv.getX(i+1)-uv.getX(i))*64*(uv.getY(i+2)-uv.getY(i))
  assert.ok(panes>2000000,'expected millions of panes, got '+panes)
  map.addEventListener('dispose',()=>textures++)
  for(const g of geometries)g.addEventListener('dispose',()=>released++)
  for(const m of materials)m.addEventListener('dispose',()=>unloaded++)
 }finally{s.dispose()}
 assert.equal(s.group.children.length,0)
 assert.equal(s.animate.length,0)
 assert.equal(released,geometries.size)
 assert.equal(unloaded,materials.size)
 assert.equal(textures,1)
})
