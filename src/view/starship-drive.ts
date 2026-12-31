import * as T from 'three'
import type {Flight} from '../sim/flight'
import {clamp,cross,Q,smooth,TAU,v,type V} from '../sim/math'
import {Parts,type P} from './model'
import {liner,type ShipMaterials} from './starship-materials'

const half=Math.PI*.5
const Y=v(0,1)
const additive={transparent:true,blending:T.AdditiveBlending,depthWrite:false,toneMapped:false}
const thrustPlate=22.76

// The two nozzle families share a curved divergent section. The inner
// contour runs backwards so its normals point into the bell.
function bell(p:Parts,m:ShipMaterials,inside:T.Material,core:T.Material,x:number,y:number,vacuum:boolean){
 const r=vacuum?1.197:.708,exit=vacuum?3.15:2.79,length=vacuum?2.36:1.55
 const point=(d:number,angle=0,w=0):P=>[x+Math.cos(angle)*r*w,y+Math.sin(angle)*r*w,exit+d]
 const throat=vacuum?.14:.219
 const section=[[throat,0],[throat+.022,.057],[.34,.14],[.488,.23],[.633,.36],[.766,.52],[.878,.706],[.943,.85],[1,1]]
 const profile=section.map(([w,d])=>new T.Vector2(w*r,exit-length*(1-d)))
 const outer=new T.LatheGeometry(profile,36)
 outer.rotateX(half)
 p.record(outer,m.gunmetal,[x,y,0])
 const inner=new T.LatheGeometry(profile.reverse().map(pt=>new T.Vector2(pt.x-.031,pt.y)),40)
 inner.rotateX(half)
 const uv=inner.getAttribute('uv')
 for(let i=0;i<uv.count;i++)uv.setY(i,1-uv.getY(i))
 p.record(inner,inside,[x,y,0])
 p.rim(point(0),r-.014,.043,m.steel)
 p.rim(point(-.13*length),r*.951,.024,m.steel)
 p.rim(point(-.492*length),r*.762,.036,m.bronze)
 p.rim(point(-.858*length),r*.338,.045,m.steel)
 p.tube(point(-length-.045),point(-length+.02),r*throat,core,24)
 p.tube([x,y,.04],point(-length),.427,m.gunmetal,16,.22)
 p.tube([x,y,.43],[x,y,.53],.424,m.bronze,18)
 p.tube([x,y,.09],[x,y,.28],.47,m.steel,18,.45)
 // The regenerative cooling lines follow the outer contour.
 for(let i=0;i<18;i++){
  const a=i*TAU/18
  for(const [w,d,w2,d2] of [[.366,.14,.668,.36],[.668,.36,.786,.52],[.786,.52,.89,.706],[.89,.706,1.002,.97]]){
   p.tube(point((d-1)*length,a,w),point((d2-1)*length,a,w2),i%3?.014:.023,i%6===0?m.bronze:m.steel,5,.014,true)
  }
  if(i%3===0){
   p.tube(point(.19-exit,a,.86),point(-.49*length,a,.80),.042,m.gunmetal,7)
   p.tube(point(.47-exit,a,.82),point(-.49*length,a,.80),.026,m.steel,7)
   p.tube(point(-.06,a,.994),point(-.022,a,.999),.038,m.bronze,7)
  }
 }
 return v(x,y,exit)
}

const exhaustVertex=`
 uniform float seconds,pressure,fire;
 varying vec2 along;
 varying float edge,outer;
 void main(){
  outer=float(gl_InstanceID%2);
  along=uv;
  float t=uv.y;
  float pulse=.033*sin(seconds*74.+float(gl_InstanceID/2)*3.);
  float phase=t*37.7+sin(t*17.+seconds*9.)*.14;
  float cone=mix(1.+t*3.1,1.-t*.31,pressure);
  float cell=.082*cos(phase)*pressure;
  vec3 p=position;
  p.xy*=mix(.53,1.04,outer)*cone*(1.+cell+pulse*t);
  p.z*=fire*(.88+.12*outer+pulse);
  vec4 mv=modelViewMatrix*instanceMatrix*vec4(p,1.);
  vec3 n=normalize(normalMatrix*normal);
  edge=abs(dot(n,normalize(mv.xyz)));
  gl_Position=projectionMatrix*mv;
 }`
