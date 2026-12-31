import * as T from 'three'
import {clamp,smooth,TAU} from '../../sim/math'
import {swallowMotion} from '../../imperium/hunt'
import type {Ground} from './worm-body'

function grid(segments:number,rings:number,colour=false){
 const geo=new T.BufferGeometry(),n=(rings+1)*segments
 const p=new T.BufferAttribute(new Float32Array(3*n),3)
 geo.setAttribute('position',p)
 if(colour)geo.setAttribute('color',new T.BufferAttribute(new Float32Array(4*n),4).setUsage(T.DynamicDrawUsage))
 const idx=[]
 for(let i=0;i<rings*segments;i++){
  const j=i%segments===segments-1?i-segments+1:i+1
  idx.push(i,i+segments,j,i+segments,j+segments,j)
 }
 geo.setIndex(idx)
 return geo
}

// Local flight and the city use separate depth ranges. This invisible copy
// of the very same height field can be opened under a parked craft without
// carving the landing mesh, changing a saved position or dropping depth
// precision at the other end of the valley.
export class DuneCollapse{
 readonly group=new T.Group()
 private n=120
 private rings=86
 private mask=new T.Mesh(grid(this.n,this.rings),new T.MeshBasicMaterial({side:T.DoubleSide,colorWrite:false}))
 private ripple=new T.Mesh(grid(this.n,24,true),new T.MeshStandardMaterial({roughness:1,vertexColors:true,
  side:T.DoubleSide,forceSinglePass:true,transparent:true,depthWrite:false}))
 private gradient=new T.Color()
 private base=new T.Color(0x753a17)
 private sun=new T.Color(0xf0b875)
 private shade=new T.Mesh(grid(this.n,this.rings,true),new T.MeshBasicMaterial({
  transparent:true,vertexColors:true,side:T.DoubleSide,forceSinglePass:true,depthWrite:false}))
 private profile=new Float32Array(25*this.n)
 constructor(readonly diameter:number,readonly floor:Ground){
  const n=this.n,g=this.mask.geometry.getAttribute('position'),q=this.shade.geometry.getAttribute('position')
  this.mask.renderOrder=-128
  this.mask.name='Sand depth'
  this.shade.name='Cast shadow'
  this.shade.renderOrder=3
  this.ripple.name='Dune collapse'
  this.ripple.renderOrder=4
  this.ripple.frustumCulled=false
  for(let i=0;i<=this.rings;i++){
   const r=i<=46?i*diameter*.017:diameter*(.782+.047*(i-46)+.00031*(i-46)**3)
   for(let j=0;j<n;j++){
    const a=TAU*j/n,x=r*Math.sin(a),z=r*Math.cos(a),y=floor(x,z)
    g.setXYZ(i*n+j,x,y-.26,z)
    q.setXYZ(i*n+j,x,y+.55,z)
   }
  }
  for(let i=0;i<=24;i++)for(let j=0;j<n;j++){
   const a=TAU*j/n,k=i*n+j
   const r=diameter*(.258+.028*i)
   this.profile[k]=floor(r*Math.sin(a),r*Math.cos(a))
  }
  this.group.add(this.mask,this.shade,this.ripple)
 }
 update(age:number,pts:readonly T.Vector3[],sun:T.Vector3){
  const d=this.diameter,n=this.n,{collapse}=swallowMotion(age)
  const cut=Math.min(27,Math.round(collapse*27))
  // Leave the entire flat area available for reveal of the gullet even
  // before the throat has crossed the height of the landing gear.
  this.mask.geometry.setDrawRange(cut*n*6,(this.rings-cut)*n*6)
  this.shade.geometry.setDrawRange(cut*n*6,(this.rings-cut)*n*6)
  const shadow=this.shade.geometry,g=shadow.getAttribute('position'),alpha=shadow.getAttribute('color')
  const s=Math.max(.31,sun.y),dx=-sun.x/s,dz=-sun.z/s
  const maxY=Math.max(0,...pts.map(p=>p.y))
  this.shade.visible=maxY>0
  if(maxY>0){
   const spans:number[]=[]
   for(let i=0;i<pts.length;i+=2){
    const p=pts[i],h=p.y-this.floor(p.x,p.z)
    if(h< -d*.1)continue
    spans.push(p.x+h*dx,p.z+h*dz)
   }
   for(let j=0;j<g.count;j++){
    const x=g.getX(j),z=g.getZ(j)
    let dist=1e10
    for(let i=0;i<spans.length;i+=2){
     const x1=spans[i]-x,z1=spans[i+1]-z
     dist=Math.min(dist,x1*x1+z1*z1)
    }
    const a=(1-smooth(dist,d*d*.138,d*d*.495))*.53*smooth(maxY,0,.4*d)
    alpha.setXYZW(j,.035,.01,.004,a)
   }
   alpha.needsUpdate=true
  }
  // Concentric compressive waves travel out; finer granular ridges slump
  // toward the throat. Their phase follows the hull, not the camera.
  const erupt=smooth(age,16.9,19.5)*(1-smooth(age,27.7,30.9))
  this.ripple.visible=erupt>0
  if(!this.ripple.visible)return
  const geo=this.ripple.geometry,p=geo.getAttribute('position'),c=geo.getAttribute('color')
  for(let i=0;i<=24;i++){
   const r=.258+.028*i
   const ebb=smooth(r,.95,.56)*smooth(r,.26,.45)
   const top=smooth(age,17.92,19.74)*smooth(age,29.3,25.21)
   const wave=(age-18)*11.3-r*58
   const strength=erupt*ebb
   for(let j=0;j<n;j++){
    const k=i*n+j,a=j*TAU/n
    const noise=.52*Math.sin(13*a+1.4*r)+.38*Math.sin(21*a-.33*i)+.1*Math.cos(45*a+2.7*r)
    const crest=.5+.5*Math.sin(wave+noise*1.52)
    const ridge=Math.exp(-((r-.51+.042*noise)**2)*151)
    const height=erupt*d*(.103*ridge*(.6+.32*noise)*top+.026*crest**2*ebb*(.67+.26*noise))
    const y=this.profile[k]+.9+height
    const radius=d*(r+.017*noise)
    p.setXYZ(k,Math.sin(a)*radius,y,Math.cos(a)*radius)
    this.gradient.copy(this.base).lerp(this.sun,clamp(.19+.51*ridge+.27*crest+.19*noise))
    const tint=this.gradient
    c.setXYZW(k,tint.r,tint.g,tint.b,strength*(.74+.23*ridge))
   }
  }
  p.needsUpdate=c.needsUpdate=true
  geo.computeVertexNormals()
 }
 dispose(){
  for(const a of [this.mask,this.ripple,this.shade]){a.geometry.dispose();a.material.dispose()}
  this.group.removeFromParent()
 }
}
