import * as T from 'three'
import {galaxies,deepView} from '../expedition/deep/model'
import screenVertex from './screen.vert?raw'
import fieldFragment from './deep-field.frag?raw'
import galaxyFragment from './deep-galaxy.frag?raw'
import hostFragment from './host-band.frag?raw'

type Observer=Pick<NonNullable<ReturnType<typeof deepView>>,'eye'|'gain'>&{host?:string}
type Reference={
 uRight:T.IUniform<T.Vector3>
 uUp:T.IUniform<T.Vector3>
 uLook:T.IUniform<T.Vector3>
 uSize:T.IUniform<T.Vector2>
 uClip:T.IUniform<T.Vector4>
}
type Galaxy=(typeof galaxies)[number]

// Different stellar populations and arm geometries share the same light
// transport. The radial dimensions use the outer optical disk as one unit.
const shapes:Record<string,readonly [number,number,number,number,number,number]>={
 // Profile, arm family, winding, axial support, optical intensity, phase.
 milkyway:[0,2,3.88,.49,1.11,1.86],
 andromeda:[1,2,5.25,.50,1.08,-1.23],
 triangulum:[2,3,3.10,.49,.95,2.52],
 lmc:[3,1,1.2,.49,.90,-.88],
 smc:[4,1,1.1,.49,.64,1.31],
 whirlpool:[5,2,3.11,.49,1.08,1.99],
 centaurus:[6,2,2.9,.74,1.12,-.16],
 sombrero:[7,1,7.15,.57,1.12,-.55],
 m87:[8,1,1,.85,1.12,1.29],
}
const defaultShape={
 spiral:shapes.triangulum,barred:shapes.milkyway,irregular:shapes.smc,elliptical:shapes.m87
}
const value=<A>(item:A)=>({value:item})
const source=new T.Vector3(),look=new T.Vector3(),plane=new T.Vector3()
const worldUp=new T.Vector3(0,1,0),worldRight=new T.Vector3(1,0,0)

function galaxyMesh(geometry:T.PlaneGeometry,ref:Reference,noise:T.Texture,galaxy:Galaxy){
 const [profile,arms,winding,depth,intensity,phase]=shapes[galaxy.id]??defaultShape[galaxy.kind]
 const axis=galaxy.axis.clone().normalize()
 const first=new T.Vector3().crossVectors(Math.abs(axis.y)<.96?worldUp:worldRight,axis).normalize()
 const third=new T.Vector3().crossVectors(first,axis).normalize()
 const basis=new T.Matrix3().set(first.x,first.y,first.z,axis.x,axis.y,axis.z,third.x,third.y,third.z)
 const tint=new T.Color(galaxy.tint)
 const uniforms={
  ...ref,uClip:value(new T.Vector4()),
  galaxyNoise:value(noise),galaxyBasis:value(basis),galaxyEye:value(new T.Vector3()),
  galaxyDirection:value(new T.Vector3()),galaxyTint:value(new T.Vector3(tint.r,tint.g,tint.b)),
  galaxyShape:value(new T.Vector4(profile,arms,winding,phase)),
  galaxyOptics:value(new T.Vector4(depth,intensity,1,1)),
  galaxySeed:value((galaxy.seed%1013)*.008731),galaxyAngular:value(0),galaxyInterior:value(0),
 }
 const exterior=volumeMaterial(galaxy.name+' radiance and extinction',galaxyFragment,uniforms)
 const mesh=new T.Mesh(geometry,exterior)
 mesh.frustumCulled=false
 mesh.visible=false
 return {mesh,uniforms,axis,depth,basis,galaxy,exterior,interior:undefined as T.ShaderMaterial|undefined}
}

function volumeMaterial(name:string,fragmentShader:string,uniforms:Record<string,T.IUniform>){
 return new T.ShaderMaterial({
  name,vertexShader:screenVertex,fragmentShader,
  depthTest:false,depthWrite:false,transparent:true,premultipliedAlpha:true,uniforms
 })
}