const exhaustFragment=`
 uniform float seconds,pressure,fire;
 varying vec2 along;
 varying float edge,outer;
 void main(){
  float a=along.x*6.2831853;
  float t=along.y;
  float noise=.071*sin(19.*a-39.*t+seconds*23.)+.094*sin(11.*a+59.*t-seconds*31.)
             +.2*sin(7.*a-36.*t+seconds*18.)*t;
  float cell=pow(max(0.,cos(t*37.7+noise*.68)),3.);
  float bright=pow(1.-t,2.1)*(.73+.28*cell*pressure+noise);
  vec3 plume=mix(vec3(.16,.42,1.),vec3(.39,.21,.92),smoothstep(.0,.48,t));
  plume=mix(plume,vec3(1.,.43,.16),pressure*smoothstep(.18,.88,t));
  vec3 core=mix(vec3(.55,.82,1.),vec3(1.,.88,.62),pressure);
  vec3 tint=mix(core,plume,.28+.69*outer);
  tint=mix(tint,vec3(1.,.97,.94),.7*exp(-t*18.));
  float alpha=mix(.81,.46,outer)*bright*sqrt(.08+.92*edge)*fire;
  gl_FragColor=vec4(tint,alpha);
 }`
const glowVertex=`
 varying vec2 p;
 void main(){
  p=position.xy;
  vec4 center=modelViewMatrix*instanceMatrix*vec4(0.,0.,0.,1.);
  center.xy+=p*length(modelViewMatrix[0].xyz)*instanceMatrix[0].x;
  gl_Position=projectionMatrix*center;
 }`
const glowFragment=`
 varying vec2 p;
 uniform float fire;
 void main(){
  float r=dot(p,p);
  gl_FragColor=vec4(.49,.71,1.,fire*(.43*exp(-r*22.)+.73*exp(-r*98.)));
 }`

function engineSet(parent:T.Group,m:ShipMaterials,vacuum:boolean){
 const mount=new T.Group(),p=new Parts(),nozzle=liner(),core=new T.MeshBasicMaterial({color:0x15141a})
 mount.name=vacuum?'Raptor Vacuum × 3':'Gimballed Raptor × 3'
 mount.position.z=thrustPlate
 parent.add(mount)
 const parameters={seconds:{value:0},pressure:{value:0},fire:{value:0}}
 const gas=new T.ShaderMaterial({...additive,side:T.DoubleSide,uniforms:parameters,vertexShader:exhaustVertex,fragmentShader:exhaustFragment})
 gas.forceSinglePass=true
 const tube=new T.CylinderGeometry(1,1,1,18,40,true)
 tube.translate(0,.5,0);tube.rotateX(half)
 const plumes=new T.InstancedMesh(tube,gas,6)
 const light=new T.ShaderMaterial({...additive,uniforms:parameters,vertexShader:glowVertex,fragmentShader:glowFragment})
 const corona=new T.InstancedMesh(new T.PlaneGeometry(),light,3)
 plumes.visible=corona.visible=false
 plumes.frustumCulled=corona.frustumCulled=false
 plumes.name='Methalox exhaust';corona.name='Hot nozzle glow'
 for(let i=0;i<3;i++){
  const a=i*TAU/3+(vacuum?half:-half),arm=vacuum?2.761:.97
  const exit=bell(p,m,nozzle,core,Math.cos(a)*arm,Math.sin(a)*arm,vacuum)
  const width=vacuum?1.151:.656
  const jet=new T.Matrix4().makeScale(width,width,vacuum?24:19).setPosition(exit)
  plumes.setMatrixAt(2*i,jet);plumes.setMatrixAt(2*i+1,jet)
  corona.setMatrixAt(i,new T.Matrix4().makeScale(5*width,5*width,1).setPosition(exit))
 }
 p.finish(mount);mount.add(plumes,corona)
 plumes.count=corona.count=0
 let warmth=0,last=0
 function fire(clock:number,force:number,pressure:number){
  const power=Math.sqrt(force)
  warmth=Math.max(power,clock>=last?warmth*Math.exp(-.59*(clock-last)):0)
  last=clock
  const active=power>.043
  if(active!==plumes.visible){
   // Box3 includes invisible children. An idle vehicle ends at its skirt.
   plumes.visible=corona.visible=active
   plumes.count=active?6:0;corona.count=active?3:0
   plumes.boundingBox=corona.boundingBox=null
  }
  parameters.seconds.value=clock%400
  parameters.fire.value=power;parameters.pressure.value=pressure
  core.color.setRGB(.003+power,.005+power*1.52,.012+power*2.7)
  nozzle.emissive.setRGB(power*2.21+warmth*.61,power*2.36+warmth*.07,power*2.36)
 }
 return {mount,fire}
}

