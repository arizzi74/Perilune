import * as T from 'three'
import {isGiant} from '../sim/world'
import {Flight} from '../sim/flight'
import {v,V,Q,TAU,clamp,orient,smooth} from '../sim/math'
import {collarRadius,splashAge} from './splashdown'
import {standard} from './model'

// Keep each repeated part indexed. An opening canopy only adds a few
// templates and their transforms, including the hundreds of seam segments.
function batch(parent:T.Group,geometry:T.BufferGeometry,material:T.Material,count:number,shadow=false){
 const mesh=new T.InstancedMesh(geometry,material,count)
 mesh.receiveShadow=true;mesh.castShadow=shadow
 parent.add(mesh)
 return mesh
}
function tubes(parent:T.Group,material:T.Material,count:number,sides:number,shadow=false){
 const mesh=batch(parent,new T.CylinderGeometry(1,1,1,sides),material,count,shadow)
 const axis=v(0,1),mid=v(),segment=v(),scale=v(),q=new Q(),m=new T.Matrix4()
 function fit(i:number,start:V,end:V,radius:number){
  mid.lerpVectors(start,end,.5)
  segment.subVectors(end,start)
  scale.set(radius,segment.length(),radius)
  q.setFromUnitVectors(axis,segment.normalize())
  mesh.setMatrixAt(i,m.compose(mid,q,scale))
 }
 return {mesh,fit}
}

const gores=32,span=1.46,vent=.108
function panel(r:number){
 const geo=new T.SphereGeometry(r,5,11,0,TAU/gores,vent,span-vent)
 geo.scale(1,.591,1);geo.rotateX(-Math.PI/2)
 const pos=geo.getAttribute('position'),uv=geo.getAttribute('uv')
 for(let j=0;j<pos.count;j++){
  const u=uv.getX(j),t=uv.getY(j)
  const billow=.044*Math.sin(u*Math.PI)*Math.pow(Math.max(.01,1-t),.34)
  pos.setXYZ(j,pos.getX(j)*(1+billow),pos.getY(j)*(1+billow),pos.getZ(j)-r*billow)
 }
 geo.computeVertexNormals()
 return geo
}

// A clustered canopy with stitched gores, open apex vents, skirts, suspension
// lines and bridles. The smaller Jovian chute uses a distinct tether length.
function chutes(count:number,r:number,length:number,offset:number){
 const group=new T.Group(),fabric=new T.Group()
 group.add(fabric)
 const silk=standard(0xfff9ea,.015,.88,{side:T.DoubleSide,emissive:0x151410})
 const red=standard(0xe84624,.035,.76,{side:T.DoubleSide,emissive:0x180401})
 const seam=standard(0x653f33,.02,.94)
 const line=standard(0xede7df,.17,.73,{emissive:0x090908})
 const harness:{root:V,joint:V,radius:number}[]=[]
 const gore=panel(r),total=count*gores
 const cream=batch(fabric,gore,silk,total/2)
 const scarlet=batch(fabric,gore,red,total/2)
 const seams=tubes(fabric,seam,total*5,4)
 const suspension=tubes(fabric,line,total,5)
 const hubs=batch(fabric,new T.SphereGeometry(.138,12,8),seam,count)
 const skirts=batch(fabric,new T.TorusGeometry(r*Math.sin(span),.066,6,64),line,count)
 const vents=batch(fabric,new T.TorusGeometry(r*Math.sin(vent),.078,6,48),seam,count)
 const m=new T.Matrix4(),start=v(),end=v()
 let light=0,dark=0
 for(let k=0;k<count;k++){
  const phi=k*TAU/count+(count===3?.34:0)
  const dx=Math.cos(phi),dy=Math.sin(phi)
  const x=dx*offset,y=dy*offset,z=-length-1.6*Math.sin(phi)
  const joint=count===1?v(0,0,-13):v(dx*3.1,dy*3.1,-13)
  // The lower bridle ends live on the hull. The upper ends move with
  // the suspension lines, including while the skirts are still opening.
  harness.push(
   {root:v(1.93*dx,(dy<0?1.46:1.64)*dy,-3.47),joint,radius:.084},
   {root:v(2.05*dx*(count===1?-1:1),(dy<0?1.48:1.77)*dy,-1.07),joint,radius:.065}
  )
  hubs.setMatrixAt(k,m.makeTranslation(joint))
  skirts.setMatrixAt(k,m.makeTranslation(x,y,z-r*.591*Math.cos(span)))
  vents.setMatrixAt(k,m.makeTranslation(x,y,z-r*.591*Math.cos(vent)))
  for(let i=0;i<gores;i++){
   const a=i*TAU/gores,j=k*gores+i
   const edge=(p:V,t:number)=>p.set(x-r*Math.cos(a)*Math.sin(t),y+r*Math.sin(a)*Math.sin(t),z-r*.591*Math.cos(t))
   // SphereGeometry starts at -X and sweeps toward +Y after its tilt.
   m.makeRotationZ(-a).setPosition(x,y,z)
   if((i%8>=4)!==(k===1))scarlet.setMatrixAt(dark++,m)
   else cream.setMatrixAt(light++,m)
   suspension.fit(j,joint,edge(end,span),r>10?.039:.023)
   for(let h=0;h<5;h++){
    const beta=vent+(span-vent)*h/5
    seams.fit(j*5+h,edge(start,beta),edge(end,beta+(span-vent)/5),.026)
   }
  }
 }
 const bridles=tubes(group,standard(0xffffff,.12,.65),harness.length,8)
 bridles.mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
 bridles.mesh.boundingSphere=new T.Sphere(v(),14)
 harness.forEach((_,i)=>bridles.mesh.setColorAt(i,new T.Color(i%2?0xede7df:0x36333a)))
 function fit(open:number,hullToChute:Q){
  fabric.scale.set(open,open,.8+open*.2)
  for(let i=0;i<harness.length;i++){
   const {root,joint,radius}=harness[i]
   start.copy(root).applyQuaternion(hullToChute)
   end.copy(joint).multiply(fabric.scale)
   bridles.fit(i,start,end,radius)
  }
  bridles.mesh.instanceMatrix.needsUpdate=true
 }
 return {group,fit}
}

