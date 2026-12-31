import * as T from 'three'
import {isGiant} from '../../sim/world'
import {clamp,smooth} from '../../sim/math'
import type {Flight} from '../../sim/flight'

// A camera-adapted approximation of the incandescent gas in jovian.frag.
// Only the extrapolated interiors of hot giants reach these temperatures.
// Keep a weak cool cast at the upper end and preserve the hull's own glow.
const white=new T.Color(.91,.77,.625),blueWhite=new T.Color(.50,.637,.87)
export function deepScatter(color:T.Color,temperature:number,opacity:number){
 const adaptation=smooth(temperature,2890,6230)*opacity
 if(adaptation>0)color.lerp(white,adaptation).lerp(blueWhite,smooth(temperature,6220,15100)*opacity)
 return adaptation
}

export function cloudRadiance(f:Flight,flash:number,sky:T.Color){
 const {d,s}=f
 if(!isGiant(d.id)||s.vehicle!=='pl01'||f.jump||d.air.pressure<190){
  sky.setScalar(0)
  return 0
 }
 const p=d.air.pressure
 const strength=smooth(Math.log(p),Math.log(190),Math.log(59000))
 const depth=1-Math.exp(-p/240000)
 const thermal=smooth(d.air.temperature,590,1540)
 const sparkle=clamp(flash)*1.8
 const warm=d.id==='jupiter'||d.id==='saturn'
 // Cold hydrocarbon or ammonia decks, with a warmer glow at depth.
 sky.setRGB(
  .54+(warm?.42:0)+thermal*.61,
  .75+(warm?.055:.10)-thermal*.35,
  (warm?.77:1.04)-thermal*.57
 )
 const adaptation=deepScatter(sky,d.air.temperature,depth)
 sky.r+=sparkle;sky.g+=sparkle*1.16;sky.b+=sparkle*1.34
 sky.multiplyScalar(strength*(.78-.38*depth+thermal*.28))
 return smooth(s.skin,755,1560)*(1-.74*adaptation)
}

const cloudMaterials=new WeakSet<T.Material>()
export function cloudLightMaterial(material:T.Material){return cloudMaterials.has(material)}

// In thick clouds the light arriving at a grazing angle is no longer
// black sky. Approximate the unresolved high-angle response of the tiles
// and a thin layer of illuminated mist between the spacecraft and camera.
export class CloudLight{
 private sky={value:new T.Color(0)}
 private up={value:new T.Vector3()}
 private hot={value:0}
 constructor(hull:T.Group){
  const done=new Set<T.MeshStandardMaterial>()
  hull.traverse(o=>{
   if(!(o instanceof T.Mesh)||!(o.material instanceof T.MeshStandardMaterial))return
   const mat=o.material
   if(done.has(mat)||mat.transparent)return
   done.add(mat)
   cloudMaterials.add(mat)
   const shader=mat.onBeforeCompile
   mat.onBeforeCompile=(s,renderer)=>{
    shader.call(mat,s,renderer)
    s.uniforms.surround=this.sky;s.uniforms.airZenith=this.up;s.uniforms.hullHot=this.hot
    s.fragmentShader=`uniform vec3 surround,airZenith;uniform float hullHot;\n`+
    s.fragmentShader.replace('#include <opaque_fragment>',`
     if(surround.r>.00001){
      float grazing=1.-clamp(abs(dot(normal,normalize(vViewPosition))),0.,1.);
      float hemi=clamp(.53+.47*dot(normal,airZenith),0.,1.);
      float fresnel=.026+.51*grazing*grazing*grazing;
      float mist=min(.014,.00017*length(vViewPosition));
      vec3 bounce=surround*((.16+.84*hemi)*fresnel+mist);
      outgoingLight+=bounce+vec3(.21,.036,.004)*hullHot;
     }
     #include <opaque_fragment>`)
   }
   mat.customProgramCacheKey=()=> 'atmospheric-shell-1'
  })
 }
 clear(){this.sky.value.setScalar(0);this.hot.value=0}
 update(f:Flight,cam:T.Camera,flash:number){
  this.hot.value=cloudRadiance(f,flash,this.sky.value)
  if(this.sky.value.r>.00001)this.up.value.copy(f.d.n).transformDirection(cam.matrixWorldInverse)
 }
}
