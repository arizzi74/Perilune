import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import {MeshBVH} from 'three-mesh-bvh'
import {DesertWorm} from '../src/view/imperium/worm-model'

const spine=(d:number)=>Array.from({length:49},(_,i)=>new T.Vector3(0,0,i*d*.13))
function visible(w:DesertWorm){
 const current=w.group.children.filter(o=>o.visible)
 assert.equal(current.length,1)
 const [mesh]=current
 assert.ok(mesh instanceof T.Mesh)
 return mesh.geometry as T.BufferGeometry
}

// Bound every face by the projection of its three vertices on a radial
// axis. Testing only the tips would miss a chord across the passage.
function throat(g:T.BufferGeometry,d:number){
 const p=g.getAttribute('position'),index=g.index!.array
 for(let i=0;i<index.length;i+=3){
  const a=index[i],b=index[i+1],c=index[i+2]
  if(Math.min(p.getZ(a),p.getZ(b),p.getZ(c))>.8*d)continue
  const x=p.getX(a)+p.getX(b)+p.getX(c),y=p.getY(a)+p.getY(b)+p.getY(c)
  const minimum=.305*d*Math.hypot(x,y)
  for(const j of [a,b,c])assert.ok(x*p.getX(j)+y*p.getY(j)>minimum)
 }
}
test('Both levels of detail clear the ship through a straight, fully flared throat',()=>{
 for(const [d,low] of [[156,false],[255,true]] as const){
  const w=new DesertWorm(d,211,low),centres=spine(d)
  w.pose(centres,1,1.3)
  const near=visible(w)
  throat(near,d)
  w.pose(centres,1,2.4,true)
  const far=visible(w)
  throat(far,d)
  assert.ok(far.index!.count<near.index!.count*.4)
  w.pose(centres,1,2.6)
  assert.equal(visible(w),near)
  w.dispose()
  assert.equal(w.group.children.length,0)
 }
})

test('Each plate, comb root and rim forms part of one watertight oriented surface',()=>{
 const w=new DesertWorm(88,92,true)
 w.pose(spine(88),.68,1.27)
 const g=visible(w),p=g.getAttribute('position'),n=g.getAttribute('normal')
 const weld=new Map<string,number>(),vertices:number[]=[],edges=new Set<number>()
 const index=g.index!.array
 for(let i=0;i<p.count;i++){
  const key=[p.getX(i),p.getY(i),p.getZ(i)].join(',')
  if(!weld.has(key))weld.set(key,i)
  vertices.push(weld.get(key)!)
  assert.ok(Math.abs(Math.hypot(n.getX(i),n.getY(i),n.getZ(i))-1)<1e-5)
 }
 for(let i=0;i<index.length;i+=3){
  for(let j=0;j<3;j++){
   const a=vertices[index[i+j]],b=vertices[index[i+(j+1)%3]]
   assert.notEqual(a,b)
   edges.add(a*p.count+b)
  }
 }
 assert.equal(edges.size,index.length)
 for(const key of edges)assert.ok(edges.has((key%p.count)*p.count+Math.floor(key/p.count)))
 assert.equal(weld.size-edges.size/2+index.length/3,2)
 w.dispose()
})

test('The lip does not invert while pitching through vertical and swallowing',()=>{
 const w=new DesertWorm(88)
 const axis=(angle:number)=>spine(88).map(p=>p.applyAxisAngle(new T.Vector3(1,0,0),angle))
 w.pose(axis(Math.PI*.5-.0001),1,7,true,.21)
 const g=visible(w),attr=g.getAttribute('position'),before=attr.array.slice()
 w.pose(axis(Math.PI*.5+.0001),1,7,true,.21)
 assert.equal(visible(w).getAttribute('position'),attr)
 for(let i=0;i<before.length;i++)assert.ok(Math.abs(before[i]-attr.array[i])<.15)
 w.dispose()
})

test('Contracting combs remain clear of the throat lining through a neck bend',()=>{
 const w=new DesertWorm(85,111,true)
 const centres=spine(85).map(p=>{
  const r=176,a=p.z/r
  return new T.Vector3(r*(1-Math.cos(a)),r*Math.sin(a),6*Math.sin(2*a))
 })
 w.pose(centres,1,1.2,false,.3)
 const tree=new MeshBVH(visible(w)),edge=new T.Line3()
 const crossed=tree.bvhcast(tree,new T.Matrix4(),{
  intersectsTriangles(a,b,i,j){
   if(i>=j)return false
   if(a.a.equals(b.a)||a.a.equals(b.b)||a.a.equals(b.c)||
      a.b.equals(b.a)||a.b.equals(b.b)||a.b.equals(b.c)||
      a.c.equals(b.a)||a.c.equals(b.b)||a.c.equals(b.c))return false
   return a.intersectsTriangle(b,edge,true)&&edge.start.distanceTo(edge.end)>1e-4
  }
 })
 assert.equal(crossed,false)
 w.dispose()
})
