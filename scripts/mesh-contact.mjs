// Offline geometry audit. Compare fully transformed triangles, including
// surfaces inside a single merged draw, rather than object bounding boxes.
import {Vector3, Matrix4, BufferGeometry, Float32BufferAttribute, Ray, DoubleSide, BackSide, Color} from 'three'
import {ExtendedTriangle,MeshBVH} from 'three-mesh-bvh'

const vector=()=>new Vector3()
const dot=(a,b)=>a.x*b.x+a.y*b.y+a.z*b.z
const minus=(p,q)=>p.clone().sub(q)
const xyz=p=>p.toArray().map(n=>Number(n.toPrecision(6)))

// Clip A to the interior of B in their common plane. Adjacent triangles
// may share a seam, but an edge or a corner cannot produce positive area.
function intersect(a,b,n,eps){
 let polygon=[a.a.clone(),a.b.clone(),a.c.clone()]
 for(const [p,q] of [[b.a,b.b],[b.b,b.c],[b.c,b.a]]){
  const edge=vector().crossVectors(n,minus(q,p)).normalize()
  const next=[]
  let prev=polygon.at(-1),d0=dot(edge,prev)-dot(edge,p)
  for(const pt of polygon){
   const d1=dot(edge,pt)-dot(edge,p)
   if((d0<0)!==(d1<0))next.push(prev.clone().lerp(pt,d0/(d0-d1)))
   if(d1>=0)next.push(pt)
   prev=pt;d0=d1
  }
  if(next.length<3)return
  polygon=next
 }
 let area=0,perimeter=0
 const center=vector()
 for(let i=0;i<polygon.length;i++){
  const p=polygon[i],q=polygon[(i+1)%polygon.length],z=polygon[0]
  area+=Math.abs(dot(vector().crossVectors(minus(p,z),minus(q,z)),n))*.5
  center.add(p)
  perimeter+=p.distanceTo(q)
 }
 if(area<=eps*perimeter)return
 return {area,center:center.multiplyScalar(1/polygon.length),polygon}
}

function evaluate(triangles,eps){
 const positions=new Float32Array(triangles.length*9)
 const normals=[]
 const v=vector(),w=vector()
 for(let i=0;i<triangles.length;i++){
  const {a,b,c}=triangles[i]
  a.toArray(positions,i*9);b.toArray(positions,i*9+3);c.toArray(positions,i*9+6)
  normals.push(vector().crossVectors(v.subVectors(b,a),w.subVectors(c,a)).normalize())
 }
 const geo=new BufferGeometry().setAttribute('position',new Float32BufferAttribute(positions,3))
 const bvh=new MeshBVH(geo,{indirect:true,maxLeafSize:5})
 // Give the broad phase the same positional tolerance as the plane
 // test. Otherwise the leaf boxes may reject two separately transformed
 // faces before their vertices and projected polygons are compared.
 bvh.traverse((_depth,_leaf,box)=>{
  for(let i=0;i<3;i++){box[i]-=eps;box[3+i]+=eps}
 })
 const ray=new Ray()
 const samples=[]
 for(let i=0;i<36;i++){
  const z=(i+.5)/18-1,k=i*2.39996323,r=Math.sqrt(1-z*z)
  samples.push(new Vector3(r*Math.cos(k),r*Math.sin(k),z))
 }
 const exposed=(point,d)=>{
  ray.origin.copy(point).addScaledVector(d,eps*4)
  ray.direction.copy(d)
  return !bvh.raycastFirst(ray,DoubleSide,eps*.1)
 }
 let coincident=0,buried=0
 // Distinct vessels can also cut across one another at an angle. Record
 // their contacts separately from the coplanar triangle count. The caller
 // knows which surfaces should meet at a port and which should be clear.
 const contacts=new Set()
 const left=new ExtendedTriangle(),right=new ExtendedTriangle()
 function contact(a,b){
  const key=a.member<b.member?a.member+'/'+b.member:b.member+'/'+a.member
  if(contacts.has(key))return
  left.set(a.a,a.b,a.c)
  right.set(b.a,b.b,b.c)
  left.needsUpdate=right.needsUpdate=true
  if(left.intersectsTriangle(right))contacts.add(key)
 }
 const risks=[],interfaces=[]
 const test=(i,j)=>{
  if(i>=j)return
  const a=triangles[i],b=triangles[j]
  if(a.member!==b.member)contact(a,b)
  const p=normals[i],q=normals[j],cos=dot(p,q)
  if(Math.abs(cos)<.99999997)return
  if(cos<0&&a.side===b.side&&a.side!==DoubleSide||cos>0&&a.side!==b.side&&a.side!==DoubleSide&&b.side!==DoubleSide)return
  const pos=dot(a.a,p)
  if(Math.abs(dot(b.a,p)-pos)>eps||Math.abs(dot(b.b,p)-pos)>eps||Math.abs(dot(b.c,p)-pos)>eps)return
  const hit=intersect(a,b,q,eps)
  if(!hit)return
  coincident++
  const {area,center,polygon}=hit
  const sign=t=>t.side===BackSide?-1:1
  const canSee=d=>a.side!==DoubleSide&&sign(a)*dot(p,d)<.02||b.side!==DoubleSide&&sign(b)*dot(q,d)<.02?false:true
  const probe=point=>{
   for(const d of [p,p.clone().negate(),...samples])if(canSee(d)&&exposed(point,d))return d
  }
  let dir=probe(center)
  if(!dir)for(const vertex of polygon){
   dir=probe(center.clone().lerp(vertex,.85))
   if(dir)break
  }
  if(!dir){
   if(buried<1000)interfaces.push({area,center:xyz(center),normal:xyz(p),a:a.mesh,b:b.mesh,fa:a.face,fb:b.face})
   buried++
   return
  }
  const desc=t=>({mesh:t.mesh,face:t.face,paint:t.paint,vertices:[xyz(t.a),xyz(t.b),xyz(t.c)]})
  risks.push({area,center:xyz(center),normal:xyz(p),sight:xyz(dir),a:desc(a),b:desc(b),same:a.paint===b.paint})
 }
 bvh.bvhcast(bvh,new Matrix4(),{intersectsRanges(start,n,other,m){
  for(let a=start;a<start+n;a++){
   const i=bvh.resolveTriangleIndex(a)
   for(let b=other;b<other+m;b++)test(i,bvh.resolveTriangleIndex(b))
  }
  return false
 }})
 geo.dispose()
 risks.sort((a,b)=>b.area-a.area)
 return {triangles:triangles.length,coincident,buried,visible:risks.length,contrasting:risks.filter(r=>!r.same).length,risks,interfaces,contacts:[...contacts].sort()}
}

