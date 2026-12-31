import * as T from 'three'
import {atlasHeight,atlasWidth,finish,tileInset,tileSize,type Finish} from './finish'

type Edge=readonly [radius:number,z:number]
type Point=readonly [x:number,y:number,z:number]
type Course=readonly [z:number,radius:number,finish:Finish,shade?:number]
type Armor=readonly [z:number,radius:number,width:number,back:number]
const tau=Math.PI*2
const sectors=24
const sector=tau/sectors
const tessellation=6
const step=sector/tessellation
const {shell,armor,ring,lip,liner,rib,glass,service}=finish

// Each course owns the surface on the side toward the mouth. The reverse side
// is forged from the same profiles, including the end faces and entrance bevels.
const outside:readonly Course[]=[
 [0,6110,ring,.73],[185,6110,ring,.92],[290,6240,armor,.85],[615,6240,ring,.77],
 [775,6020,ring,.63],[985,5920,shell,.88],[1990,5750,shell,.94],
 [3450,5780,shell,.96],[4880,5860,shell,.99],[5950,5980,ring,.87],
 [6450,6150,ring,.91],[6680,6150,ring,.69],[6750,5980,ring,.76],
 [6940,5960,ring,.66],[7020,6175,shell,.99],[7330,6175,ring,.86],
 [7550,6110,shell,.93],[8730,5980,shell,.96],[10100,5910,shell,.98],
 [10740,5835,ring,.92],[10820,5740,ring,.81],[10910,5740,lip,.92],
 [10980,5850,armor,.98],[11200,5850,ring,.87],[11355,5610,ring,.70],
 [11460,5590,lip,.81],[11555,5690,ring,.94],[11750,5690,lip,.98],
 [11925,5535,ring,.94],[12000,5420,lip,.98],
]

const mouth:readonly Course[]=[
 [12000,5420,lip,1.10],[12000,5240,lip,1.07],[11923,5132,rib,.78],
 [11923,5035,ring,.67],[11951,4995,lip,1.03],[11951,4888,lip,.93],
 [11837,4774,rib,.89],[11738,4740,liner,.90],
]

const inside:readonly Course[]=[
 [0,4650,liner,.94],[1220,4650,liner,.94],[1940,4715,liner,.96],
 [3210,4730,liner,.94],[3490,4620,rib,.86],[3690,4380,rib,.94],
 [3810,4330,lip,.91],[3960,4330,rib,.95],[4230,4530,liner,.96],
 [4590,4710,liner,1],[5560,4700,liner,.90],[5945,4660,rib,.91],
 [6100,4530,rib,.97],[6275,4310,lip,1],[6415,4310,rib,1],
 [6530,4450,rib,.93],[6840,4705,liner,.98],[7910,4730,liner,1],
 [8410,4660,liner,.97],[8710,4560,rib,.95],[8975,4400,rib,1],
 [9170,4345,lip,.97],[9285,4345,rib,1.06],[9490,4530,liner,1],
 [9740,4640,liner,.98],[10390,4720,liner,.96],[10780,4780,rib,1],
 [10940,4730,rib,.93],[11110,4665,rib,.87],[11300,4670,liner,.98],
 [11738,4740,liner,1],
]

class Hull {
 private readonly position:number[]=[]
 private readonly normal:number[]=[]
 private readonly uv:number[]=[]
 private readonly color:number[]=[]
 private readonly indices:number[]=[]
 private readonly a=new T.Vector3()
 private readonly b=new T.Vector3()

 private vertex(x:number,y:number,z:number,nx:number,ny:number,nz:number,u:number,v:number,tile:Finish,shade:number){
  this.position.push(x,y,z);this.normal.push(nx,ny,nz)
  // The vault is lit through two apertures. The spines catch light first,
  // while the parallel recesses between ribs stay in cool shadow. Bake
  // this once into linear vertex reflectance so it survives both renderers.
  const radius=Math.hypot(x,y)
  const opening=T.MathUtils.smoothstep(Math.abs(z),6600,12000)
  const exposed=T.MathUtils.smoothstep(radius,4720,5300)
  const rib=1-T.MathUtils.smoothstep(radius,4330,4670)
  const sky=Math.max(opening*.85,exposed)
  const bounce=shade*(.071+.149*rib+.61*sky)
  this.color.push(bounce*(.78+.22*sky),bounce,bounce*(1.26-.26*sky))
  const offset=tileSize-2*tileInset-1
  this.uv.push((tile%4*tileSize+tileInset+.5+offset*u)/atlasWidth,
   ((tile>>2)*tileSize+tileInset+.5+offset*v)/atlasHeight)
 }

 private point(angle:number,radius:number,z:number):Point{
  return [radius*Math.cos(angle),radius*Math.sin(angle),z]
 }