function flotation(){
 const group=new T.Group()
 group.name='PL-01 recovery collar'
 const fabric=standard(0xf76912,.075,.68,{emissive:0x270c02})
 const rubber=standard(0x1d2126,.085,.70)
 const bright=standard(0xf4ebda,.12,.43,{emissive:0x161611})
 const light=new T.MeshBasicMaterial({color:0xffe6b2}),lampColor=light.color.clone()
 const r=collarRadius(1),tube=1.08,z=7.1,steps=96
 // One indexed template per material. The deflated tube first unfolds
 // radially, then takes on its round cross-section as the chambers fill.
 const ring=(radius:number,w:number,sides:number,material:T.Material)=>{
  const geometry=new T.TorusGeometry(radius,w,sides,steps)
  const mesh=new T.Mesh(geometry,material)
  mesh.receiveShadow=mesh.castShadow=true
  group.add(mesh)
  const pos=geometry.attributes.position as T.BufferAttribute
  const normals=geometry.attributes.normal as T.BufferAttribute
  pos.setUsage(T.DynamicDrawUsage);normals.setUsage(T.DynamicDrawUsage)
  const profile=Array.from({length:sides+1},(_,i)=>v(Math.cos(i*TAU/sides),Math.sin(i*TAU/sides)))
  return {pos,normals,profile,w}
 }
 const bags=ring(r,tube,20,fabric)
 const rim=ring(r+tube,.051,6,rubber)
 const tape=ring(r+.50,.044,6,bright)
 const band=new T.TorusGeometry(tube,.078,6,24)
 const darkBands=batch(group,band,rubber,16,true),lightBands=batch(group,band,bright,8,true)
 const cables=tubes(group,rubber,8,8,true),posts=tubes(group,rubber,8,12,true)
 const lamps=batch(group,new T.SphereGeometry(.088,12,8),light,8,true)
 const straps=[darkBands,lightBands,cables.mesh,posts.mesh,lamps]
 const skins=[bags,rim,tape]
 // Reserve the fully inflated bounds, including when a replay first
 // visits the folded state. No geometry is allocated on subsequent runs.
 for(const mesh of group.children as T.Mesh[]){
  if(mesh instanceof T.InstancedMesh){
   mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
   mesh.boundingSphere=new T.Sphere(v(0,0,z),8)
  }else mesh.geometry.boundingSphere=new T.Sphere(v(0,0,z),8)
 }
 const axis=v(0,0,1),a=v(),b=v(),scale=v(),m=new T.Matrix4()
 const samples=Array.from({length:steps+1},(_,i)=>{
  const angle=i*TAU/steps
  // Eight fill points, one per riser. Fabric between straps bulges a
  // little under pressure while the webbing limits its circumference.
  return {dx:Math.cos(angle),dy:Math.sin(angle),delay:.083*Math.sin(4*angle)**2,
   bulge:.027*Math.sin(12*angle)**2}
 })
 let last=-1
 function inflate(age:number){
  const time=Math.min(age,1.1)
  if(time===last)return
  last=time
  const web=.006+.994*smooth(time,.015,.27)
  light.color.copy(lampColor).multiplyScalar(smooth(time,.15,.68))
  let dark=0
  for(let i=0;i<=steps;i++){
   const {dx,dy,delay,bulge}=samples[i]
   const t=time-delay,reach=smooth(t,0,.61),fill=smooth(t,.03,.99)
   const radius=collarRadius(t),height=z-.14*(1-reach)
   const width=.008+.48*reach+(.512+bulge)*fill
   const depth=.008+.094*reach+(.898+bulge)*fill
   for(const ring of skins){
    const outside=ring===rim,reflector=ring===tape
    const centre=radius+(outside?tube:reflector?.50:0)*width
    const level=height-(reflector?.95:0)*depth
    for(let j=0;j<ring.profile.length;j++){
     const {x,y}=ring.profile[j],k=j*(steps+1)+i
     const radial=centre+x*width*ring.w
     ring.pos.setXYZ(k,radial*dx,radial*dy,level+y*depth*ring.w)
     const mag=1/Math.sqrt(depth*depth*x*x+width*width*y*y)
     ring.normals.setXYZ(k,x*depth*mag*dx,x*depth*mag*dy,y*width*mag)
    }
   }
   if(i%4||i===steps)continue
   m.makeBasis(a.set(dx,dy,0),axis,b.set(dy,-dx,0))
    .scale(scale.set(width,depth,web)).setPosition(radius*dx,radius*dy,height)
   if(i%12===0){
    const j=i/12
    lightBands.setMatrixAt(j,m)
    const tip=radius-.48*width
    cables.fit(j,a.set(1.37*dx,1.35*dy,4.2),b.set(tip*dx,tip*dy,height-.88*depth),.083*web)
    posts.fit(j,a.set(radius*dx,radius*dy,height-1.05*depth),b.set(radius*dx,radius*dy,height-1.22*depth),.11*web)
    lamps.setMatrixAt(j,m.makeScale(web,web,web).setPosition(radius*dx,radius*dy,height-1.28*depth))
   }else darkBands.setMatrixAt(dark++,m)
  }
  for(const mesh of straps)mesh.instanceMatrix.needsUpdate=true
  for(const skin of skins)skin.pos.needsUpdate=skin.normals.needsUpdate=true
 }
 return {group,inflate}
}