// Bounds of the projected ellipsoid. The support equation yields the two
// tangent slopes. This keeps the ray integration off empty pixels even
// when an edge-on disk spans most of the viewport.
function clip(extent:T.Vector4,axes:Reference,center:T.Vector3,axis:T.Vector3,depth:number){
 const {value:right}=axes.uRight,{value:up}=axes.uUp,{value:size}=axes.uSize
 const shifted=axes.uLook.value
 look.crossVectors(up,right).normalize()
 const z=center.dot(look)
 const squash=depth*depth-1
 const radius=1.28
 const axisZ=axis.dot(look)
 const zz=radius*radius*(1+squash*axisZ*axisZ)
 const tan=Math.sqrt(zz)
 if(z < -tan)return false
 if(z<=tan){
  const outside=(side:T.Vector3,shift:number,lens:number,sign:number)=>{
   plane.copy(side).multiplyScalar(sign).addScaledVector(look,-sign*shift-lens)
   const alignment=plane.dot(axis)
   const spread=radius*Math.sqrt(plane.lengthSq()+squash*alignment*alignment)
   return center.dot(plane)>spread
  }
  const x=shifted.dot(right),y=shifted.dot(up)
  if(outside(right,x,size.x,1)||outside(right,x,size.x,-1)||
     outside(up,y,size.y,1)||outside(up,y,size.y,-1))return false
  extent.set(0,0,1,1)
  return true
 }
 const slopes=(side:T.Vector3,lens:number)=>{
  const c0=center.dot(side),axisSide=axis.dot(side),radius2=radius*radius
  const cross=radius2*squash*axisSide*axisZ
  const aa=z*z-zz,bb=c0*z-cross,cc=c0*c0-radius2*(1+squash*axisSide*axisSide)
  // Cancellation in the tangent discriminant at M87 distances is resolved
  // in JavaScript's Float64 before the screen bounds go to the vertex stage.
  const half=Math.sqrt(Math.max(0,bb*bb-aa*cc))/aa
  const midpoint=(bb/aa-shifted.dot(side))/lens
  const margin=Math.max(half/lens,.009)
  return [Math.max(-1,midpoint-margin),Math.min(1,midpoint+margin)]
 }
 const [left,rightEdge]=slopes(right,size.x)
 const [bottom,top]=slopes(up,size.y)
 if(rightEdge<=left||top<=bottom)return false
 extent.set((left+rightEdge)*.5,(bottom+top)*.5,(rightEdge-left)*.5,(top-bottom)*.5)
 return true
}

export class DeepSky{
 private readonly plates
 private readonly base
 private readonly gain=value(1)
 constructor(scene:T.Scene,private ref:Reference,noise:T.Texture,geometry:T.PlaneGeometry){
  this.base=new T.Mesh(geometry,new T.ShaderMaterial({
   name:'Extragalactic background',vertexShader:screenVertex,fragmentShader:fieldFragment,depthWrite:false,depthTest:false,
   uniforms:{...ref,deepGain:this.gain,galaxyNoise:value(noise)}
  }))
  this.base.frustumCulled=false
  this.base.renderOrder=-104
  this.base.visible=false
  this.plates=galaxies.map(galaxy=>galaxyMesh(geometry,ref,noise,galaxy))
  scene.add(this.base,...this.plates.map(plate=>plate.mesh))
 }
 update(observer:Observer|undefined,low:boolean){
  this.base.visible=!!observer
  if(!observer){for(const {mesh} of this.plates)mesh.visible=false;return}
  this.gain.value=observer.gain
  for(const plate of this.plates){
   const {mesh,uniforms,axis,depth,basis,galaxy,exterior}=plate
   source.copy(galaxy.center).sub(observer.eye).divideScalar(galaxy.radius)
   const distance=source.length()
   uniforms.galaxyEye.value.copy(source).negate().applyMatrix3(basis)
   uniforms.galaxyDirection.value.copy(source).divideScalar(Math.max(.001,distance))
   const angular=1/Math.max(1,distance)
   mesh.visible=clip(uniforms.uClip.value,this.ref,source,axis,depth)
   if(!mesh.visible)continue
   const interior=observer.host===galaxy.id
   if(interior)plate.interior??=volumeMaterial(galaxy.name+' from within',hostFragment,uniforms)
   mesh.material=interior?plate.interior!:exterior
   uniforms.galaxyOptics.value.z=interior?.11:observer.gain
   uniforms.galaxyOptics.value.w=low?0:1
   uniforms.galaxyAngular.value=angular
   uniforms.galaxyInterior.value=+interior
   // The foreground stellar pass and world overlays blend after these
   // volumes, including planets that are hundreds of AU from the camera.
   mesh.renderOrder=-1e7-Math.log2(1+distance*galaxy.radius)
  }
 }
}
