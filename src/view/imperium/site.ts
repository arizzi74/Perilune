import * as T from 'three'
import {districtFor,type DistrictId} from '../../imperium/districts'
import {groundHeight} from '../../imperium/terrain'
import type {ImperiumWorld} from '../../imperium/worlds'
import {Forms, type P, randomSequence, tau} from './forms'
import {bakeOcclusion,heightSampler} from './occlusion'
import {builtForms,finishes,geometryFrom,type City} from './scenery'

// Tileable stains, aggregate, and the joint lines between poured panels.
// The same surface maps are used by the WebGL and native material pipelines.
function weatheredSurface(rock=false){
 const n=384,random=randomSequence(38765)
 const image=new Uint8Array(n*n*4),relief=new Uint8Array(n*n*4)
 const field=new Float32Array(n*n),depth=new Float32Array(n*n)
 const at=(x:number,y:number)=>((y+n)%n)*n+(x+n)%n
 for(const [w,h,gain] of [[6,6,.45],[16,8,.35],[48,4,.23],[96,3,.18],[96,32,.23],[128,128,.17]]){
  const values=Float32Array.from({length:w*h},random)
  const v=(x:number,y:number)=>values[(y%h)*w+(x%w)]
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){
   const a=x*w/n,b=y*h/n,i=Math.floor(a),j=Math.floor(b)
   const f=a-i,g=b-j
   field[at(x,y)]+=gain*((1-g)*(v(i,j)*(1-f)+v(i+1,j)*f)+g*(v(i,j+1)*(1-f)+v(i+1,j+1)*f)-.5)
  }
 }
 for(let y=0;y<n;y++)for(let x=0;x<n;x++){
  const i=at(x,y),grain=random()-.5
  const joint=!rock&&(x%96===0||y%48===0)?1:0
  const erosion=field[at(x,y+17)]*.54+field[i]*.75
  const ridge=field[at(x+37,Math.round(y+erosion*12))]
  const sediment=Math.sin(y*tau*7/n+erosion*12+Math.sin(x*tau/n)*1.76+ridge*5)
  const lamina=rock?Math.sin(y*tau*26/n+erosion*4.4+ridge*3.1+sediment*.53):0
  const seam=rock?Math.max(0,1-Math.abs(lamina+.21)*2.9):0
  const wear=rock?grain*.43+field[i]*1.45+sediment*.18+ridge*.89-seam*.29:field[i]+grain*.44
  const luminance=Math.max(14,Math.min(255,(rock?154:198)+(rock?144:123)*wear-joint*89))
  image.fill(luminance,i*4,i*4+3); image[i*4+3]=255
  depth[i]=rock?wear*.59-seam*.26:wear*.54-joint*.26
 }
 for(let y=0;y<n;y++)for(let x=0;x<n;x++){
  const i=at(x,y)*4
  relief[i]=Math.max(0,Math.min(255,128+128*(depth[at(x-1,y)]-depth[at(x+1,y)])))
  relief[i+1]=Math.max(0,Math.min(255,128+128*(depth[at(x,y-1)]-depth[at(x,y+1)])))
  relief[i+2]=relief[i+3]=255
 }
 return surfaceMaps(image,relief)
}
function surfaceMaps(image:Uint8Array,relief:Uint8Array){
 const n=384
 const map=new T.DataTexture(image,n,n),normalMap=new T.DataTexture(relief,n,n)
 for(const texture of [map,normalMap]){
  texture.wrapS=texture.wrapT=T.RepeatWrapping
  texture.magFilter=T.LinearFilter
  texture.minFilter=T.LinearMipmapLinearFilter
  texture.generateMipmaps=true
  texture.needsUpdate=true
 }
 return {map,normalMap}
}
let finish:ReturnType<typeof weatheredSurface>|undefined
let basalt:typeof finish
let canopy:T.DataTexture|undefined

export type Weathering=[Uint8Array,Uint8Array,Uint8Array,Uint8Array]
export function takeWeathering():Weathering{
 finish??=weatheredSurface()
 basalt??=weatheredSurface(true)
 return [finish.map.image.data as Uint8Array,finish.normalMap.image.data as Uint8Array,
  basalt.map.image.data as Uint8Array,basalt.normalMap.image.data as Uint8Array]
}
export function installWeathering(a:Weathering){
 finish??=surfaceMaps(a[0],a[1])
 basalt??=surfaceMaps(a[2],a[3])
}