 // An angular strip keeps cylindrical normals but puts a hard corner at each
 // edge of a course. End faces and the inward-facing bore use the same winding.
 strip(a:Edge,b:Edge,low:number,high:number,steps:number,tile:Finish,shade=1,nextLow=low,nextHigh=high,patina=false){
  const first=this.position.length/3,dr=b[0]-a[0],dz=b[1]-a[1]
  const length=Math.hypot(dr,dz),radial=dz/length,axial=-dr/length
  for(let i=0;i<=steps;i++){
   const u=i/steps,t0=T.MathUtils.lerp(low,high,u),t1=T.MathUtils.lerp(nextLow,nextHigh,u)
   const cos0=Math.cos(t0),sin0=Math.sin(t0),cos1=Math.cos(t1),sin1=Math.sin(t1)
   const worn=patina?shade*(1+.072*Math.cos(4*t0)+.051*Math.sin(t0)+.031*Math.cos(6*t0)):shade
   this.vertex(a[0]*cos0,a[0]*sin0,a[1],radial*cos0,radial*sin0,axial,u,0,tile,worn)
   this.vertex(b[0]*cos1,b[0]*sin1,b[1],radial*cos1,radial*sin1,axial,u,1,tile,worn)
   if(i<steps){
    const j=first+i*2
    this.indices.push(j,j+2,j+3,j,j+3,j+1)
   }
  }
 }

 private face(points:readonly Point[],tile:Finish,shade:number,uv?:readonly (readonly [number,number])[]){
  const [a,b,c]=points,start=this.position.length/3
  const n=this.a.set(b[0]-a[0],b[1]-a[1],b[2]-a[2]).cross(this.b.set(c[0]-a[0],c[1]-a[1],c[2]-a[2])).normalize()
  for(let i=0;i<points.length;i++){
   const p=points[i]
   const [u,v]=uv?.[i]??[(i===1||i===2)?.91:.09,i>=2?.95:.05]
   this.vertex(...p,n.x,n.y,n.z,u,v,tile,shade)
  }
  for(let i=2;i<points.length;i++)this.indices.push(start,start+i-1,start+i)
 }

 // Chamfered solid fittings are embedded below their parent course. Lighting
 // inserts sit in a machined recess or replace a panel in the strip itself.
 fitting(theta:number,width:number,points:readonly Edge[],tile:Finish,shade=1,insert?:Finish){
  const low=theta-width,high=theta+width,n=Math.ceil((high-low)/step)
  for(let i=0;i<points.length;i++){
   const a=points[i],b=points[(i+1)%points.length]
   if(insert!==undefined&&a[0]===b[0]&&a[0]!==points[0][0]){
    const glassLow=theta-width*.73,glassHigh=theta+width*.73
    this.strip(a,b,low,glassLow,1,tile,shade)
    this.strip(a,b,glassLow,glassHigh,n,insert,shade)
    this.strip(a,b,glassHigh,high,1,tile,shade)
   }else this.strip(a,b,low,high,n,tile,shade)
  }
  const side=(angle:number)=>points.map(([r,z])=>this.point(angle,r,z))
  this.face(side(low),tile,shade*.8)
  this.face(side(high).reverse(),tile,shade*.8)
 }

 plate(theta:number,width:number,r0:number,r1:number,z0:number,z1:number,tile:Finish,shade=1,bevel=80,insert?:Finish){
  const edge:Edge[]=[[r0,z0],[r1,z0+bevel],[r1,z1-bevel],[r0,z1]]
  this.fitting(theta,width,r1>r0?edge:edge.reverse(),tile,shade,insert)
 }

 // A docking apron rises from the hull, then its chamfered lip turns inward
 // to an equipment deck. The sides and floor join along their actual edges.
 berth(theta:number,z:number,shade:number){
  const outline:readonly (readonly [number,number])[]=[
   [-.59,-1],[.59,-1],[1,-.60],[1,.60],[.59,1],[-.59,1],[-1,.60],[-1,-.60],
  ]
  const stages:readonly (readonly [number,number,number,Finish,number])[]=[
   [5690,.077,548,armor,.72],[5975,.072,482,armor,.94],[6033,.061,425,ring,1.02],
   [6033,.054,380,lip,.86],[5990,.048,353,ring,.64],[5850,.042,321,ring,.64],
  ]
  const rings=stages.map(([r,width,length])=>outline.map(([u,v])=>this.point(theta+u*width,r,z+v*length)))
  for(let stage=1;stage<rings.length;stage++){
   const outer=rings[stage-1],inner=rings[stage],[,,,tile,light]=stages[stage-1]
   for(let i=0;i<outline.length;i++){
    const j=(i+1)%outline.length
    this.face([outer[i],outer[j],inner[j],inner[i]],tile,shade*light)
   }
  }
  this.face(rings[rings.length-1],finish.dock,shade*.68,outline.map(([u,v])=>[.5+.49*u,.5+.49*v]))
 }

