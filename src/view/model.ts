import * as T from 'three'
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import {RoundedBoxGeometry} from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import {V,v,Q,TAU,seeded,cross,delta} from '../sim/math'

export type P=[number,number,number]
type Mat=T.Material
type Section=[number,number,number,number,number?]
const X=v(1),Y=v(0,1),Z=v(0,0,1)
export function ceramicMap(){
 const c=document.createElement('canvas');c.width=c.height=1024
 const ctx=c.getContext('2d')!,rng=seeded(47)
 ctx.fillStyle='#eee';ctx.fillRect(0,0,1024,1024)
 for(let row=0;row<8;row++){
  const y=row*128
  for(let col=0;col<4;col++){
   const x=col*256
   const b=214+rng()*31
   ctx.fillStyle='rgb('+b+','+(b+2)+','+(b+3)+')'
   ctx.fillRect(x+1,y+1,254,126)
   ctx.strokeStyle='#626469';ctx.lineWidth=2.2
   ctx.strokeRect(x,y,256,128)
   for(let j=0;j<4;j++){
    ctx.fillStyle='#626a73'
    ctx.fillRect(x+((j%2)?8:246),y+(j<2?9:117),3,3)
   }
   // Ceramic carrier strips, fasteners, insulation seams and inspection tabs.
   const fade=ctx.createLinearGradient(x,y,x,y+128)
   fade.addColorStop(0,'#2d343b36');fade.addColorStop(.043,'#63646a05')
   fade.addColorStop(.82,'#a08f7400');fade.addColorStop(1,'#37313223')
   ctx.fillStyle=fade;ctx.fillRect(x+2,y+2,252,124)
   if(rng()<.39){
    ctx.strokeStyle='#3e454988';ctx.strokeRect(x+32,y+21,97,62)
    ctx.fillStyle='#d8d5ce';ctx.fillRect(x+35,y+24,89,55)
    ctx.fillStyle='#636772';ctx.fillRect(x+110,y+38,8,21)
   }
   if(rng()<.50){
    ctx.fillStyle='rgba(35,42,49,.7)'
    ctx.fillRect(x+20,y+116,23,2)
    ctx.fillRect(x+20,y+112,15,2)
    ctx.fillStyle='#b35a13';ctx.fillRect(x+13,y+112,5,6)
   }
  }
 }
 for(let i=0;i<2300;i++){
  const opacity=.043*rng()
  ctx.fillStyle='rgba(20,20,20,'+opacity+')'
  ctx.fillRect(rng()*1024,rng()*1024,10+rng()*73,.8+rng()*4)
 }
 for(let i=0;i<38000;i++){
  ctx.fillStyle='rgba(0,0,0,'+rng()*.12+')'
  ctx.fillRect(rng()*1024,rng()*1024,rng()*3+1,rng()*3+.4)
 }
 const tex=new T.CanvasTexture(c);tex.colorSpace=T.SRGBColorSpace
 tex.wrapS=tex.wrapT=T.RepeatWrapping;tex.anisotropy=8
 return tex
}
export function decalMap(text:string,white=false,logo=false){
 const c=document.createElement('canvas');c.width=1024;c.height=256
 const g=c.getContext('2d')!
 g.fillStyle=g.strokeStyle=white?'#fff':'#111822'
 if(logo){
  g.lineWidth=19;g.beginPath();g.arc(121,127,83,.06,Math.PI*1.83);g.stroke()
  g.save();g.translate(121,127);g.rotate(-.53)
  g.lineWidth=10;g.beginPath();g.ellipse(0,0,130,38,0,0,TAU);g.stroke();g.restore()
  g.font='900 134px Arial,sans-serif';g.fillText(text,265,172,740)
 }else{
  g.font='900 210px Arial,sans-serif'
  g.textAlign='center';g.fillText(text,512,207,1014)
 }
 const tex=new T.CanvasTexture(c);tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=8
 return new T.MeshStandardMaterial({map:tex,transparent:true,roughness:.65,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2,side:T.DoubleSide})
}
export function standard(color:number,metalness=.13,roughness=.53,extra:T.MeshStandardMaterialParameters={}){
 return new T.MeshStandardMaterial({color,metalness,roughness,...extra})
}
function nozzleMap(){
 const canvas=document.createElement('canvas')
 canvas.width=1024;canvas.height=256
 const g=canvas.getContext('2d')!,rnd=seeded(9128)
 const fade=g.createLinearGradient(0,0,0,256)
 for(const [x,color] of [[0,'#1b2431'],[.076,'#543322'],[.21,'#a08262'],[.44,'#707a88'],[.6,'#98989b'],[.91,'#b7b3ae'],[1,'#686d7e']] as [number,string][])fade.addColorStop(x,color)
 g.fillStyle=fade;g.fillRect(0,0,1024,256)
 for(let i=0;i<128;i++){
  g.fillStyle='rgba(12,10,9,'+(.25+rnd()*.42)+')'
  g.fillRect(i*8,0,1.3,256)
  g.fillStyle='rgba(255,244,227,.38)'
  g.fillRect(i*8+2,0,1.4,256)
 }
 for(let i=0;i<2000;i++){
  g.fillStyle='rgba(0,0,0,'+rnd()*.18+')'
  g.fillRect(rnd()*1024,rnd()*256,1+rnd()*3,1+40*rnd())
 }
 for(const i of [25,31,53,95,148,207,237,251]){
  g.fillStyle='#322926bb';g.fillRect(0,i,1024,3.8)
  g.fillStyle='#a59787';g.fillRect(0,i,1024,1.8)
 }
 const tex=new T.CanvasTexture(canvas);tex.colorSpace=T.SRGBColorSpace;tex.wrapS=T.RepeatWrapping;tex.anisotropy=8
 return tex
}
export function palette(){
 const map=ceramicMap(),liner=nozzleMap()
 return {
  tile:standard(0xe9e9e3,.23,.39,{map}),white:standard(0xdce1df,.29,.37),band:standard(0x828995,.47,.42),
  metal:standard(0x7d7e82,.79,.34),shadow:standard(0x171d24,.55,.49),dark:standard(0x343b41,.45,.53),
  heat:standard(0x252932,.16,.76,{map}),steel:standard(0xa6a7a9,.76,.30),gold:standard(0xe79640,.64,.34),
  liner:standard(0xb7b6af,.62,.40,{side:T.DoubleSide,map:liner,bumpMap:liner,bumpScale:.013}),
  stripe:standard(0xe56b21,.24,.46),glass:standard(0x10202b,.7,.10,{emissive:0x001222}),
  black:standard(0x090d13,.29,.7),copper:standard(0xb07750,.79,.38),mart:standard(0xab361e,.14,.4),
  red:new T.MeshBasicMaterial({color:0xff2e16}),green:new T.MeshBasicMaterial({color:0x48ffb2}),
  lamp:new T.MeshBasicMaterial({color:0xe9f9ff}),led:new T.MeshBasicMaterial({color:0x6ab8e2}),
  id:decalMap('PL-01'),logo:decalMap('PERILUNE',false,true),code:decalMap('01',true)
 }
}
export type Palette=ReturnType<typeof palette>
export class Parts{
 parts=new Map<T.Material,T.BufferGeometry[]>()
 record(geometry:T.BufferGeometry,mat:Mat,pos?:P,rot?:P){
  if(rot)geometry.applyQuaternion(new T.Quaternion().setFromEuler(new T.Euler(...rot)))
  if(pos)geometry.translate(...pos)
  if(geometry.index)geometry=geometry.toNonIndexed()
  if(!this.parts.has(mat))this.parts.set(mat,[])
  this.parts.get(mat)!.push(geometry)
 }
 box(size:P,pos:P,mat:Mat,bevel=0,rot?:P){
  const g=bevel?new RoundedBoxGeometry(...size,1,bevel):new T.BoxGeometry(...size)
  this.record(g,mat,pos,rot)
 }
 tube(a:P,b:P,r:number,m:Mat,segments=12,r2=r,open=false){
  const start=v(...a),end=v(...b)
  const g=new T.CylinderGeometry(r2,r,start.distanceTo(end),segments,1,open)
  g.applyQuaternion(new Q().setFromUnitVectors(Y,delta(end,start).normalize()))
  this.record(g,m,start.lerp(end,.5).toArray())
 }
 rim(pos:P,r:number,w:number,m:Mat,rot?:P,count=36){
  this.record(new T.TorusGeometry(r,w,6,count),m,pos,rot)
 }
 ball(pos:P,r:number,m:Mat){
  this.record(new T.SphereGeometry(r,12,8),m,pos)
 }
 plane(x:number,y:number,pos:P,m:Mat,rot:P){
  this.record(new T.PlaneGeometry(x,y),m,pos,rot)
 }
 // Planar polygon with a stable exterior winding and metre-scale panel UVs.
 face(corners:P[],material:Mat,external?:V){
  const pts=corners.map(p=>v(...p))
  const p=pts[0]
  const axis=delta(pts[1],p).normalize()
  const n=cross(axis,delta(pts[2],p)).normalize(),y=cross(n,axis)
  const flip=external&&external.dot(n)<0
  const indices:number[]=[],uv:number[]=[],pos:number[]=[]
  for(let i=1;i<pts.length-1;i++)indices.push(0,flip?i+1:i,flip?i:i+1)
  // Split broad surfaces for the baked contact lighting in the hangar pass.
  const append=(q:V)=>{
   const u=delta(q,p)
   pos.push(q.x,q.y,q.z);uv.push(.01+u.dot(axis)*.153,.01+u.dot(y)*.153)
  }
  function triangle(a:V,b:V,c:V,area:number,level=0){
   const ab=a.distanceToSquared(b),bc=b.distanceToSquared(c),ac=a.distanceToSquared(c)
   const longest=Math.max(ab,bc,ac)
   if(level>12||longest<.245||(area<.031&&longest<1.6)||material.transparent){
    append(a);append(b);append(c);return
   }
   if(longest===bc)[a,b,c]=[b,c,a]
   else if(longest===ac)[a,b,c]=[c,a,b]
   const mid=a.clone().lerp(b,.5)
   triangle(a,mid,c,area*.5,level+1);triangle(mid,b,c,area*.5,level+1)
  }
  for(let i=0;i<indices.length;i+=3){
   const a=pts[indices[i]],b=pts[indices[i+1]],c=pts[indices[i+2]]
   triangle(a,b,c,cross(delta(b,a),delta(c,a)).length())
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3))
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  g.computeVertexNormals()
  this.record(g,material)
 }
 hull(sections:Section[],mat:Mat,bottom:Mat,side:Mat=mat,x0=0){
  const rings=sections.map(([z,w,t,b,ch=.53])=>{
   const high=t-(t-b)*.24,low=b+(t-b)*.20
   return [[-ch*w,t],[ch*w,t],[w*.93,high],[w,(t+b)*.5],[w*.94,low],[w*.68,b],[-w*.68,b],[-w*.94,low],[-w,(t+b)*.5],[-w*.93,high]].map(([x,y])=>[x+x0,y,z] as P)
  })
  for(let r=1;r<rings.length;r++){
   const a=rings[r-1],b=rings[r]
   for(let i=0;i<a.length;i++){
    const j=(i+1)%a.length
    const m=i>=3&&i<=6?bottom:i===2||i===7?side:mat
    this.face([a[i],b[i],b[j],a[j]],m,v((a[i][0]+a[j][0])/2-x0,i===0?1:i<3||i>7?.3:-1,0))
   }
  }
  this.face(rings[0],side,v(0,0,-1));this.face(rings.at(-1)!,side,Z)
 }
 wing(shape:P[],thickness:number,m:Mat,edge:Mat,bottom:Mat){
  const below=shape.map(p=>[p[0],p[1]-thickness,p[2]] as P)
  this.face(shape,m,Y)
  this.face(below,bottom,v(0,-1))
  const mid=shape.reduce((a,p)=>a.add(v(...p)),v()).divideScalar(shape.length)
  for(let i=0;i<shape.length;i++){
   const j=(i+1)%shape.length
   this.face([shape[i],shape[j],below[j],below[i]],edge,v(...shape[i]).lerp(v(...shape[j]),.5).sub(mid))
  }
 }
 finish(parent:T.Object3D,shadows=true){
  for(const [m,gs] of this.parts){
   const merged=mergeGeometries(gs,false)
   if(m instanceof T.MeshStandardMaterial&&!m.transparent){
    m.vertexColors=true
    const colors=new Uint8Array(merged.attributes.position.count*3).fill(255)
    merged.setAttribute('color',new T.BufferAttribute(colors,3,true))
   }
   const obj=new T.Mesh(merged,m)
   obj.castShadow=shadows&&!m.transparent;obj.receiveShadow=true
   parent.add(obj)
   gs.forEach(g=>g.dispose())
  }
  this.parts.clear()
 }
}
