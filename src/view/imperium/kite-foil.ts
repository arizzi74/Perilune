import * as T from 'three'
import {mix,smooth} from '../../sim/math'
import {bladeScale,sections,kiteSpan as span,strokeAngle,type KiteMotion} from '../../sim/kite-flight'
export {sections}

const spread=[-.23,.026,.267,.508]
const samples=24
const chord=[0,.18,.56,1]

// The separate terrain shadow pass reads these same moving vertices.
// Welding and caching their first pose would freeze the shadow at a
// random point of the stroke until the next landing.
export const foilShadows=new WeakMap<T.Mesh,{points:Float32Array,tri:Uint32Array,weight:number}>()

// Differential incidence around the hinge supplies roll. Adjacent
// eccentrics oppose one another with a short fore-to-aft phase delay.
function attitude(phase:number,i:number,a:number,fold:number,flare:number){
 const t=phase+(i%2)*Math.PI-i*.115
 const heave=Math.sin(t),rate=Math.cos(t)
 return {
  lift:mix(.128-.046*i,.144-.025*i,fold)+heave*a*strokeAngle+flare*.035,
  pitch:mix(.05,.178,fold)+Math.cos(t+.12)*a*.209+flare*.045,
  // The cantilever bends behind the root. The wrist starts to rotate
  // before stroke reversal while the outer foil is still catching up.
  bend:-a*(.683*rate+.16*heave),
  twist:a*.164*Math.cos(t-.4),
  rate
 }
}

// Preserve the full static mesh for close inspection. Vertex deflection
// is relative to immutable rest coordinates, never the previous frame.
function flexPanel(mesh:T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>){
 const original=mesh.material,film=original.clone()
 film.transparent=true;film.depthWrite=false
 const shape=mesh.geometry=mesh.geometry.clone()
 const p=shape.getAttribute('position') as T.BufferAttribute
 const n=shape.getAttribute('normal') as T.BufferAttribute
 const shadow={points:p.array as Float32Array,tri:Uint32Array.from({length:p.count},(_,i)=>i),weight:255}
 foilShadows.set(mesh,shadow)
 const points=p.array.slice(),normals=n.array.slice()
 p.setUsage(T.DynamicDrawUsage);n.setUsage(T.DynamicDrawUsage)
 shape.computeBoundingSphere()
 shape.boundingSphere!.radius+=1.3
 let moving=false
 return (bend:number,twist:number,alpha:number)=>{
  if(!moving&&!bend&&!twist)return
  moving=!!(bend||twist)
  mesh.material=alpha<1?film:original
  film.opacity=alpha
  shadow.weight=alpha<1?0:255
  // A razor-sharp shadow of a single temporal sample would strobe
  // across the body and ground. Keep the opaque shaft as the caster.
  mesh.castShadow=alpha>.93
  for(let k=0;k<points.length;k+=3){
   const x=points[k],y=points[k+1],z=points[k+2],u=x/span
   const sin=twist*u*u,cos=Math.sqrt(1-sin*sin)
   p.array[k+1]=y*cos-z*sin+bend*u*u
   p.array[k+2]=y*sin+z*cos
   const ny=normals[k+1]*cos-normals[k+2]*sin,nz=normals[k+1]*sin+normals[k+2]*cos
   n.array[k]=normals[k]-2*u/span*(ny*(bend-z*twist)+nz*y*twist)
   n.array[k+1]=ny;n.array[k+2]=nz
  }
  p.needsUpdate=n.needsUpdate=true
 }
}

export class KiteFoil{
 private panels:ReturnType<typeof flexPanel>[]
 constructor(private frame:T.Group,private side:number,private index:number){
  this.panels=frame.children[0].children.map(mesh=>flexPanel(mesh as T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>))
 }
 update(m:KiteMotion,phase:number,exposure:number,shutter:KiteExposure){
  const {frame,side:s,index:i}=this,{fold,flare}=m
  const sweep=mix(spread[i],1.111+.109*i,fold)
  const a=m.amplitude*(1+.072*s*m.bank)
  const scale=bladeScale(i)*(1-.056*smooth(fold))
  const {pitch,lift,twist,bend,rate}=attitude(phase,i,a,fold,flare)
  frame.rotation.set(pitch,-s*sweep,s*lift,'YZX')
  frame.children[0].scale.x=frame.children[1].scale.x=scale
  const arc=Math.min(exposure,Math.PI)*a*(.52+.48*Math.abs(rate))
  const blur=smooth(arc,.066,.78)*(mix(.65,.834,smooth(exposure,1.52,4.5))-.067*(1-Math.abs(rate)))
  for(const panel of this.panels)panel(bend,twist,1-blur)
  if(blur>0)shutter.expose(frame.position,s,i,sweep,scale,phase,a,fold,flare,exposure,blur)
 }
}

