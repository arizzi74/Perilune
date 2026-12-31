import * as T from 'three'
import {clamp,seeded,smooth,v} from '../../sim/math'
import type {PadFrame} from './contract'
import type {Glint} from './pad-steel'
import {patchPadSteelShader} from './pad-shaders.js'
import {registerTerrain} from '../../webgpu/terrain-binding'

// Independently seeded channels, shared by the coast, concrete, and spray.
// Mips keep small wavelets and machining marks from flickering on ascent.
function grain(){
 const rng=seeded(18173),size=256
 const data=new Uint8Array(size*size*4)
 for(let i=0;i<data.length;i++)data[i]=rng()*256
 const t=new T.DataTexture(data,size,size)
 t.wrapS=t.wrapT=T.RepeatWrapping
 t.magFilter=T.LinearFilter;t.minFilter=T.LinearMipmapLinearFilter
 t.generateMipmaps=true;t.needsUpdate=true
 return t
}
const u=<T>(value:T)=>({value})
export class PadLight{
 readonly noise=grain()
 readonly uniforms={
  yardNoise:u(this.noise),yardTime:u(0),yardSun:u(v()),yardEye:u(v()),
  yardNight:u(0),yardFlash:u(0),yardMist:u(0),yardWet:u(0),yardHaze:u(v())
 }
 readonly alloy=new T.MeshStandardMaterial({roughness:.674,metalness:.18,vertexColors:true,transparent:true})
 // One stationary flood on the vehicle, independent of engine lighting.
 readonly flood=new T.PointLight(0xfff1de,0,154,2)
 constructor(){
  this.flood.position.set(-5,91,46)
  this.alloy.name='Coastal steel'
  registerTerrain(this.alloy,'padSteel',this.uniforms)
  this.alloy.onBeforeCompile=s=>{
   Object.assign(s.uniforms,this.uniforms)
   patchPadSteelShader(s)
  }
 }
 update({time,ambientTime,sun,camera,throttle,lift}:PadFrame){
  const u=this.uniforms
  const night=1-smooth(sun.y,-.077,.14)
  const day=smooth(sun.y,-.094,.25)
  const dawn=smooth(sun.y,-.13,.027)*(1-smooth(sun.y,.025,.44))
  const impinge=clamp(throttle)*(1-smooth(lift,1,135))
  u.yardTime.value=ambientTime??time;u.yardSun.value.copy(sun);u.yardEye.value.copy(camera)
  u.yardHaze.value.set(.005+.383*day+.118*dawn,.009+.541*day+.071*dawn,.017+.673*day+.052*dawn)
  u.yardNight.value=night
  u.yardFlash.value=impinge
  u.yardWet.value=smooth(time,-4.4,-2.1)*(1-smooth(time,28,102))
  u.yardMist.value=smooth(time,-4.1,-2.7)*(1-smooth(time,4,12))
  this.flood.intensity=night*6630
 }
}

export function glints(lamps:Glint[],light:PadLight){
 const buffer=new T.InstancedBufferGeometry()
 const p:number[]=[],r:number[]=[],type:number[]=[]
 for(const a of lamps){p.push(a.x,a.y,a.z);r.push(a.radius);type.push(a.kind)}
 buffer.setAttribute('position',new T.Float32BufferAttribute([-1,-1,0,1,-1,0,-1,1,0,1,1,0],3))
 buffer.setAttribute('site',new T.InstancedBufferAttribute(new Float32Array(p),3))
 buffer.setAttribute('extent',new T.InstancedBufferAttribute(new Float32Array(r),1))
 buffer.setAttribute('kind',new T.InstancedBufferAttribute(new Float32Array(type),1))
 buffer.setIndex([0,1,2,2,1,3]);buffer.instanceCount=lamps.length
 const mat=new T.ShaderMaterial({
  depthWrite:false,blending:T.AdditiveBlending,transparent:true,uniforms:light.uniforms,
  vertexShader:`
   attribute vec3 site;attribute float extent,kind;
   uniform float yardNight,yardTime;
   varying vec2 offset;varying vec3 tint;
   void main(){
    vec4 p=modelViewMatrix*vec4(site,1.);
    float r=extent*clamp(-p.z*.0036,1.,3.);
    p.xy+=position.xy*r;
    p.z+=min(.64,extent*.26);
    gl_Position=projectionMatrix*p;
    offset=position.xy;
    float pulse=kind>2.5?(.19+.81*smoothstep(-.57,.82,sin(3.1*yardTime))):1.;
    vec3 rgb=kind>2.5?vec3(1.,.04,.013):kind>1.5?vec3(1.,.49,.128):vec3(.73,.896,1.);
    tint=rgb*(.093+1.65*yardNight)*pulse*(1.-smoothstep(1270.,4590.,-p.z));
   }`,
  fragmentShader:`
   varying vec2 offset;varying vec3 tint;
   void main(){
    float r=length(offset);
    float core=1.-smoothstep(.007,.131,r);
    float fog=exp(-5.4*r)*(1.-smoothstep(.5,.99,r));
    float streak=exp(-68.*abs(offset.y)-5.*abs(offset.x));
    gl_FragColor=vec4(tint,core+.35*fog+.27*streak);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
   }`
 })
 const points=new T.Mesh(buffer,mat)
 points.name='Work lamps and beacons';points.frustumCulled=false;points.renderOrder=5
 return points
}
