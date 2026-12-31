import * as T from 'three'
import {Q,TAU,v,V,clamp} from '../../sim/math'
import type {Flight} from '../../sim/flight'
import type {P} from '../../view/model'
import {Yard,dirs} from './yard'

const z=v(0,0,1)
type Exhaust={point:P,axis:V,radius:number,length:number,control?:V}
export type HardwareFrame=Pick<Flight,'s'|'clock'|'jetDemand'|'translation'>&{portOpen?:boolean}
type Tick=(f:HardwareFrame)=>void

// Axial, expanding rocket plume with a fading, broken edge. Cold-gas jets
// and hypergolic thrusters have short plumes, NTR hydrogen a longer core.
const vertex=`
 varying vec2 vUV;
 uniform float clock,fire;
 void main(){
  vUV=uv;
  float t=uv.y;
  vec3 p=position;
  float width=(.94+.49*t+1.79*t*t)*(.95+.05*sin(24.*t-clock*30.));
  p.xy*=width;
  p.z*=.32+.68*sqrt(fire);
  gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
 }`
const fragment=`
 varying vec2 vUV;
 uniform vec3 tint;
 uniform float clock,fire;
 void main(){
  float t=vUV.y,u=vUV.x*6.283185;
  float jet=sin(21.*t-29.*clock+1.3*sin(5.*u))*sin(64.*t-clock*34.+sin(13.*u));
  float core=exp(-6.*t);
  float opacity=pow(1.-t,2.4)*(.32+core*.55+.08*jet);
  vec3 c=mix(tint,vec3(.99,.96,.85),core);
  gl_FragColor=vec4(c,opacity*smoothstep(0.,.04,fire)*(.5+.5*sqrt(fire)));
  #include <colorspace_fragment>
 }`
