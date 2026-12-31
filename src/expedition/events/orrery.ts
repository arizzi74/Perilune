import * as T from 'three'
import {V,v,delta,cross,clamp,TAU,smooth,seeded} from '../../sim/math'
import {B,Key} from '../../sim/world'
import {AstroEvent,hour} from './model'
import {AlignmentEvent,geometryAt} from './geometry'
import {apophisPosition,approachPeak,approachStart,approachEnd} from './apophis'
import planetary from './planet.frag?raw'

const vertex=`
varying vec3 worldN;
varying vec2 coord;
void main(){
 worldN=normalize(mat3(modelMatrix)*normal);
 coord=uv;
 gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
}`
const up=v(0,1,0),radius=B.earth.r/1000
// Geocentric Sun at 2029-04-13 21:48 TDB (JPL Horizons, DE441).
const earthLamp=v(137236626.8,24115338.4,-55633736.2).normalize()
const sunward=v(-.37,.52,.73).normalize()
const inverseEarth=(time:number)=>apophisPosition(time).divideScalar(radius)
const near=inverseEarth(approachPeak),passSide=delta(inverseEarth(approachPeak+10),near).normalize()
const passPole=cross(near,passSide).normalize()
const passDir=near.clone().normalize()

// A parabolic Jovian passage used only to illustrate the historic breakup.
// Barker's equation, with q in Jupiter radii and elapsed seconds from periapsis.
export function cometPoint(time:number){
 const q=1.35,u=time*Math.sqrt(B.jupiter.mu/(2*(B.jupiter.r*q)**3))
 const b=2*Math.sinh(Math.asinh(1.5*u)/3)
 return v(q*(1-b*b),.04*b,q*2*b)
}
function stone(size:number){
 const geom=new T.SphereGeometry(1,size*8,size*5)
 const pos=geom.getAttribute('position'),p=v()
 for(let i=0;i<pos.count;i++){
  p.fromBufferAttribute(pos,i)
  const {x,y,z}=p
  const height=1+.1*Math.sin(x*5.2+y*1.7)*Math.sin(z*7.4+y*.8)+.06*Math.sin(16*y+4*z)*Math.cos(17*x+5*y)+.027*Math.cos(x*46-y*28)
  pos.setXYZ(i,x*1.3*height,y*.79*height,z*.88*height)
 }
 geom.computeVertexNormals()
 return geom
}

function path(points:V[],color:number,alpha:number){
 const geo=new T.BufferGeometry().setFromPoints(points)
 const mat=new T.LineBasicMaterial({transparent:true,opacity:alpha,color,depthWrite:false,blending:T.AdditiveBlending})
 return new T.Line(geo,mat)
}
const span=(from:number,to:number,n:number,point:(u:number)=>V)=>Array.from({length:n+1},(_,i)=>point(from+(to-from)*i/n))
export type Lens={yaw:number,pitch:number,zoom:number,other:boolean,offset?:V}

