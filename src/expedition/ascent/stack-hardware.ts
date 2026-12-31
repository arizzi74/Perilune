import * as T from 'three'
import {TAU} from '../../sim/math'
import {Parts,standard,type P} from '../../view/model'
import {shipMaterials,type ShipMaterials} from '../../view/starship-materials'
import {chill} from './stack-skin'

const half=Math.PI*.5
export const radial=(a:number,r:number,z:number,x=0):P=>[
 r*Math.sin(a)+x*Math.cos(a),r*Math.cos(a)-x*Math.sin(a),z
]
const yaw=(a:number):P=>[0,0,-a]
function barrel(p:Parts,shell:T.MeshStandardMaterial,mobile:boolean){
 const g=new T.CylinderGeometry(4.49,4.49,67.17,mobile?72:120,1,true)
 g.rotateX(half)
 const uv=g.getAttribute('uv'),pos=g.getAttribute('position')
 for(let i=0;i<uv.count;i++)uv.setXY(i,uv.getX(i)*TAU*4.5,pos.getZ(i))
 p.record(g,shell)
}

// Interstage open lattice in six sectors. The upper engines fire against
// the dished heat shield on the forward dome before the stacks release.
function interstage(p:Parts,m:ShipMaterials,shield:T.MeshStandardMaterial,mobile:boolean){
 const collar=(z:number,d:number,r:number,w:number,mat:T.Material)=>{
  const profile=[[r-w,z],[r-.02,z],[r,z+.02],[r,z+d-.02],[r-.02,z+d],[r-w,z+d],[r-w,z]]
  p.record(new T.LatheGeometry(profile.map(([r,s])=>new T.Vector2(r,s)),96).rotateX(half),mat)
 }
 collar(-35.5,.161,4.491,.265,m.steel)
 collar(-34.595,.063,4.474,.102,m.gunmetal)
 collar(-33.745,.182,4.508,.317,m.steel)
 collar(-33.62,.052,4.532,.083,m.graphite)
 collar(-33.54,.116,4.511,.112,m.gunmetal)
 // Two shallow pill-ended openings per upright with a central brace.
 for(let i=0;i<72;i++){
  const a=TAU*i/72,main=i%12===0
  p.box([main?.42:.093,.17,1.76],radial(a,4.392,-34.53),m.steel,0,yaw(a))
  if(main){
   p.box([.302,.069,1.53],radial(a,4.488,-34.518),m.gunmetal,0,yaw(a))
   p.box([.17,.053,1.04],radial(a,4.536,-34.54),m.steel,0,yaw(a))
   for(const z of [-35.12,-33.95])p.box([.219,.136,.069],radial(a,4.54,z),m.steel,0,yaw(a))
  }else if(!mobile){
   for(const z of [-35.305,-33.783])p.box([.16,.146,.1],radial(a,4.389,z),m.steel,0,yaw(a))
  }
 }
 const dome=[[0,-34.918],[.54,-34.918],[.69,-34.897],[1.84,-34.746],[2.5,-34.58],
  [3.03,-34.37],[3.75,-33.99],[4.12,-33.792],[4.31,-33.57],[4.49,-33.55]]
 p.record(new T.LatheGeometry(dome.map(([r,z])=>new T.Vector2(r,z)),72).rotateX(half),shield)
 for(let i=0;i<24;i++){
  const a=i/24*TAU
  for(const [j,k] of [[1,3],[3,5],[5,7],[7,8]]){
   const [r,z]=dome[j],[s,t]=dome[k]
   p.tube(radial(a,r,z),radial(a,s,t),.019,m.gunmetal,4,.025,true)
  }
 }
 p.rim([0,0,-34.922],.501,.037,m.gunmetal)
 p.rim([0,0,-34.581],2.485,.024,m.steel,undefined,64)
 // The fluted avionics section is structural, not a row of painted lines.
 for(let i=0;i<96;i++){
  const a=i*TAU/96
  p.box([.089,.094,4.482],radial(a,4.52,-31.167),m.steel,0,yaw(a))
  p.box([.132,.089,.147],radial(a,4.525,-33.309),m.gunmetal,0,yaw(a))
 }
 p.rim([0,0,-28.947],4.488,.042,m.gunmetal,undefined,80)
 for(let i=0;i<6;i++){
  const a=TAU*i/6
  p.box([.674,.205,.937],radial(a,4.529,-32.017),m.gunmetal,0,yaw(a))
  p.box([.528,.239,.417],radial(a,4.699,-32.145),m.steel,0,yaw(a))
  for(const j of [-1,1])p.tube(radial(a,4.613,-31.647,.182*j),radial(a,4.826,-32.102,.182*j),.054,m.steel,8)
 }
}