 // Long armor lobes flare on approach to the collars. The pointed ends
 // are sunk into the underlying armor and the shoulders are separate faces.
 keel(theta:number,courses:readonly Armor[],tile:Finish,shade=1,grooved=false){
  for(let i=1;i<courses.length;i++){
   const [z0,r0,w0,b0]=courses[i-1],[z1,r1,w1,b1]=courses[i]
   const widthSteps=Math.ceil(2*Math.max(w0,w1)/step)
   if(grooved){
    const depth=62,g0=w0*.22,g1=w1*.22,f0=g0*.55,f1=g1*.55
    const steps=Math.ceil(widthSteps*.5)
    this.strip([r0,z0],[r1,z1],theta-w0,theta-g0,steps,tile,shade,theta-w1,theta-g1)
    this.strip([r0,z0],[r1,z1],theta+g0,theta+w0,steps,tile,shade,theta+g1,theta+w1)
    this.strip([r0-depth,z0],[r1-depth,z1],theta-f0,theta+f0,1,shell,shade*.51,theta-f1,theta+f1)
    this.face([this.point(theta-g0,r0,z0),this.point(theta-f0,r0-depth,z0),
     this.point(theta-f1,r1-depth,z1),this.point(theta-g1,r1,z1)],ring,shade*.69)
    this.face([this.point(theta+f0,r0-depth,z0),this.point(theta+g0,r0,z0),
     this.point(theta+g1,r1,z1),this.point(theta+f1,r1-depth,z1)],ring,shade*.76)
   }else this.strip([r0,z0],[r1,z1],theta-w0,theta+w0,widthSteps,tile,shade,theta-w1,theta+w1)
   this.face([this.point(theta-w0,b0,z0),this.point(theta-w0,r0,z0),
    this.point(theta-w1,r1,z1),this.point(theta-w1,b1,z1)],ring,shade*.64)
   this.face([this.point(theta+w1,b1,z1),this.point(theta+w1,r1,z1),
    this.point(theta+w0,r0,z0),this.point(theta+w0,b0,z0)],ring,shade*.71)
  }
 }

 private courses(courses:readonly Course[],inward=false){
  for(let i=1;i<courses.length;i++){
   const [z0,r0,tile,shade=1]=courses[i-1],[z1,r1]=courses[i]
   const a:Edge=[r0,z0],b:Edge=[r1,z1]
   for(let j=0;j<sectors;j++){
    const low=j*sector,high=(j+1)*sector
    this.strip(inward?b:a,inward?a:b,low,high,tessellation,tile,shade,low,high,true)
   }
  }
 }

 body(){
  this.courses(outside)
  this.courses(mouth)
  this.courses(inside,true)
 }

 rotateHalf(){
  const vertices=this.position.length/3,indices=this.indices.length
  for(let i=0;i<vertices;i++){
   const p=i*3,uv=i*2
   this.position.push(-this.position[p],this.position[p+1],-this.position[p+2])
   this.normal.push(-this.normal[p],this.normal[p+1],-this.normal[p+2])
   this.color.push(this.color[p],this.color[p+1],this.color[p+2])
   this.uv.push(this.uv[uv],this.uv[uv+1])
  }
  for(let i=0;i<indices;i++)this.indices.push(this.indices[i]+vertices)
 }

 geometry(){
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(this.position,3))
  g.setAttribute('normal',new T.Float32BufferAttribute(this.normal,3))
  g.setAttribute('uv',new T.Float32BufferAttribute(this.uv,2))
  g.setAttribute('color',new T.Float32BufferAttribute(this.color,3))
  g.setIndex(this.indices)
  g.computeBoundingSphere()
  return g
 }
}

const flutes:readonly Armor[]=[
 [1100,5900,.016,5800],[1500,6100,.050,5710],[2050,6210,.065,5680],
 [4340,6260,.065,5710],[5140,6320,.080,5800],[5770,6355,.082,5880],
 [6180,6270,.061,5930],[6570,6124,.027,6070],
]
const ducts:readonly Armor[]=[
 [7580,6070,.014,5890],[8020,6240,.052,5960],[8870,6210,.055,5910],
 [9460,6170,.056,5860],[10130,6070,.045,5800],[10890,5730,.02,5620],
]
const bastion:readonly Armor[]=[
 [1710,6130,.018,6080],[1900,6270,.046,6100],[2180,6330,.052,6160],
 [3820,6345,.052,6190],[4280,6385,.040,6235],[5690,6391,.040,6285],
 [5830,6355,.033,6270],[6160,6246,.012,6130],
]
const crown:readonly Armor[]=[
 [8030,6236,.016,6090],[8290,6340,.037,6180],[8480,6353,.038,6200],
 [8970,6353,.039,6170],[9210,6260,.025,6140],[9750,6110,.016,6000],
]

