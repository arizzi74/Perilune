import test from 'node:test'
import assert from 'node:assert/strict'
import {Box3,Mesh,Vector3} from 'three'
import {imperiumWorlds,imperiumById} from '../src/imperium/worlds'
import {artifactModel,disposeArtifact} from '../src/view/imperial-artifacts'

test('Imperial artifacts are centered, bounded 3D objects with disposable fittings and surfaces',()=>{
 const clock=new Vector3(),size=new Vector3()
 const shapes=new Set<string>()
 const ids=['arrakis','ix','caladan','giedi','salusa','kaitain','tleilax','richese','ecaz','buzzell','hagal','chapterhouse',
  'arvon','enfeil','alahir','ven','grumman','gansireed','chusuk','dur','tyndall','pilargo','crell','biarek','selos','qelso']
 for(const id of ids){
  const world=imperiumById.get(id)!
  assert.ok(world,id)
  const model=artifactModel(world)
  assert.equal(model.name,world.artifact)
  const bounds=new Box3().setFromObject(model,true)
  assert.ok(bounds.getCenter(clock).length()<1e-5,id)
  assert.ok(bounds.getSize(size).length()>=1.95,id)
  let parts=0,vertices=0,disposed=0,maps=0
  const materials=new Set(),textures=new Set()
  model.traverse(o=>{
   if(!(o instanceof Mesh))return
   parts++
   vertices+=o.geometry.attributes.position.count
   o.geometry.addEventListener('dispose',()=>disposed++)
   materials.add(o.material)
   textures.add(o.material.roughnessMap)
  })
  assert.ok(parts>=3&&parts<130,id)
  assert.ok(vertices>200&&vertices<180000,id)
  assert.equal(textures.size,1)
  assert.ok(materials.size>=2,id)
  const map=(model.children[0].children[0] as Mesh).material
  if(!Array.isArray(map)&&'roughnessMap' in map)
   (map.roughnessMap as import('three').Texture).addEventListener('dispose',()=>maps++)
  shapes.add([parts,vertices,...size.toArray().map(n=>n.toFixed(2))].join('/'))
  disposeArtifact(model)
  assert.equal(disposed,parts)
  assert.equal(maps,1)
  assert.equal(model.children.length,0)
 }
 assert.ok(shapes.size>=20)
})

test('Each collection entry has reproducible geometry and its own finish',()=>{
 const finish=(id:string)=>{
  const model=artifactModel(imperiumById.get(id)!)
  const colors:number[]=[]
  model.traverse(o=>{
   if(o instanceof Mesh)colors.push(o.material.color.getHex())
  })
  const signature=[model.scale.x,...colors].join('/')
  disposeArtifact(model)
  return signature
 }
 assert.equal(finish('ix'),finish('ix'))
 const tools=imperiumWorlds.filter(w=>w.artifactKind==='tool')
 assert.equal(new Set(tools.map(w=>finish(w.id))).size,tools.length)
})