function services(p:Parts,m:ShipMaterials,mobile:boolean){
 for(const a of [-.137,Math.PI-.137]){
  const offset=a<0?1:-1
  const ends=[-32.21,-28.38,29.24,31.1]
  for(const s of [-1,1]){
   const axis=a+.02*s
   p.tube(radial(axis,4.555,ends[1]),radial(axis,4.555,ends[2]),.072,m.gunmetal,9)
   p.tube(radial(axis+.16*offset,4.325,ends[0]),radial(axis,4.555,ends[1]),.072,m.steel,8)
   p.tube(radial(axis,4.555,ends[2]),radial(axis-.08*offset,4.62,ends[3]),.072,m.steel,8)
  }
  for(let i=0;i<44;i++){
   const z=-28.18+i*1.325
   p.box([.468,.102,.056],radial(a,4.605,z),m.steel,0,yaw(a))
   if(i%3===0)p.box([.435,.193,.18],radial(a,4.547,z-.127),m.gunmetal,0,yaw(a))
   // Doubler plates and paired saddle clamps at the exposed aft ends.
   if(z>19){
    p.box([.548,.061,.282],radial(a,4.491,z),m.gunmetal,0,yaw(a))
    for(const s of [-1,1]){
     p.box([.055,.128,.071],radial(a,4.567,z,s*.208),m.steel,0,yaw(a))
     p.tube(radial(a,4.656,z,s*.18),radial(a,4.682,z,s*.18),.027,m.gunmetal,6)
    }
   }
  }
  for(const z of [-28.8,-11.6,-6.62,15.52,29.75]){
   const axis=a+.129*offset
   p.tube(radial(axis,4.431,z),radial(axis,4.566,z),.339,m.steel,16,.311)
   p.tube(radial(axis,4.562,z),radial(axis,4.59,z),.249,m.graphite,16)
   p.tube(radial(axis,4.585,z),radial(axis,4.62,z),.191,m.gunmetal,16)
  }
 }
 // Stringers give way to four long, angular chines over the aft hardware.
 // Each pair of facets forms a ridge at the leading edge.
 for(let i=0;i<4;i++){
  const a=(i+.5)*half
  const section=(z:number,w:number,h:number)=>[[-w,0],[-w,h*.87],[-w*.69,h],[w*.67,h],[w,h*.87],[w,0]]
   .map(([x,y])=>radial(a,4.47+y,z,x))
  const rows=[section(11.08,.102,.01),section(12.947,.608,1.048),
   section(30.922,.608,1.048),section(32.461,.584,.842),section(33.625,.478,.421)]
  const skin=new T.BufferGeometry(),pts:number[]=[],tex:number[]=[]
  const tri=(s:P,t:P,u:P)=>{
   pts.push(...s,...t,...u)
   // UV island outside the cryogenic barrel. The chines stay dry.
   for(const [x,y,z] of [s,t,u])tex.push(31+x*Math.cos(a)-y*Math.sin(a),z)
  }
  for(let k=1;k<rows.length;k++){
   const u=rows[k-1],w=rows[k]
   for(let j=0;j+1<u.length;j++){
    tri(u[j],w[j],w[j+1]);tri(u[j],w[j+1],u[j+1])
   }
  }
  skin.setAttribute('position',new T.Float32BufferAttribute(pts,3))
  skin.setAttribute('uv',new T.Float32BufferAttribute(tex,2))
  skin.computeVertexNormals()
  p.record(skin,m.alloy)
  p.box([.867,.149,.21],radial(a,5.447,12.987),m.graphite,0,yaw(a))
  p.box([1.142,.907,.282],radial(a,4.945,31.207),m.gunmetal,0,yaw(a))
  p.box([.772,.497,.279],radial(a,4.643,33.607),m.graphite,0,yaw(a))
  for(let k=0;k<8;k++){
   const z=13.249+k*2.452
   p.box([.817,.023,.024],radial(a,5.516,z),m.gunmetal,0,yaw(a))
   if(!mobile)for(const s of [-1,1])p.box([.032,1,.028],radial(a,4.9,z,.61*s),m.gunmetal,0,yaw(a))
  }
 }
 // East/west lugs, guides and service panels.
 for(const a of [half,-half]){
  p.box([.647,.26,6.314],radial(a,4.5,-28.725),m.gunmetal,0,yaw(a))
  p.box([.421,.187,6.229],radial(a,4.615,-28.725),m.steel,0,yaw(a))
  p.box([.814,.548,.976],radial(a,4.636,-31.736),m.gunmetal,0,yaw(a))
  p.tube(radial(a,4.694,-31.853),radial(a,5.151,-31.853),.231,m.steel,12,.147)
 }
 for(let i=0;i<12;i++){
  const a=(i+.5)*TAU/12
  p.box([.58,.075,.742],radial(a,4.504,31.853),m.gunmetal,0,yaw(a))
  p.box([.467,.088,.624],radial(a,4.546,31.835),m.steel,0,yaw(a))
  p.box([.34,.067,.129],radial(a,4.596,31.749),m.graphite,0,yaw(a))
 }
}

