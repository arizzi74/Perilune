import * as T from 'three'
import {Flight} from '../../sim/flight'
import {V,v,forward} from '../../sim/math'
import {ringPole,radialFrame,sampleIce,withinIceField} from './ice'
import vertexShader from './ice.vert?raw'
import fragmentShader from './ice.frag?raw'

const meshLimit=3200,spotLimit=26000
function chunks(count:number,mesh:boolean,uniforms:Record<string,T.IUniform>){
 const geometry=mesh?new T.InstancedBufferGeometry():new T.BufferGeometry()
 const attribute=mesh?T.InstancedBufferAttribute:T.BufferAttribute
 const positions=new attribute(new Float32Array(count*4),4).setUsage(T.DynamicDrawUsage)
 const seeds=new attribute(new Float32Array(count),1).setUsage(T.DynamicDrawUsage)
 if(mesh){
  const shape=new T.IcosahedronGeometry(1,1)
  geometry.setAttribute('position',shape.getAttribute('position'))
 }else geometry.setAttribute('position',new T.BufferAttribute(new Float32Array(count*3),3))
 geometry.setAttribute('centerSize',positions)
 geometry.setAttribute('grain',seeds)
 const material=new T.ShaderMaterial({vertexShader,fragmentShader,uniforms,defines:mesh?{ICE_MESH:1}:{}})
 const object=mesh?new T.Mesh(geometry,material):new T.Points(geometry,material)
 object.frustumCulled=false
 let size=0
 return {object,
  full:()=>size>=count,
  push(x:number,y:number,z:number,r:number,seed:number){
   if(size>=count)return
   positions.setXYZW(size,x,y,z,r)
   seeds.setX(size++,seed)
  },
  finish(){
   object.visible=size>0
   if(geometry instanceof T.InstancedBufferGeometry)geometry.instanceCount=size
   else geometry.setDrawRange(0,size)
   positions.clearUpdateRanges();positions.addUpdateRange(0,size*4);positions.needsUpdate=true
   seeds.clearUpdateRanges();seeds.addUpdateRange(0,size);seeds.needsUpdate=true
   size=0
  }
 }
}

// Local coordinates are relative to the ship. Nearby clumps resolve into
// irregular chunks. Unresolved particles use analytic shaded impostors.
// This layer is optical only and does not add impact forces to the ship.
export class RingField{
 private group=new T.Group()
 private uniforms={
  time:{value:0},pixels:{value:1},lit:{value:1},pole:{value:ringPole},
  sun:{value:v()},randomMap:{value:null as T.Texture|null}
 }
 private boulders=chunks(meshLimit,true,this.uniforms)
 private pebbles=chunks(spotLimit,false,this.uniforms)
 constructor(scene:T.Scene,noise:T.Texture){
  this.uniforms.randomMap.value=noise
  this.group.add(this.boulders.object,this.pebbles.object)
  scene.add(this.group)
 }
 update(f:Flight,cam:T.PerspectiveCamera,sun:V,visibility:number,height:number,low:boolean){
  const {s}=f
  this.group.visible=false
  if(s.primary!=='saturn'||f.jump||s.onGround||s.destroyed)return
  const camera=cam.position
  const frame=radialFrame(s.p.clone().add(camera))
  const {radius,altitude,radial,east,angle}=frame
  if(!withinIceField(radius,altitude))return
  this.group.visible=true
  const un=this.uniforms
  const pixels=un.pixels.value=.5*height*cam.projectionMatrix.elements[5]
  un.sun.value.copy(sun);un.lit.value=visibility;un.time.value=f.time%864000
  const view=forward(cam.quaternion)
  const slope=Math.tan(cam.fov*Math.PI/360)
  const cutoff=Math.cos(Math.atan(Math.hypot(slope,slope*cam.aspect))+.09)
  const rx=radial.dot(view),ry=ringPole.dot(view),rz=east.dot(view)
  const length=s.spec.length,beam=s.spec.beam,axis=s.forward
  const half=Math.max(0,.5*(length-beam))
  const pl=this.boulders,points=this.pebbles
  sampleIce(radius,angle,altitude,f.time,low,(a,b,c,r,seed)=>{
   const d2=a*a+b*b+c*c
   if(d2<(1.44*r+.6)**2)return
   const depth=rx*a+ry*b+rz*c
   if(depth<0||depth*depth<cutoff*cutoff*d2)return
   const x=camera.x+radial.x*a+ringPole.x*b+east.x*c
   const y=camera.y+radial.y*a+ringPole.y*b+east.y*c
   const z=camera.z+radial.z*a+ringPole.z*b+east.z*c
   const towards=Math.max(-half,Math.min(half,x*axis.x+y*axis.y+z*axis.z))
   if((x-axis.x*towards)**2+(y-axis.y*towards)**2+(z-axis.z*towards)**2<(beam*.51+r)**2)return
   const big=pixels*r>depth*(low?6:3.85)
   const output=big&&!pl.full()?pl:points
   output.push(x,y,z,r,seed)
  })
  pl.finish();points.finish()
 }
}