function plumeGeometry(){
 const g=new T.CylinderGeometry(1,1,1,18,16,true)
 g.translate(0,.5,0);g.rotateX(Math.PI/2)
 return g
}
let plume:T.BufferGeometry|undefined
export class Hardware extends Yard{
 readonly group=new T.Group()
 readonly motions:Tick[]=[]
 private jets:Exhaust[]=[]
 // A bell extends from its throat to exit, always along positive local Z.
 bell(exit:P,r:number,len:number,active=true,plumeLength=8*r){
  const [x,y,z]=exit,{m}=this
  const pt=(t:number):P=>[x,y,z+len*(t-1)]
  const levels=[[0,.24],[.14,.31],[.34,.57],[.66,.84],[1,1]]
  for(let i=1;i<levels.length;i++){
   const [s,a]=levels[i-1],[t,b]=levels[i]
   this.tube(pt(s),pt(t),a*r,m.liner,28,b*r,true)
   this.rim(pt(t),r*b,r*(i===4?.037:.021),i===2?m.brass:m.metal,undefined,24)
  }
  this.tube(pt(-.18),pt(.14),r*.33,m.shadow,20)
  for(const k of dirs){
   this.tube([x+k*.51*r,y,z-len],[x+k*.54*r,y,z-len*.66],r*.067,m.metal,7)
   this.tube([x,y+k*.58*r,z-len],[x,y+k*.54*r,z-len*.68],r*.067,m.brass,7)
  }
  if(active)this.jets.push({point:exit,axis:v(0,0,1),radius:r*.89,length:plumeLength})
 }
 // Annular tunnel and capture hardware at the forward end.
 adapter(front:number,r:number){
  const {m}=this
  this.tube([0,0,front+.16*r],[0,0,front+.74*r],r,m.grey,24,r*1.12)
  this.tube([0,0,front],[0,0,front+.23*r],r*.95,m.shadow,24)
  this.tube([0,0,front-.01],[0,0,front+.08*r],r*.6,m.white,24)
  this.rim([0,0,front-.012],r*.466,r*.018,m.grey,undefined,24)
  this.rim([0,0,front-.021],r*.182,r*.022,m.carbon,undefined,16)
  this.box([r*.077,r*.52,r*.052],[0,0,front-.047],m.metal,.009)
  this.box([r*.54,r*.081,r*.05],[0,0,front-.05],m.brass,.011)
  this.tube([0,0,front-.084],[0,0,front-.027],r*.073,m.shadow,8)
  this.rim([0,0,front+.015],r*.9,r*.065,m.metal,undefined,24)
  for(let i=0;i<6;i++){
   const a=i/6*TAU
   this.box([.19*r,.13*r,.1*r],[r*.73*Math.cos(a),r*.73*Math.sin(a),front],i%3===0?m.lamp:m.grey,0,[0,0,a])
  }
 }
 // Thruster quads use the real local translational or rotational command.
 quad(origin:P,out:V,size:number){
  const d=out.clone().normalize(),right=v().crossVectors(d,z).normalize()
  const q=new Q().setFromUnitVectors(v(0,1),d)
  const base=v(...origin)
  this.record(new T.BoxGeometry(size*2,size*1.44,size*2).applyQuaternion(q),this.m.white,origin)
  for(const a of dirs)for(const dir of [z,right]){
   const axis=dir.clone().multiplyScalar(a)
   const start=base.clone().addScaledVector(axis,size*.86)
   const tip=base.clone().addScaledVector(axis,size*1.79)
   this.tube(start.toArray(),tip.toArray(),size*.24,this.m.carbon,10,size*.47,true)
   this.tube(start.toArray(),tip.clone().addScaledVector(axis,-size*.1).toArray(),size*.24,this.m.shadow,10,size*.4)
   this.jets.push({point:tip.toArray(),axis,radius:size*.36,length:size*9.5,control:axis.clone().negate()})
  }
 }
 vernier(point:P,axis:V,r:number,main=false){
  const end=v(...point)
  this.tube(end.clone().addScaledVector(axis,-r*2).toArray(),point,.58*r,this.m.grey,10,r)
  this.tube(point,end.addScaledVector(axis,r*.04).toArray(),r*.81,this.m.shadow,10)
  this.jets.push({point,axis,radius:r*.88,length:r*(main?16:9),control:main?undefined:axis.clone().negate()})
 }
 dish(center:P,normal:V,r:number){
  const n=normal.clone().normalize(),a=v(...center)
  const at=(d:number)=>a.clone().addScaledVector(n,d*r).toArray()
  this.tube(at(-.54),at(.04),r*.12,this.m.grey)
  this.tube(at(-.07),at(.19),r*.34,this.m.white,20,r)
  this.tube(at(.19),at(.64),r*.036,this.m.metal,6)
  this.ball(at(.7),r*.121,this.m.brass)
  this.ring(at(.19),n,r,.036*r,this.m.grey)
 }
 commission(cool=false){
  this.finish(this.group)
  plume??=plumeGeometry()
  const mount=new T.Group()
  this.group.add(mount)
  for(const jet of this.jets){
   const {point,axis,length,radius,control}=jet
   const params={clock:{value:0},fire:{value:0},tint:{value:new T.Color(control?0xa9d7fe:cool?0x788eff:0xff974d)}}
   const shader=new T.ShaderMaterial({uniforms:params,vertexShader:vertex,fragmentShader:fragment,
    transparent:true,blending:T.AdditiveBlending,depthWrite:false,side:T.DoubleSide,toneMapped:false})
   shader.forceSinglePass=true
   const mesh=new T.Mesh(plume,shader)
   mesh.position.set(...point);mesh.quaternion.setFromUnitVectors(z,axis)
   mesh.scale.set(radius,radius,length);mesh.visible=false
   mesh.frustumCulled=false;mount.add(mesh)
   const torque=v().crossVectors(v(...point),control??z).normalize()
   this.motions.push(f=>{
    const power=control?clamp(f.translation.dot(control)+torque.dot(f.jetDemand)):f.s.burn
    mesh.visible=power>.003
    if(!mesh.visible)return
    params.fire.value=power;params.clock.value=f.clock%92
   })
  }
 }
}