// Two crossed sets of thin vertical spars, including the scalloped exposed
// edge. A single shared lattice is instanced at the four radial pivots.
function grid(p:Parts,m:ShipMaterials,mobile:boolean){
 const iron=standard(0x424044,.55,.44),lattice=new Parts()
 const chord=1.278,span=3.536,step=chord*2/5
 const crossbar=(x:number,y:number,u:number,w:number,d:number,h:number,z=0)=>{
  const angle=Math.atan2(w-y,u-x)
  lattice.box([Math.hypot(u-x,w-y),d,h],[(x+u)/2,(y+w)/2,z],iron,0,[0,0,angle])
 }
 for(const s of [-1,1]){
  // The crossing spars are staggered through the depth of the fin.
  for(let i=-5;i<10;i++){
   const k=i*step
   const x0=Math.max(0,-k),x1=Math.min(2*chord,span-k)
   if(x1-x0>.01)crossbar((x0-chord)*s,k+x0,(x1-chord)*s,k+x1,.035,.365,s*.04)
  }
  crossbar(chord*s,0,chord*s,span,.097,.552)
  crossbar(0,0,chord*s,1.073,.121,.561,s*.0125)
  crossbar(chord*s,.114,chord*s,span-.091,.109,.036,-.268)
 }
 for(const y of [0,span]){
  crossbar(-chord,y,chord,y,.107,.415,-.071)
  const n=mobile?3:6,edge=chord-.014
  for(let i=0;i<5*n;i++){
   const h=.14+.117*(1-Math.sin(Math.PI*((i+.5)%n)/n))
   crossbar(-edge+2*edge*i/(5*n),y,-edge+2*edge*(i+1)/(5*n),y,.099,h,h/2+.116)
  }
 }
 const bin=new T.Group()
 lattice.finish(bin)
 const blade=new T.InstancedMesh((bin.children[0] as T.Mesh).geometry,iron,4)
 blade.name='Four pivoting grid fins';blade.castShadow=blade.receiveShadow=true
 blade.instanceMatrix.setUsage(T.DynamicDrawUsage)
 for(let i=0;i<4;i++){
  const a=half*(i+.5)
  p.box([1.044,.291,1.149],radial(a,4.547,-31.467),m.gunmetal,0,yaw(a))
  for(const [r,t,h] of [[4.653,4.891,.446],[4.864,5.063,.31],[5.042,5.184,.21]]){
   p.tube(radial(a,r,-31.467),radial(a,t-.018,-31.467),h,m.gunmetal,16)
   p.tube(radial(a,t-.067,-31.467),radial(a,t,-31.467),h+.024,m.steel,16)
  }
  for(const s of [-1,1]){
   p.tube(radial(a,4.619,-31.015,s*.356),radial(a,5.137,-31.468,s*.465),.074,m.steel,7)
   p.tube(radial(a,4.586,-32.513,s*.356),radial(a,4.861,-31.714,s*.34),.091,m.gunmetal,7)
  }
 }
 const base=new T.Matrix4(),tilt=new T.Matrix4()
 let last=NaN
 function pitch(angle:number){
  if(angle===last)return
  last=angle
  for(let i=0;i<4;i++){
   const a=half*(i+.5)
   base.makeRotationZ(-a).setPosition(...radial(a,5.141,-31.467))
   blade.setMatrixAt(i,base.multiply(tilt.makeRotationY(Math.sin(a)*angle)))
  }
  blade.instanceMatrix.needsUpdate=true
  blade.boundingBox=blade.boundingSphere=null
 }
 pitch(0)
 return {blade,pitch}
}