export class Orrery{
 private sphere=new T.SphereGeometry(1,112,64)
 private rubble=stone(8)
 private cache=new Map<string,T.Texture>()
 private group=new T.Group()
 private parent=this.globe(this.sphere)
 private moon=this.globe(this.sphere)
 private fragments=Array.from({length:23},()=>this.globe(this.rubble,true))
 private course?:ReturnType<typeof path>
 private boundaries:ReturnType<typeof path>[]=[]
 private selected=''
 private light=v()
 private rotation=0
 private setup?:{direction:V,side:V,north:V}
 private spread=(()=>{
  const rng=seeded(9621)
  return Array.from({length:23},(_,i)=>({
   u:(i-11)/11,d:rng()-.5,m:rng()-.5,spin:rng()*TAU,r:(.35+.65*rng())*(i===11?1.38:1)
  }))
 })()
 private dust=new T.InstancedMesh(new T.IcosahedronGeometry(1,0),
  new T.MeshBasicMaterial({color:0xc2b7a0,transparent:true,opacity:.46,depthWrite:false}),360)
 private trails=(()=>{
  const rng=seeded(52932)
  return Array.from({length:360},()=>({u:rng()-.5,x:rng()-.5,y:rng()-.5,r:.2+rng()*.8}))
 })()
 private particle=new T.Object3D()
 constructor(private scene:T.Scene,private noise:T.Texture,private update:()=>void){
  this.group.add(this.parent,this.moon,...this.fragments,this.dust)
  scene.add(this.group)
  this.dust.frustumCulled=false
  for(const body of [this.parent,this.moon,...this.fragments]){
   body.material.uniforms.noiseMap.value=noise
   body.material.uniforms.surface.value=noise
   body.material.uniforms.clouds.value=noise
  }
 }
 private globe(g:T.BufferGeometry,rock=false){
  const m=new T.ShaderMaterial({vertexShader:vertex,fragmentShader:planetary,
   uniforms:{sunlight:{value:v()},eye:{value:v(1)},spin:{value:0},eclipse:{value:0},noiseMap:{value:null},
    surface:{value:null},clouds:{value:null},kind:{value:0},rock:{value:rock}}})
  return new T.Mesh(g,m)
 }
 private load(id:string){
  const file=id==='clouds'?'clouds2048.jpg':id+'2048.webp'
  let tex=this.cache.get(file)
  if(tex)return tex
  tex=new T.TextureLoader().load(import.meta.env.BASE_URL+'maps/'+file,this.update)
  tex.wrapS=T.RepeatWrapping
  this.cache.set(file,tex)
  return tex
 }
 surface(id:Key){
  return ['earth','jupiter','moon','io','europa','ganymede','callisto','titan','rhea','enceladus','mars','mercury','venus','pluto','ceres','triton'].includes(id)?this.load(id):undefined
 }
 private choose(mesh:typeof this.parent,id:Key){
  const u=mesh.material.uniforms
  u.kind.value=id==='earth'?1:id==='jupiter'?2:id==='saturn'?3:0
  u.surface.value=id==='saturn'?this.noise:this.load(id)
  if(id==='earth')u.clouds.value=this.load('clouds')
  mesh.quaternion.setFromUnitVectors(up,B[id].pole)
  mesh.scale.set(1,B[id].b/B[id].r,1)
  mesh.visible=true
 }
 private reset(){
  for(const mesh of [this.parent,this.moon,...this.fragments,this.dust])mesh.visible=false
  for(const line of [this.course,...this.boundaries])if(line){
   this.group.remove(line);line.geometry.dispose();line.material.dispose()
  }
  this.boundaries=[];this.course=undefined
 }
 private init(event:AstroEvent){
  this.reset();this.selected=event.uid
  if(event.id==='comet'){
   this.choose(this.parent,'jupiter')
   this.course=path(span(event.start,event.end,240,cometPoint),0xb6ecff,.17)
   for(const body of this.fragments)body.visible=true
   this.dust.visible=true
  }else if(event.id==='flyby'){
   this.choose(this.parent,'earth')
   this.fragments[0].visible=true
   this.course=path(span(approachStart,approachEnd,280,inverseEarth),0x92e4ff,.64)
  }else if(event.alignment){
   const eventData=event.alignment
   const {screen,source,observer}=eventData
   const id=source==='sun'?observer:source,r=B[screen].r
   this.choose(this.parent,screen);this.choose(this.moon,id)
   const {screen:b,source:a}=geometryAt(eventData,eventData.peak)
   const direction=source==='sun'?b.clone().normalize().negate():a.clone().sub(b).normalize()
   const side=cross(B[screen].pole,direction).normalize(),north=cross(direction,side).normalize()
   this.setup={direction,side,north}
   const trail=span(event.start,event.end,128,t=>{
    const g=geometryAt(eventData,t)
    return (source==='sun'?g.screen.negate():g.source.sub(g.screen)).divideScalar(r)
   })
   this.course=path(trail,0x82e0ff,.45)
   const axis=source==='sun'?a.clone().sub(b).normalize().negate():b.clone().normalize()
   const reach=trail[64].length()*1.28
   for(const sign of [-1,1]){
    const p=side.clone().multiplyScalar(sign)
    const q=p.clone().multiplyScalar(source==='sun'?1-reach*B.sun.r/a.length():1).addScaledVector(axis,reach)
    this.boundaries.push(path([p,q],0xffb873,.24))
   }
   this.group.add(...this.boundaries)
  }
  if(this.course)this.group.add(this.course)
 }
 private aim(camera:T.PerspectiveCamera,lens:Lens,target:V,eye:V,north:V,fov:number){
  const d=delta(eye,target)
  const side=cross(north,d).normalize()
  d.applyAxisAngle(side,clamp(lens.pitch,-1.34,1.34)).applyAxisAngle(north,lens.yaw)
  camera.position.copy(target).add(d)
  camera.up.copy(north)
  camera.lookAt(target)
  camera.fov=Math.min(112,fov/lens.zoom/Math.min(1,camera.aspect*1.04))
  camera.near=Math.max(.0001,d.length()*.0003)
  camera.far=Math.max(300,d.length()*2)
  camera.updateProjectionMatrix();camera.updateMatrixWorld()
 }
 // Center and frame a separated pair even on portrait displays. A small
 // projection offset keeps both objects on screen without changing the
 // sight line or the relative positions of any scene elements.
 private fit(camera:T.PerspectiveCamera,lens:Lens,objects:[V,number][]){
  let x0=Infinity,x1=-Infinity,y0=Infinity,y1=-Infinity
  const screen=camera.projectionMatrix.elements
  for(const [center,r] of objects){
   const q=center.clone().applyMatrix4(camera.matrixWorldInverse)
   const z=Math.max(.0001,-q.z)
   const h=Math.max(.001,z*z-r*r)
   const extent=(p:number,k:number)=>[k*(p*z-r*Math.sqrt(p*p+h))/h,k*(p*z+r*Math.sqrt(p*p+h))/h]
   const [l,b]=extent(q.x,screen[0]),[m,t]=extent(q.y,screen[5])
   x0=Math.min(x0,l);x1=Math.max(x1,b);y0=Math.min(y0,m);y1=Math.max(y1,t)
  }
  const gain=Math.min(1.76/(x1-x0),1.46/(y1-y0))*lens.zoom
  screen[0]*=gain;screen[5]*=gain
  screen[8]=(x0+x1)*.5*gain;screen[9]=(y0+y1)*.5*gain
  camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert()
 }
 private alignment(a:AlignmentEvent,t:number,camera:T.PerspectiveCamera,lens:Lens,beacon:T.Vector4){
  const {direction,side,north}=this.setup!
  const {source,screen,angles}=geometryAt(a,t)
  const R=B[a.screen].r,eclipse=a.source==='sun'
  const moonId=eclipse?a.observer:a.source
  const moon=this.moon.position.copy(eclipse?screen.clone().negate():delta(source,screen)).divideScalar(R)
  const lamp=delta(source,screen).divideScalar(R)
  const observer=screen.clone().divideScalar(-R)
  this.light.copy(eclipse?lamp:observer).normalize()
  this.rotation=(t*B[a.screen].spin/TAU)%1
  const scale=B[moonId].r/R
  this.moon.scale.setScalar(scale*(lens.other?1:4.15))
  this.moon.material.uniforms.eclipse.value=eclipse?angles.obscured:0
  this.moon.material.uniforms.spin.value=(t*B[moonId].spin/TAU)%1
  this.moon.visible=!lens.other||!eclipse
  for(const b of this.boundaries)b.visible=!lens.other
  const d=moon.length()
  if(lens.other){
   this.aim(camera,lens,v(),observer,north,2*Math.atan(1.56/observer.length())*180/Math.PI)
  }else{
   const target=direction.clone().multiplyScalar(d*.4)
   const eye=direction.clone().multiplyScalar(eclipse?.765:-.806).addScaledVector(side,-.636).addScaledVector(north,.235)
   this.aim(camera,lens,target,eye.multiplyScalar(.63*d+2.6).add(target),north,38)
   this.fit(camera,lens,[[v(),1],[moon,this.moon.scale.x]])
  }
  if(eclipse){
   const projected=lamp.clone().project(camera)
   const view=delta(lamp,camera.position).normalize()
   if(view.dot(camera.getWorldDirection(v()))>.01&&Math.abs(projected.x)<3&&Math.abs(projected.y)<3){
    const ang=angles.source/Math.tan(camera.fov*Math.PI/360)
    beacon.set(projected.x*camera.aspect,projected.y,ang,lens.other?1-angles.obscured:1)
   }
  }
 }
 private flyby(t:number,camera:T.PerspectiveCamera,lens:Lens){
  const body=this.fragments[0],p=body.position.copy(inverseEarth(t)),r=p.length()
  body.scale.setScalar(lens.other?.167:.245)
  body.rotation.set(t/(30.56*hour)*TAU,.45,.39)
  this.light.copy(earthLamp)
  this.rotation=(t*B.earth.spin/TAU)%1
  const side=cross(passPole,p).normalize()
  if(lens.other){
   const anchor=p.clone().normalize().multiplyScalar(1.19).addScaledVector(side,.42)
   this.aim(camera,lens,p.clone(),p.clone().add(anchor),passPole,38)
  }else{
   const target=p.clone().multiplyScalar(.445)
   const eye=passPole.clone().multiplyScalar(passPole.dot(earthLamp)>0?1:-1).addScaledVector(passDir,.38).addScaledVector(passSide,-.31).normalize()
   this.aim(camera,lens,target,eye.multiplyScalar(r*1.18+2.3).add(target),passSide,43)
  }
  this.fit(camera,lens,[[v(),1],[p,body.scale.x*1.35]])
 }
 private comet(t:number,camera:T.PerspectiveCamera,lens:Lens){
  const p=cometPoint(t),d=p.length(),along=delta(cometPoint(t+1),p).normalize()
  const side=cross(along,up).normalize()
  const breakup=smooth(t,-1720,2460)
  const width=.066+breakup*(.42+.59*Math.max(0,t)/(6*hour))
  this.rotation=(t*B.jupiter.spin/TAU)%1
  this.light.copy(sunward)
  for(const [i,piece] of this.fragments.entries()){
   const {u,r,m,spin,d}=this.spread[i]
   piece.position.copy(p).addScaledVector(along,u*width)
    .addScaledVector(up,d*(.04+width*.11)).addScaledVector(side,m*.078)
   piece.scale.setScalar(.043*r)
   piece.rotation.set(t*.00022+spin,-.45+u*7,t*.00071*r)
  }
  for(const [i,k] of this.trails.entries()){
   this.particle.position.copy(p).addScaledVector(along,k.u*width*2.35)
    .addScaledVector(up,k.x*(.082+width*.17)).addScaledVector(side,k.y*.18)
   this.particle.scale.setScalar(k.r*.004)
   this.particle.updateMatrix()
   this.dust.setMatrixAt(i,this.particle.matrix)
  }
  this.dust.instanceMatrix.needsUpdate=true
  const view=p.clone().normalize().multiplyScalar(.88).addScaledVector(up,.17).addScaledVector(side,.12)
  const target=lens.other?p:p.clone().multiplyScalar(.56)
  const eye=lens.other?p.clone().addScaledVector(view,1+width*1.2):
   target.clone().addScaledVector(view,.48*d+2.25).addScaledVector(along,.37*d+1.53)
  this.aim(camera,lens,target,eye,up,lens.other?32:48)
  this.fit(camera,lens,[[v(),1],...this.fragments.map(mesh=>[mesh.position,mesh.scale.x*1.5] as [V,number])])
 }
 draw(event:AstroEvent,t:number,camera:T.PerspectiveCamera,lens:Lens,beacon:T.Vector4){
  this.group.visible=!!event.alignment&&!event.alignment.local||event.id==='flyby'||event.id==='comet'
  if(!this.group.visible)return
  camera.zoom=1
  if(this.selected!==event.uid)this.init(event)
  if(this.course)this.course.visible=!lens.other
  if(event.alignment)this.alignment(event.alignment,t,camera,lens,beacon)
  else if(event.id==='flyby')this.flyby(t,camera,lens)
  else this.comet(t,camera,lens)
  this.parent.material.uniforms.spin.value=this.rotation
  for(const mesh of [this.parent,this.moon,...this.fragments])if(mesh.visible){
   mesh.material.uniforms.sunlight.value.copy(this.light)
   mesh.material.uniforms.eye.value.copy(camera.position).sub(mesh.position)
  }
 }
 dispose(){
  this.reset()
  for(const mesh of [this.parent,this.moon,...this.fragments])mesh.material.dispose()
  this.dust.material.dispose();this.dust.geometry.dispose()
  this.sphere.dispose();this.rubble.dispose()
  for(const texture of this.cache.values())texture.dispose()
  this.scene.remove(this.group)
 }
}