function exterior(hull:Hull){
 for(let i=0;i<sectors;i++){
  const theta=(i+.5)*sector,shade=.90+.11*Math.cos(i*2.13)+.05*Math.cos(i*3.4)
  if(i%2===0){
   hull.keel(theta,flutes,armor,shade,i%6!==0)
   hull.keel(theta,ducts,armor,shade)
   if(i%6===0){
    hull.keel(theta,bastion,armor,shade*1.04)
    hull.keel(theta,crown,armor,shade*1.05)
    for(const z of [2392,2896,3436]){
     hull.plate(theta,.029,6300,6370,z,z+130,ring,.88,40)
    }
    hull.plate(theta,.028,6348,6395,8550,8835,service,.92,52)
   }else{
    hull.plate(theta,.023,6125,6305,8930,9260,service,.86,58)
    hull.plate(theta,.033,6180,6360,5220,5720,ring,shade,94)
   }
   hull.plate(theta,.036,6080,6290,7080,7380,armor,.85,69)
   for(const [z,root,face,angle] of [[2220,6167,6275,.056],[4540,6240,6332,.052],
    [8145,6168,6290,.044],[9570,6110,6225,.044]]){
    hull.plate(theta-angle,.007,root,face,z,z+92,service,.93,21)
    if(i%6===0)hull.plate(theta+angle,.007,root,face,z+112,z+203,service,.81,21)
   }
  }else{
   if(i%6===1)hull.berth(theta,2845,shade)
   else hull.plate(theta,.064,5700,5940,2360,3340,armor,shade,164)
   hull.plate(theta,.045,5730,5990,4075,4570,armor,shade,105)
   const habitation=i%4===3
   hull.plate(theta,.034,5830,6050,9220,10110,shell,shade,130,habitation?finish.windows:undefined)
   for(const z of [2870,9470]){
    const root=z<5000?5730:5880
    hull.plate(theta-.068,.010,root,root+130,z,z+470,ring,.82,80)
    hull.plate(theta+.068,.010,root,root+130,z,z+470,ring,.82,80)
   }
   for(const z of [2505,2795,3060,9380,9710]){
    if((i%6===1&&z<5000)||(habitation&&z>5000))continue
    const root=z<5000?5900:6010
    hull.plate(theta,.021,root,root+74,z,z+102,service,.83,26)
   }
  }
  hull.plate(theta,.036,5675,5920,10995,11205,armor,.86,38,i%6<2?finish.beacon:undefined)
  if(i%3!==2){
   hull.plate(theta,.035,5920,6115,6750,7000,service,.92,52)
   hull.plate(theta+.074,.013,5890,6010,9730,9840,service,.72,28)
  }
  if(i%3===0){
   const outline:Edge[]=[[4785,11824],[5140,11908],[5140,11996],[4848,11982]]
   hull.fitting(theta,.027,outline,armor,1.08)
  }
 }
}

function sanctuary(hull:Hull){
 for(let i=0;i<sectors;i++){
  const theta=(i+.5)*sector
  // Inward-facing buttresses narrow the structural courses into a nave.
  // The throat stays clear even across the chord of every fitted lamp.
  const brackets=[
   [3500,4100,4630,4313,108],[5990,6630,4655,4308,132],[8745,9360,4510,4323,118],
   [10730,11280,4790,4518,115],
  ]
  for(const [lo,hi,back,front,bevel] of brackets){
   if(i%2===0){
    hull.plate(theta,.034,back,front,lo,hi,rib,1.03,bevel)
    hull.plate(theta+.056,.009,back,front+48,lo+86,hi-86,lip,.93,55)
    hull.plate(theta-.056,.009,back,front+48,lo+86,hi-86,lip,.93,55)
   }
   if(i%2===1){
    const lightBack=front+188
    hull.plate(theta,.074,lightBack,front,lo+bevel+20,hi-bevel-20,ring,.81,64,glass)
    const center=(lo+hi)*.5
    for(const k of [-1,1]){
     hull.plate(theta+k*.076,.010,lightBack+32,front+19,center-138,center+138,rib,.92,35)
    }
   }
  }
  if(i%3!==2){
   hull.plate(theta,.063,4773,4590,11330,11690,lip,1.03,72,glass)
  }
  if(i%2===0)for(const [lo,hi] of [[1060,3020],[4530,5750],[6960,8250],[9660,10420]]){
   hull.plate(theta,.026,4750,4565,lo,hi,rib,.95,153)
   hull.plate(theta-.047,.009,4755,4615,lo+80,hi-80,service,.93,103)
  }
 }
}

export function forgeHull(){
 const hull=new Hull()
 hull.body()
 exterior(hull)
 sanctuary(hull)
 hull.rotateHalf()
 return hull.geometry()
}