export type Nozzle={p:P,r:number}
export function ports(upper:boolean):Nozzle[]{
 const list:Nozzle[]=[]
 if(upper){
  // Exact exit centres and skirt setbacks of view/starship-drive.ts.
  for(const vacuum of [false,true])for(let i=0;i<3;i++){
   const a=TAU*i/3+(vacuum?half:-half),arm=vacuum?2.761:.97
   list.push({p:[Math.cos(a)*arm,Math.sin(a)*arm,22.76+(vacuum?3.15:2.79)],r:vacuum?1.153:.664})
  }
 }else{
  for(const [count,arm,phase] of [[3,.898,0],[10,2.284,.5],[20,3.813,.5]]){
   for(let i=0;i<count;i++)list.push({p:radial((i+phase)*TAU/count,arm,35.5),r:.552})
  }
 }
 return list
}

function engines(p:Parts,m:ShipMaterials,mobile:boolean){
 p.tube([0,0,33.51],[0,0,33.69],4.49,m.graphite,80)
 p.tube([0,0,33.31],[0,0,33.733],4.515,m.gunmetal,80,4.464,true)
 p.tube([0,0,33.608],[0,0,33.718],3.08,m.gunmetal,66)
 for(const r of [1.654,3.034,4.441])p.rim([0,0,33.735],r,.067,m.steel,undefined,60)
 for(let i=0;i<20;i++){
  const a=i/20*TAU
  p.box([.118,1.456,.161],radial(a,3.743,33.734),m.steel,0,yaw(a))
  p.box([.43,.212,.58],radial(a,4.519,33.372),m.gunmetal,0,yaw(a))
  p.box([.344,.136,.083],radial(a,4.608,33.496),m.steel,0,yaw(a))
  p.box([.236,.118,.217],radial(a,4.647,33.284),m.graphite,0,yaw(a))
 }
 const bell=new Parts(),root=new T.Group()
 const lathe=(profile:number[][],mat:T.Material)=>{
  const pts=profile.map(([r,z])=>new T.Vector2(r,z))
  bell.record(new T.LatheGeometry(pts,mobile?12:18).rotateX(half),mat)
 }
 lathe([[.543,0],[.5,-.182],[.409,-.449],[.227,-.768],[.104,-.877],[.076,-.93],[0,-.974]],m.graphite)
 lathe([[.127,-.89],[.248,-.783],[.429,-.468],[.527,-.182],[.572,-.041],[.572,-.019],[.556,0],[.543,0]],m.gunmetal)
 lathe([[.183,-.825],[.221,-.773],[.267,-.773],[.245,-.841],[.183,-.825]].reverse(),m.steel)
 for(const [r,z] of [[.421,-.46],[.549,-.131],[.581,-.04]])bell.tube([0,0,z-.021],[0,0,z+.022],r,m.steel,14,r+.013,true)
 bell.tube([0,0,-1.936],[0,0,-1.517],.542,m.carbon,14,.513)
 bell.tube([0,0,-1.525],[0,0,-1.105],.494,m.gunmetal,14,.307,true)
 bell.tube([0,0,-1.146],[0,0,-1.074],.347,m.steel,14,.338,true)
 bell.tube([0,0,-1.081],[0,0,-.87],.304,m.gunmetal,14,.162,true)
 for(let i=0;i<(mobile?4:8);i++){
  const a=i*TAU/(mobile?4:8)
  bell.tube(radial(a,.469,-1.53),radial(a,.207,-.872),.024,m.steel,5,.029,true)
  bell.tube(radial(a,.207,-.872),radial(a,.436,-.488),.018,m.steel,4,.02,true)
 }
 bell.finish(root)
 const exits=ports(false),matrix=new T.Matrix4()
 return root.children.map(child=>{
  const part=child as T.Mesh
  const mesh=new T.InstancedMesh(part.geometry,part.material,exits.length)
  mesh.name='Raptor • 3 centre + 10 steering + 20 fixed';mesh.receiveShadow=true
  mesh.castShadow=part.material===m.gunmetal
  exits.forEach(({p},i)=>mesh.setMatrixAt(i,matrix.makeTranslation(...p)))
  return mesh
 })
}

export function buildBooster(parent:T.Group,noise:T.Texture,mobile:boolean){
 const hull=new Parts(),m=shipMaterials(),shield=standard(0x746b68,.54,.508)
 const ice=chill(m.alloy,noise,false)
 barrel(hull,m.alloy,mobile);interstage(hull,m,shield,mobile);services(hull,m,mobile)
 const {blade,pitch}=grid(hull,m,mobile)
 const array=engines(hull,m,mobile)
 hull.finish(parent)
 for(const mesh of parent.children)if(mesh instanceof T.Mesh){
  mesh.castShadow=mesh.material===m.alloy||mesh.material===m.steel||mesh.material===m.gunmetal
 }
 parent.add(blade,...array)
 return {ice,shield,pitch}
}