/**
 * @param {import('three').Object3D} root
 * @param {number} size
 * @param {((mesh:import('three').Mesh,index:number)=>string)|null} [memberOf]
 */
export function inspectGeometry(root,size,memberOf=null){
 root.updateWorldMatrix(true,true)
 const triangles=[],point=vector(),matrix=new Matrix4(),inst=new Matrix4()
 let meshId=0
 root.traverseVisible(mesh=>{
  if(!mesh.isMesh)return
  meshId++
  const g=mesh.geometry,materials=[].concat(mesh.material)
  const {position,color}=g.attributes
  // Three reverses front-face winding for a reflected Object3D.
  const reverse=mesh.matrixWorld.determinant()<0
  const idx=i=>g.index?g.index.getX(i):i
  const stop=g.drawRange.start+g.drawRange.count
  const sets=Array.isArray(mesh.material)?g.groups:[{start:0,count:g.index?.count??position.count,materialIndex:0}]
  for(let k=0;k<(mesh.isInstancedMesh?mesh.count:1);k++){
   if(mesh.isInstancedMesh){mesh.getMatrixAt(k,inst);matrix.multiplyMatrices(mesh.matrixWorld,inst)}
   else matrix.copy(mesh.matrixWorld)
   for(const set of sets){
    const material=materials[set.materialIndex]
    if(!material?.visible||!material.depthTest||!material.depthWrite||material.opacity===0||!material.colorWrite)continue
    const name=mesh.name||mesh.parent?.name||material.name||material.type
    const id=name+' #'+meshId+(mesh.isInstancedMesh?' · '+k:'')
    const member=memberOf?.(mesh,k)
    const get=i=>point.fromBufferAttribute(position,idx(i)).applyMatrix4(matrix).clone()
    for(let i=Math.max(g.drawRange.start,set.start);i+2<Math.min(stop,set.start+set.count);i+=3){
     const paint=material.color?.clone()??new Color(0xffffff)
     if(material.vertexColors&&color)paint.multiply(new Color().fromBufferAttribute(color,idx(i)))
     triangles.push({a:get(i),b:get(i+(reverse?2:1)),c:get(i+(reverse?1:2)),side:material.side,mesh:id,face:i/3,member,paint:material.id+':'+paint.getHexString()})
    }
   }
  }
 })
 if(!triangles.length)throw Error('No opaque triangles in '+root.name)
 return evaluate(triangles,Math.max(1e-8,size*1e-7))
}
