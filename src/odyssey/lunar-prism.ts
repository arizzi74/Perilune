import * as T from 'three'
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js'
import {clamp,mix,seeded,smooth,TAU} from '../sim/math'
import {LUNAR_SITE,LUNAR_ECLIPSE} from './lunar-site'

const {height,width,depth}=LUNAR_SITE
const cut=6.94,kerf=.16,buried=4
const ice=new T.Color(0x9bdcff),amber=new T.Color(0xffad59),pearl=new T.Color(0xffedc4)

// The black glass contains faint, threadlike inclusions and pinpricks of
// light around the point of emergence. These are linear emission values
// on the polished solid, mipmapped together with its bevels.
function inclusions(){
 const w=384,h=960,pixels=new Uint8Array(w*h*4),rand=seeded(457812)
 for(let j=0;j<h;j++)for(let i=0;i<w;i++){
  const index=(j*w+i)*4
  const x=((i+.5)/w-.5)*width,y=(j+.5)/h*(height+buried)-buried
  const tx=x-LUNAR_ECLIPSE.x,ty=y-LUNAR_ECLIPSE.y,r=Math.hypot(tx,ty)
  const curl=.087*Math.sin(.83*tx+.23*ty)+.036*Math.sin(.7*ty-.27*tx)
  const wave=Math.atan2(ty,tx)+.72*Math.sqrt(r)+curl
  const knot=6*wave+.34*r+.55*Math.sin(.82*r+wave*3)
  const filament=.16+.84*Math.abs(Math.sin(knot*3+.68*Math.sin(r*.82)))
  const tendril=Math.pow(.5+.5*Math.sin(knot),14)*Math.exp(-r*.105)*filament
  const broad=Math.exp(-.19*r)*(.5+.5*Math.sin(6*wave+.82*r))
  const grain=rand()
  const point=grain>.9966?(.13+.87*rand()**3):0
  const silver=(.31*tendril+.21*broad)*smooth(r,1,2.4)*(.46+.54*rand())
  const edge=Math.exp(-Math.abs(x-cut)*1.69)*(.38+.55*(1-y/height))
  pixels[index]=255*clamp(.19*silver+point*.85+edge*.65)
  pixels[index+1]=255*clamp(.56*silver+point*.91+edge*.34)
  pixels[index+2]=255*clamp(silver+point+edge*.14)
  pixels[index+3]=255
 }
 const t=new T.DataTexture(pixels,w,h)
 t.name='Obsidian · embedded filaments'
 t.magFilter=T.LinearFilter;t.minFilter=T.LinearMipMapLinearFilter
 t.generateMipmaps=true;t.needsUpdate=true
 return t
}

function facet(a:number,b:number,glass:T.MeshPhysicalMaterial){
 const geo=new RoundedBoxGeometry(b-a,height+buried,depth,3,.128)
 geo.translate((a+b)*.5,(height-buried)*.5,0)
 const {position,normal,uv}=geo.attributes,colors=new Float32Array(position.count*3)
 for(let i=0;i<position.count;i++){
  const x=position.getX(i),y=position.getY(i)
  const edge=Math.abs(normal.getX(i)),top=Math.abs(normal.getY(i))
  const bevel=1-Math.max(edge,top,Math.abs(normal.getZ(i)))
  const gain=(.72+.28*smooth(y,-.8,6))*(1+2.9*edge+3.7*top+59*bevel)
  colors[i*3]=gain;colors[i*3+1]=gain;colors[i*3+2]=gain
  uv.setXY(i,x/width+.5,(y+buried)/(height+buried))
 }
 geo.setAttribute('color',new T.BufferAttribute(colors,3))
 const m=new T.Mesh(geo,glass)
 m.name='Lunar monolith · vitrified basalt'
 m.castShadow=true;m.receiveShadow=true
 return m
}

// A succession of nested rear hemispheres. The opaque sphere occludes
// them, leaving a limb whose perspective stays correct as the pilot
// circles underneath or steps between the moving satellites.
function corona(){
 const geometry=new T.SphereGeometry(1,34,19)
 const material=new T.MeshBasicMaterial({side:T.BackSide,transparent:true,depthWrite:false,blending:T.AdditiveBlending})
 const shell=new T.InstancedMesh(geometry,material,30)
 shell.name='Occultation · photospheric arcs'
 const flux=(x:number)=>4.75*Math.exp(-32*x)+.67*Math.exp(-9*x)+.067*Math.exp(-4*x)
 const matrix=new T.Matrix4(),color=new T.Color()
 let prior=flux(0)
 for(let i=0;i<shell.count;i++){
  const d=.004+.96*((i+1)/shell.count)**2
  const scale=1.94*(1+d),next=flux(d)
  shell.setMatrixAt(i,matrix.makeScale(scale,scale,scale))
  shell.setColorAt(i,color.copy(pearl).lerp(amber,Math.min(1,d*6)).multiplyScalar(prior-next))
  prior=next
 }
 return shell
}