export class Raptors{
 private inner:ReturnType<typeof engineSet>
 private outer:ReturnType<typeof engineSet>
 constructor(parent:T.Group,m:ShipMaterials){
  this.inner=engineSet(parent,m,false)
  this.outer=engineSet(parent,m,true)
 }
 update(f:Flight,ease:number){
  const burn=clamp(f.s.burn),air=smooth(f.d.air.pressure,100,46000)
  const swivel=this.inner.mount.rotation
  swivel.x+=(-.06*f.axes.x*burn-swivel.x)*ease
  swivel.y+=(-.06*f.axes.y*burn-swivel.y)*ease
  this.inner.fire(f.clock,burn,air)
  // Large expansion-ratio bells are inactive in dense air and during
  // a low-throttle landing burn.
  this.outer.fire(f.clock,burn*(1-air)*smooth(burn,.15,.45),air)
 }
}

type Jet={point:V,out:V,torque:V,align:Q}
export class ReactionJets{
 private ports:Jet[]=[]
 private jets:T.InstancedMesh
 private matrix=new T.Matrix4()
 private scale=v()
 constructor(parent:T.Group,p:Parts,m:ShipMaterials){
  // Paired nozzles at two stations give pitch, yaw and roll authority.
  const port=(pos:V,out:V)=>{
   const point=pos.clone().addScaledVector(out,.111)
   p.tube(pos.clone().addScaledVector(out,-.18).toArray(),pos.toArray(),.194,m.steel,10,.159)
   p.tube(pos.toArray(),point.toArray(),.133,m.graphite,12,.154)
   p.tube(point.toArray(),point.clone().addScaledVector(out,.01).toArray(),.119,m.carbon,12)
   const torque=cross(out,point)
   torque.set(torque.x/Math.abs(pos.z),torque.y/Math.abs(pos.z),torque.z/4.5)
   this.ports.push({point,out,torque,align:new Q().setFromUnitVectors(Y,out)})
  }
  for(const side of [-1,1])for(const y of [-1,1]){
   const a=side*(y>0?.644:2.411),normal=v(Math.sin(a),Math.cos(a)),tangent=v(Math.cos(a),-Math.sin(a))
   for(const z of [-11.2,21.5]){
    const center=normal.clone().multiplyScalar(4.567).setZ(z)
    for(const sense of [-1,1])port(center.clone().addScaledVector(tangent,.246*sense),normal.clone().multiplyScalar(.8).addScaledVector(tangent,.6*sense))
   }
   port(normal.clone().multiplyScalar(4.59).setZ(24.31),v(0,0,1))
   port(normal.clone().multiplyScalar(4.57).setZ(-9.7),v(0,0,-1))
  }
  const geo=new T.CylinderGeometry(.61,.10,1,12,1,true)
  geo.translate(0,.5,0)
  const mat=new T.ShaderMaterial({...additive,side:T.DoubleSide,
   vertexShader:`varying float t;
    void main(){t=uv.y;gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);}`,
   fragmentShader:`varying float t;
    void main(){gl_FragColor=vec4(.55,.77,1.,.45*pow(1.-t,3.2));}`
  })
  mat.forceSinglePass=true
  const jets=this.jets=new T.InstancedMesh(geo,mat,this.ports.length)
  jets.name='Attitude thrusters';jets.visible=false;jets.frustumCulled=false;jets.count=0
  jets.instanceMatrix.setUsage(T.DynamicDrawUsage)
  parent.add(jets)
 }
 update(f:Flight){
  const mesh=this.jets
  mesh.visible=false;mesh.count=0;mesh.boundingBox=null
  const translation=f.translationDemand
  if(!f.s.prop||f.ap&&!f.guidance?.rendezvous||f.s.onGround||!f.jetDemand.lengthSq()&&!translation.lengthSq())return
  let count=0
  for(const {point,out,torque,align} of this.ports){
   const power=clamp((out.z?0:torque.dot(f.jetDemand))-out.dot(translation))
   if(power<.043)continue
   const pulse=1+.101*Math.sin(f.clock*63.+point.x*31.)
   this.scale.set(.74+power*.4,5.1*Math.sqrt(power)*pulse,.74+power*.4)
   mesh.setMatrixAt(count++,this.matrix.compose(point,align,this.scale))
  }
  mesh.count=count
  if(count){mesh.instanceMatrix.needsUpdate=true;mesh.visible=true}
 }
}