// Branchlets in a tile are alpha-tested on intersecting, independently
// oriented fans of foliage. The trunk and main limbs are solid geometry.
function leaves(){
 const n=256,rgba=new Uint8Array(n*n*4),random=randomSequence(9337)
 for(let branch=0;branch<257;branch++){
  const t=random(),width=.19+.81*Math.pow(1-t*t,1.41)
  const base=n*(t*.84+.057)
  const dx=(random()>.5?1:-1)*n*(.17+.304*random())*width
  const dy=n*(.038+.091*random())
  const lean=(random()-.5)*.112*n
  const tone=48+78*random()+43*t
  for(let l=0;l<305;l++){
   const q=random()
   const x=Math.floor(n*.5+q*dx+(random()-.5)*11+lean*t)
   const y=Math.floor(base+dy*(q*q+.74*(random()-.5))-.014*n*Math.sin(q*7.1))
   if(x<1||x>=n-1||y<0||y>=n)continue
   const i=(y*n+x)*4,v=Math.min(255,tone+89*random()+32*q)
   rgba.fill(v,i,i+3);rgba[i+3]=255
  }
 }
 const map=new T.DataTexture(rgba,n,n)
 map.magFilter=T.LinearFilter
 map.minFilter=T.LinearMipmapLinearFilter
 map.generateMipmaps=true
 map.needsUpdate=true
 return map
}

type Animation=(time:number,eye:T.Vector3,low:boolean)=>void
export type SunDirection={x:number,y:number,z:number}
export class Site {
 readonly group=new T.Group()
 readonly landmark=new T.Vector3()
 readonly sunDepth:Uint8Array
 readonly roof:Float32Array
 readonly sunSlope=new T.Vector2(1.84,-1.84)
 private readonly sunlight:number
 heightAt: (x:number,z:number)=>number = ()=>-Infinity
 readonly stone:Forms
 readonly alloy:Forms
 readonly lamps:Forms
 readonly rock:Forms
 readonly trees:Forms
 readonly shade:Forms
 readonly animate:Animation[]=[]
 readonly grain:number
 readonly random:()=>number
 readonly materials:Record<'stone'|'alloy'|'rock'|'trees'|'lamps'|'shade',T.Material>
 readonly lamp:number
 readonly dark:boolean
 readonly reduced=typeof matchMedia==='function'?matchMedia('(prefers-reduced-motion: reduce)'):undefined
 day=1
 thumperAge=-1
 wormClock?:number
 danger=false