export class Recovery{
 group=new T.Group()
 private main?:ReturnType<typeof chutes>
 private small?:ReturnType<typeof chutes>
 private jovian?:ReturnType<typeof chutes>
 private floats?:ReturnType<typeof flotation>
 private carrier?:Flight['s']
 private wind=new Q()
 private rotation=new Q()
 private axis=v()
 private prior=v()
 constructor(private hull:T.Group){}
 update(f:Flight){
  const {s,d}=f
  const water=s.onGround&&d.water
  if(water&&!this.floats){this.floats=flotation();this.hull.add(this.floats.group)}
  if(this.floats){
   this.floats.group.visible=water
   if(water)this.floats.inflate(splashAge(f))
  }
  this.group.visible=!s.onGround&&s.chuteStage>0&&s.chute>.004
  if(!this.group.visible){this.carrier=undefined;return}
  // Match the two drag-area classes in aero(). Worlds with a surface use
  // the two drogues and three mains. Gas giants use one smaller canopy.
  const single=isGiant(d.id)
  const large=!single&&s.chuteStage===2
  const drogue=!single&&s.chuteStage===1
  if(large&&!this.main){this.main=chutes(3,22.9,57,26.8);this.group.add(this.main.group)}
  if(drogue&&!this.small){this.small=chutes(2,5.48,30,7.75);this.group.add(this.small.group)}
  if(single&&!this.jovian){this.jovian=chutes(1,9.1,32,0);this.group.add(this.jovian.group)}
  if(this.main)this.main.group.visible=large
  if(this.small)this.small.group.visible=drogue
  if(this.jovian)this.jovian.group.visible=single
  const canopy=large?this.main:drogue?this.small:single?this.jovian:null
  if(canopy){
   // Transport the canopy frame with the same relative wind as aero().
   // Starting from local vertical gives a stable roll even in horizontal
   // flow. At zero airspeed keep the last direction until flow resumes.
   if(this.carrier!==s){
    this.carrier=s
    this.wind.copy(orient(d.n,d.east.clone().negate()))
   }
   if(d.airspeed>.05){
    this.axis.copy(d.flow).normalize().negate()
    this.prior.set(0,0,-1).applyQuaternion(this.wind)
    this.wind.premultiply(this.rotation.setFromUnitVectors(this.prior,this.axis)).normalize()
   }
   this.group.quaternion.copy(this.wind)
   this.group.rotateZ(.066*Math.cos(f.clock*.52))
   const open=clamp(Math.sqrt(s.chute/(drogue?.029:1)))
   canopy.fit(open,this.rotation.copy(this.group.quaternion).invert().multiply(s.q))
  }
 }
}