// These telescoping legs are a simulator addition. The shoes first clear
// the rim, then travel radially outward on six braced hydraulic struts.
export class LandingLegs{
 private group=new T.Group()
 private position=-1
 private shafts:T.InstancedMesh
 private jackets:T.InstancedMesh
 private bands:T.InstancedMesh
 private shoes:T.InstancedMesh
 private soles:T.InstancedMesh
 constructor(parent:T.Group,m:ShipMaterials){
  this.group.name='Retractable landing legs'
  parent.add(this.group)
  const set=(material:T.MeshStandardMaterial,count:number,geo:T.BufferGeometry=new T.CylinderGeometry(1,1,1,10))=>{
   // The materials are shared with Parts, whose batches use vertex AO.
   const white=new Uint8Array(geo.getAttribute('position').count*3).fill(255)
   geo.setAttribute('color',new T.BufferAttribute(white,3,true))
   const mesh=new T.InstancedMesh(geo,material,count)
   mesh.castShadow=material!==m.bronze;mesh.receiveShadow=true
   mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
   this.group.add(mesh)
   return mesh
  }
  this.shafts=set(m.steel,18)
  this.jackets=set(m.gunmetal,18)
  this.bands=set(m.bronze,12)
  this.shoes=set(m.gunmetal,6,new T.CylinderGeometry(1,.49,1,12))
  // Recessed inner tread with two coplanar annular contact surfaces.
  const sole=[[.94,-.5],[1,-.28],[1,.31],[.92,.5],[.66,.5],[.63,.19],[.48,.19],[.45,.5],[.16,.5],[.13,.19],[0,.19]]
  const geometry=new T.LatheGeometry(sole.map(([r,h])=>new T.Vector2(r,h)),12)
  this.soles=set(m.steel,6,geometry)
  const color=geometry.getAttribute('color')
  const tone=[.52,.36,.32,.11,.08,.42,.48,.19,.14,.67,.41]
  for(let i=0;i<color.count;i++){
   const k=tone[i%sole.length]
   color.setXYZ(i,k,k,k)
  }
  this.update(0)
 }
 update(position:number){
  if(this.position===position)return
  this.position=position
  this.group.visible=position>0
  const clear=smooth(position,0,.49),extend=smooth(position,.39,1)
  const scale=v(),rotation=new Q(),matrix=new T.Matrix4(),mid=v(),delta=v()
  const strut=(mesh:T.InstancedMesh,i:number,a:V,b:V,r:number)=>{
   delta.subVectors(b,a)
   scale.set(r,delta.length(),r)
   mid.copy(a).lerp(b,.5)
   rotation.setFromUnitVectors(Y,delta.normalize())
   mesh.setMatrixAt(i,matrix.compose(mid,rotation,scale))
  }
  for(let i=0;i<6;i++){
   const angle=i*TAU/6,cs=Math.cos(angle),sn=Math.sin(angle)
   const point=(r:number,z:number,t=0)=>v(cs*r-sn*t,sn*r+cs*t,z)
   const arm=3.749+3.321*extend
   const z=24.63+1.91*clear+2.46*extend
   const anchor=point(3.987,25.79),foot=point(arm,z-.195)
   // The shaft's closed end sits inside the jacket at the mounting point.
   strut(this.shafts,i,anchor.clone().lerp(foot,.022),foot,.131)
   const joint=anchor.clone().lerp(foot,.49)
   strut(this.jackets,i,anchor,joint,.197)
   strut(this.bands,i,joint,anchor.clone().lerp(foot,.529),.211)
   strut(this.bands,i+6,anchor.clone().lerp(foot,.056),anchor.clone().lerp(foot,.106),.196)
   for(let j=0;j<2;j++){
    const brace=point(3.572,25.38,(j?1:-1)*.579)
    const end=foot.clone().lerp(anchor,.162)
    const k=i+6+6*j
    strut(this.shafts,k,brace.clone().lerp(end,.025),end,.067)
    strut(this.jackets,k,brace,brace.clone().lerp(end,.515),.111)
   }
   const width=.335+.425*extend
   strut(this.shoes,i,point(arm,z-.343),point(arm,z-.088),width)
   strut(this.soles,i,point(arm,z-.1),point(arm,z),width*1.04)
  }
  for(const mesh of [this.shafts,this.jackets,this.bands,this.shoes,this.soles]){
   mesh.instanceMatrix.needsUpdate=true
   mesh.boundingSphere=null;mesh.boundingBox=null
  }
 }
}