 readonly offset:number
 constructor(readonly world:ImperiumWorld,toSun?:SunDirection,readonly district:DistrictId='shield',readonly prepared?:City,location:'exterior'|'vault'='exterior'){
  // Interior lighting still needs the two colour passes. There is no
  // outside terrain projection or free flight below the lift lock.
  const samples=location==='vault'?0:1024*1024
  this.sunDepth=prepared?.sunDepth??new Uint8Array(samples)
  this.roof=prepared?.roof??new Float32Array(samples)
  this.stone=prepared?builtForms:new Forms()
  this.alloy=prepared?builtForms:new Forms()
  this.lamps=prepared?builtForms:new Forms()
  this.rock=prepared?builtForms:new Forms()
  this.trees=prepared?builtForms:new Forms()
  this.shade=prepared?builtForms:new Forms()
  this.offset=districtFor(world.id,district).x
  if(this.offset){
   this.group.position.set(this.offset,-this.offset*this.offset/(world.radiusKm*2000),0)
   this.group.rotation.z=-this.offset/(world.radiusKm*1000)
  }
  // Project along the light ray onto the local XZ plane. Limit the total
  // horizontal reach at grazing angles while preserving the sun's azimuth.
  this.sunlight=toSun?T.MathUtils.smoothstep(toSun.y,0,.09):1
  if(toSun){
   const {x,y,z}=toSun
   const divisor=Math.max(.09,y,Math.hypot(x,z)/7)
   if(y>0)this.sunSlope.set(-x/divisor,-z/divisor)
   else this.sunSlope.set(0,0)
  }
  this.group.name=world.site
  this.grain=Array.from(world.id).reduce((s,c)=>(Math.imul(s,31)+c.charCodeAt(0))>>>0,3343)
  this.random=randomSequence(this.grain)
  this.dark=world.id==='giedi'
  this.lamp=this.dark?0xf8f8ff:world.id==='ix'?0xff8c39:world.biome==='storm'?0xc2eaff:0xffcf84
  finish??=weatheredSurface()
  basalt??=weatheredSurface(true)
  this.materials={
   stone:new T.MeshStandardMaterial({vertexColors:true,roughness:this.dark?.4:world.biome==='storm'?.66:.9,metalness:.035,...finish}),
   alloy:new T.MeshStandardMaterial({vertexColors:true,roughness:this.dark?.27:world.biome==='storm'?.29:.49,metalness:.34,...finish,normalScale:new T.Vector2(.36,.36)}),
   rock:new T.MeshStandardMaterial({vertexColors:true,roughness:.94,side:T.DoubleSide,...basalt,normalScale:new T.Vector2(2.5,2.5)}),
   trees:new T.MeshStandardMaterial({vertexColors:true,roughness:1,side:T.DoubleSide,map:canopy??=leaves(),alphaTest:.39}),
   lamps:new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide}),
   shade:new T.MeshBasicMaterial({vertexColors:true,transparent:true,depthWrite:false,side:T.DoubleSide,forceSinglePass:true})
  }
 }
 ground(x:number,z:number){return groundHeight(x+this.offset,z,this.world)}
 pick<T>(list:readonly T[]){return list[Math.floor(this.random()*list.length)]}

 mount(forms:Forms,material:T.Material,name:string,parent:T.Object3D=this.group,tile=1){
  const mesh=new T.Mesh(forms.geometry(tile),material)
  mesh.name=name
  mesh.receiveShadow=material instanceof T.MeshStandardMaterial
  parent.add(mesh)
  return mesh
 }
 bake(){
  const solids:T.Mesh[]=[]
  for(const name of finishes){
   if(this.prepared){
    const part=this.prepared.parts[name]
    if(!part)continue
    const mesh=new T.Mesh(geometryFrom(part),this.materials[name])
    mesh.name=name
    mesh.receiveShadow=mesh.material instanceof T.MeshStandardMaterial
    this.group.add(mesh)
    continue
   }
   if(this[name].empty)continue
   const mesh=this.mount(this[name],this.materials[name],name,this.group,name==='stone'?89:name==='alloy'?24:name==='rock'?137:1)
   if(mesh.receiveShadow)solids.push(mesh)
  }
  if(!this.prepared)this.heightAt=bakeOcclusion(solids,this.sunDepth,this.sunSlope,this.sunlight,this.roof)
  else if(this.roof.length)this.heightAt=heightSampler(this.roof)
 }

 // Contact occlusion, draped over the same terrain used by the flight model.
 // Directional shadows cover the vehicle and its immediate surroundings.
 shadow(x:number,z:number,rx:number,rz:number,opacity=.56,height?:number){
  if(this.prepared)return
  const point=(angle:number,r:number):P=>{
   const a=x+Math.sin(angle)*rx*r,b=z+Math.cos(angle)*rz*r
   return [a,height??this.ground(a,b)+.25,b]
  }
  const rings=height===undefined&&Math.max(rx,rz)>90?5:2
  for(let j=0;j<rings;j++)for(let i=0;i<16;i++){
   const a=i*tau/16,b=(i+1)*tau/16,u=j/rings,v=(j+1)/rings
   const c=opacity*(1-u*u),d=opacity*(1-v*v)
   this.shade.face(0x19140f,point(a,u),point(a,v),point(b,v),j?point(b,u):undefined,1,1,1,1,[c,d,d,c])
  }
 }
 update(time:number,eye:T.Vector3,low:boolean,day=1){
  this.day=day
  for(const animate of this.animate)animate(time,eye,low)
 }
 dispose(){
  const geometries=new Set<T.BufferGeometry>(),materials=new Set<T.Material>(Object.values(this.materials))
  this.group.traverse(o=>{
   if(o instanceof T.InstancedMesh)o.dispose()
   if(o instanceof T.Mesh){
    geometries.add(o.geometry)
    if(Array.isArray(o.material))o.material.forEach(m=>materials.add(m))
    else materials.add(o.material)
   }
  })
  for(const geometry of geometries)geometry.dispose()
  for(const material of materials)material.dispose()
  this.heightAt=()=>-Infinity
  this.group.clear()
  this.animate.length=0
 }
}