// Integrate a moving foil over a short shutter in one indexed draw for
// all eight wings. No previous screen image or postprocessing is needed,
// so the blur survives camera motion and works in both graphics paths.
export class KiteExposure{
 private mesh:T.Mesh
 private count=0
 private p:T.BufferAttribute
 private n:T.BufferAttribute
 private c:T.BufferAttribute
 constructor(root:T.Group){
  const rows=sections.length,cols=chord.length,total=8*samples*rows*cols
  const geom=new T.BufferGeometry(),indices:number[]=[]
  const stream=(size:number)=>new T.BufferAttribute(new Float32Array(total*size),size).setUsage(T.DynamicDrawUsage)
  this.p=stream(3);this.n=stream(3);this.c=stream(4)
  const color=new T.Color()
  for(let k=0;k<total;k++){
   const i=Math.floor(k/cols)%rows,j=k%cols
   color.setHex(i===6?0xaf7943:j===0?0x474338:j===1?0xaca38c:j===2?0x827966:0x57534c)
   this.c.setXYZ(k,color.r,color.g,color.b)
   if(i&&j)indices.push(k-cols-1,k-cols,k,k-cols-1,k,k-1)
  }
  geom.setIndex(indices);geom.setAttribute('position',this.p)
  geom.setAttribute('normal',this.n);geom.setAttribute('color',this.c)
  const material=new T.MeshStandardMaterial({roughness:.74,metalness:.27,transparent:true,
   depthWrite:false,vertexColors:true,side:T.DoubleSide})
  material.forceSinglePass=true
  this.mesh=new T.Mesh(geom,material)
  foilShadows.set(this.mesh,{points:this.p.array as Float32Array,tri:new Uint32Array(geom.index!.array),weight:Math.ceil(255/samples)})
  this.mesh.visible=false;this.mesh.frustumCulled=false
  this.mesh.name='Kite · shutter'
  geom.boundingSphere=new T.Sphere(new T.Vector3(),19)
  root.add(this.mesh)
 }
 expose(root:T.Vector3,s:number,i:number,sweep:number,scale:number,phase:number,
  a:number,fold:number,flare:number,exposure:number,blur:number){
  const cs=Math.cos(sweep),ss=Math.sin(sweep)
  for(let j=0;j<samples;j++){
   const time=(j+.5)/samples-.5
   const {pitch,lift,bend,twist}=attitude(phase+time*exposure,i,a,fold,flare)
   const sl=Math.sin(lift),cl=Math.cos(lift)
   // A soft shutter edge at high frame rates. Under slow rendering a
   // nearly complete period must receive uniform weight at all angles.
   const envelope=1+.38*(1-smooth(exposure,2.4,6.1))*Math.cos(2*Math.PI*time)
   const opacity=2.06*blur*envelope/samples
   for(const [x,fore,aft,h] of sections){
    const u=x/span,r=x*scale,theta=pitch+twist*u*u
    const cp=Math.cos(theta),sp=Math.sin(theta)
    const slope=lift+2*u*bend/span
    const nx=-Math.sin(slope)*cp,ny=Math.cos(slope)*cp
    for(const f of chord){
     const z=mix(fore,aft,f),y=h*(1-f)*.61
     const vertical=y*cp-z*sp+bend*u*u,along=y*sp+z*cp
     const out=r*cl-vertical*sl
     const k=this.count++
     this.p.setXYZ(k,root.x+s*(cs*out-ss*along),root.y+r*sl+vertical*cl,root.z+ss*out+cs*along)
     // Mirrored strips have reversed winding. Their normals also need
     // reversing before the double-sided material lights the back faces.
     this.n.setXYZ(k,cs*nx-ss*sp,s*ny,s*(ss*nx+cs*sp))
     this.c.setW(k,opacity)
    }
   }
  }
 }
 finish(){
  this.mesh.visible=!!this.count
  if(!this.count)return
  this.mesh.geometry.setDrawRange(0,this.count/(sections.length*chord.length)*(sections.length-1)*(chord.length-1)*6)
  this.p.needsUpdate=this.n.needsUpdate=this.c.needsUpdate=true
  this.count=0
 }
}