class Armillary{
 readonly group=new T.Group()
 private face:1|-1=1
 private readonly eclipse=new T.Mesh(new T.SphereGeometry(1.94,48,30),
  new T.MeshStandardMaterial({color:0x0d0e17,roughness:.43,metalness:.33,envMapIntensity:.35}))
 private readonly halo=corona()
 private readonly orbits:T.Group[]=[]
 private readonly paths=new T.MeshBasicMaterial({color:0xffb875,blending:T.AdditiveBlending,transparent:true,depthWrite:false})
 private readonly moons=new T.MeshBasicMaterial({color:0xfff0cc})
 readonly chamber=new T.PointLight(0xffaa52,0,15,2)
 constructor(){
  this.group.name='Signal · four satellites'
  this.eclipse.name='Projected umbra'
  this.group.add(this.eclipse,this.halo)
  this.group.rotation.y=.17
  const satellite=new T.SphereGeometry(1,16,12)
  for(let i=0;i<4;i++){
   const plane=new T.Group(),r=3.12+i*1.35
   const path=new T.Mesh(new T.TorusGeometry(r,.024,5,128),this.paths)
   const moon=new T.Mesh(satellite,this.moons)
   moon.scale.setScalar([.18,.153,.267,.224][i])
   plane.rotation.z=.188+i*.157
   path.rotation.x=.72+.13*i
   plane.add(path,moon);this.group.add(plane)
   this.orbits.push(plane)
  }
 }
 update(t:number,still:boolean,face:1|-1=1){
  const open=smooth(t,1.45,4.52)*(1-smooth(t,11,14.93))
  this.group.visible=open>.002
  if(!this.group.visible){this.chamber.intensity=0;return}
  // Reflect the orbit planes in the glass by reversing their X and Y
  // tilts. All mesh scales stay positive, including the corona shells.
  if(this.face!==face){
   this.face=face
   this.group.rotation.y*=-1
   for(const plane of this.orbits)plane.children[0].rotation.x*=-1
  }
  const bloom=smooth(t,3.8,5.08)*(1-smooth(t,10.68,13.2))
  const rise=still?0:smooth(t,10.72,14.99)
  const x=still?LUNAR_ECLIPSE.x:mix(cut,LUNAR_ECLIPSE.x,smooth(open,.02,.78))
  this.group.position.set(x,LUNAR_ECLIPSE.y+29*rise,face*mix(depth*.5,LUNAR_ECLIPSE.z,open))
  this.group.scale.set(open,open,.35*open)
  // Keep the eclipsing body spherical independently of orbit foreshortening.
  this.eclipse.scale.z=this.halo.scale.z=1/.35
  this.chamber.position.set(-1.7,1.2,-2.61*face).multiplyScalar(open).applyQuaternion(this.group.quaternion).add(this.group.position)
  this.chamber.intensity=open*(8+13*bloom)
  this.halo.material.opacity=.57+.43*bloom
  this.paths.opacity=.47*open+.24*bloom
  this.moons.color.copy(pearl).multiplyScalar(1.8+1.6*bloom)
  for(let i=0;i<4;i++){
   const [path,moon]=this.orbits[i].children
   const theta=[2.5,-.35,1.2,4.3][i]+(still?0:t*[.89,.54,.31,.17][i])
   const r=3.12+i*1.35
   moon.position.set(Math.cos(theta)*r,Math.sin(theta)*r,0).applyQuaternion(path.quaternion)
   moon.scale.z=moon.scale.x/.35
  }
 }
}

// All materials below use the shared physically based material path on
// both renderers. In particular the seam is a real recess in the glass.
export class LunarPrism{
 readonly group=new T.Group()
 private readonly glass=new T.MeshPhysicalMaterial({
  color:0x111422,vertexColors:true,metalness:.57,roughness:.192,clearcoat:.16,
  clearcoatRoughness:.236,envMapIntensity:.84,emissive:0xffffff,
  emissiveMap:inclusions(),emissiveIntensity:.016
 })
 private readonly rib=facet(cut+kerf*.5,width*.5,this.glass)
 private readonly core=new T.Mesh(new T.BoxGeometry(1,height+buried-.055,depth-.069),
  new T.MeshStandardMaterial({color:0x271c15,emissive:0xffb767,emissiveIntensity:.32,roughness:.28,metalness:.38}))
 private readonly glow=new T.PointLight(0xffa45d,0,26,2)
 readonly signal=new Armillary()
 constructor(){
  this.glass.name='Monolith · obsidian'
  this.core.name='Monolith · recessed amber seam'
  this.core.position.set(cut,(height-buried)*.5,0)
  this.core.scale.x=kerf
  this.glow.position.set(cut,1.27,depth*.5+1.64)
  // Keep the number of scene lights fixed. Adding one during activation
  // would recompile every lit WebGL material just as the pulse arrives.
  this.group.add(facet(-width*.5,cut-kerf*.5,this.glass),this.rib,this.core,this.glow,this.signal.group,this.signal.chamber)
 }
 update(clock:number,age:number,still:boolean,range:number,face:1|-1=1){
  const peak=smooth(age,0,3.92)*(1-smooth(age,11,15.92))
  const release=smooth(age,11,13.69)*(1-smooth(age,13.69,15.89))
  const after=smooth(age,11,15.92)
  const beat=still?0:Math.sin(clock*.22*TAU)
  const power=peak*(.92+.08*beat)
  // A faint wake in the glass responds to the approaching suit before
  // the pilot transmits. The survey is still entirely pilot initiated.
  const wake=(1-smooth(range,24,49))*(1-smooth(age,0,3.8))
  this.glass.emissiveIntensity=.021+.009*beat+.066*wake+.54*power+.09*after+.41*release
  const seam=this.core.material
  seam.emissive.copy(amber).lerp(pearl,peak).lerp(ice,release+.29*after)
  seam.emissiveIntensity=.48+.08*beat+.34*wake+3.7*power+5.9*release+.51*after
  this.rib.position.x=still?0:.137*peak+.066*release
  this.core.scale.x=kerf+this.rib.position.x
  this.core.position.x=cut+this.rib.position.x*.5
  this.glow.position.z=face*(depth*.5+1.64)
  this.glow.intensity=range<460?5.8+4.8*wake+power*86+release*163+after*13:0
  this.glow.color.copy(amber).lerp(ice,release+.21*after)
  this.signal.update(age,still,face)
 }
}
