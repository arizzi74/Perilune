import * as T from 'three'
import {Flight} from '../sim/flight'
import {v,V,Q,clamp,cross} from '../sim/math'
import {Parts,Palette} from './model'

// A port's exhaust opposes both the commanded force and the torque given by
// the lever arm cross its thrust direction. The nozzles use one draw call
// for all visible plumes, including the final station-keeping approach.
type Port={pos:V,out:V,reaction:V,rotation:Q}
export class Jets{
 private ports:Port[]=[]
 private mesh:T.InstancedMesh
 private transform=new T.Matrix4()
 private scale=v()
 constructor(parent:T.Group,p:Parts,m:Palette){
  const port=(pos:V,out:V,mount=true)=>{
   if(mount){
    p.tube(pos.clone().addScaledVector(out,-.23).toArray(),pos.toArray(),.168,m.dark,10,.136)
    p.tube(pos.toArray(),pos.clone().addScaledVector(out,.028).toArray(),.117,m.black,10)
   }
   this.ports.push({pos,out,reaction:cross(out,pos).normalize(),rotation:new Q().setFromUnitVectors(v(0,1),out)})
  }
  for(const s of [-1,1]){
   for(const z of [-1.25,3.3]){
    port(v(s*1.49,1.56,z),v(0,1),false)
    port(v(s*1.1,-1.54,z),v(0,-1))
   }
   for(const y of [-1,1])port(v(3.43*s,y*1.386,.88),v(0,y))
   port(v(s*2.02,.16,-4.71),v(s))
   port(v(s*4.44,.48,4.14),v(s))
   port(v(3.23*s,-.22,-4.81),v(0,0,-1))
   port(v(5.71*s,.433,5.86),v(0,0,1))
  }
  p.finish(parent)
  const geo=new T.CylinderGeometry(.68,.094,1,16,1,true)
  geo.translate(0,.5,0)
  const mat=new T.ShaderMaterial({
   transparent:true,blending:T.AdditiveBlending,depthWrite:false,side:T.DoubleSide,
   vertexShader:`
    varying float h;
    varying float edge;
    void main(){
     h=uv.y;
     vec4 cam=modelViewMatrix*instanceMatrix*vec4(position,1.);
     vec3 axis=normalize(normalMatrix*mat3(instanceMatrix)*vec3(0.,1.,0.));
     vec3 face=normalize(normalMatrix*mat3(instanceMatrix)*vec3(normal.x,0.,normal.z));
     edge=.24+.76*abs(dot(normalize(cam.xyz),normalize(face-.41*axis)));
     gl_Position=projectionMatrix*cam;
    }`,
   fragmentShader:`
    varying float h;
    varying float edge;
    void main(){
     float core=exp(-h*12.);
     float val=(.81*core+.42*pow(1.-h,2.4))*sqrt(edge);
     gl_FragColor=vec4(mix(vec3(.33,.63,1.),vec3(.99,.961,.825),core),val);
    }`
  })
  mat.forceSinglePass=true
  this.mesh=new T.InstancedMesh(geo,mat,this.ports.length)
  this.mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
  this.mesh.frustumCulled=false;this.mesh.visible=false
  parent.add(this.mesh)
 }
 update(f:Flight){
  const mesh=this.mesh
  mesh.visible=false
  const translation=f.translationDemand
  if(!f.s.prop||f.ap&&!f.guidance?.rendezvous||f.s.onGround||!f.jetDemand.lengthSq()&&!translation.lengthSq())return
  let count=0
  for(const {pos,out,reaction,rotation} of this.ports){
   // Forward and reverse jets use separate symmetric pairs.
   const rotate=out.z===0?reaction.dot(f.jetDemand):0
   const power=clamp(-translation.dot(out)+rotate)
   if(power<.04)continue
   const w=Math.sqrt(power),pulse=1+.088*Math.sin(f.clock*73+pos.x*103)
   this.scale.set(.55+.45*w,3.68*w*pulse,.55+.45*w)
   mesh.setMatrixAt(count++,this.transform.compose(pos,rotation,this.scale))
  }
  mesh.count=count
  if(count){mesh.instanceMatrix.needsUpdate=true;mesh.visible=true}
 }
}
