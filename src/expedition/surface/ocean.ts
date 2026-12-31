import * as T from 'three'
import {seeded,smooth,type V,TAU} from '../../sim/math'
import {Parts,standard} from '../../view/model'
import {groundHeight} from '../../view/ground-height'
import type {RideMotion} from './mobility'
import type {WaterColumn} from './hydrography'
import {waterLight,boundaryMaterial,suspension,waterSky,crystals} from './ocean-shaders'
import {shoals} from './pelagic'

function boundary(water:WaterColumn,lights:ReturnType<typeof waterLight>,small:boolean,position:V){
 const n=small?156:244
 const rift=water.channel
 const grid=new T.PlaneGeometry(676,676,n,n)
 grid.rotateX(-Math.PI/2)
 const vertex=grid.attributes.position
 let cx=Infinity,cz=Infinity,passage=false
 // Slide the collision and lighting mesh in whole cells. Keep the
 // higher-resolution station grid when the probe returns to its passage.
 function update(p:V){
  const dense=!!rift&&Math.hypot(p.x-rift.origin.x,p.z-rift.origin.z)<288
  if(dense===passage&&(dense||Math.max(Math.abs(p.x-cx),Math.abs(p.z-cz))<137))return
  passage=dense
  const step=676/n
  cx=Math.round(p.x/step)*step
  cz=Math.round(p.z/step)*step
  water.boundary=undefined
  water.center(cx,cz)
  for(let i=0;i<vertex.count;i++){
   const u=2*(i%(n+1))/n-1,w=2*Math.floor(i/(n+1))/n-1
   let x=cx+u*338,z=cz+w*338
   if(rift&&dense){
    x=rift.origin.x+rift.alongX*64+(rift.alongX?165:65)*u+535*u*u*u
    z=rift.origin.z+rift.alongZ*64+(rift.alongZ?165:65)*w+535*w*w*w
   }
   vertex.setXYZ(i,x,water.frozen?water.roof(x,z):water.bed(x,z),z)
  }
  vertex.needsUpdate=true
  grid.computeVertexNormals()
  grid.computeBoundingSphere()
  water.boundary=groundHeight(grid)
 }
 update(position)
 const surface=new T.Mesh(grid,boundaryMaterial(lights))
 surface.name=water.frozen?'Keel of the ice shell':'Hydrocarbon sea floor'
 return {surface,update}
}

// A pair of lit sampling pendants hangs from the shell at each crossing.
// The measured roof keeps the moorings attached on low-resolution meshes.
function survey(scene:T.Scene,water:WaterColumn){
 const route=water.channel!,b=new Parts()
 const steel=standard(0xb9cbd4,.58,.35),black=standard(0x213245,.33,.57)
 const amber=standard(0xf49d31,.24,.46,{emissive:0x471700})
 const cold=new T.MeshBasicMaterial({color:0xb1fcff}),warm=new T.MeshBasicMaterial({color:0xffbb60})
 for(const p of route.stations){
  for(const s of [-1,1]){
   const x=p.x-route.alongZ*4.52*s,z=p.z+route.alongX*4.52*s
   const y=p.y+.74,lamp=s===-1?warm:cold,top=water.roof(x,z)
   b.tube([x,top+.73,z],[x,top-.58,z],.325,steel,14,.241)
   b.tube([x,top-.38,z],[x,top-.52,z],.294,lamp,14)
   b.tube([x,top,z],[x,y,z],.026,black,7)
   b.tube([x,y+.77,z],[x,y-.78,z],.177,steel,12)
   b.tube([x,y+.41,z],[x,y-.41,z],.21,amber,12)
   for(const a of [-1,1]){
    const h=y+a*.61
    b.tube([x,h-.11,z],[x,h+.11,z],.207,black,12)
    b.tube([x,h-.045,z],[x,h+.045,z],.21,lamp,12)
    for(let i=0;i<6;i++){
     const px=x+.264*Math.cos(TAU*i/6),pz=z+.264*Math.sin(TAU*i/6)
     b.tube([x,h,z],[px,h,pz],.027,steel,6)
     if(a===1)b.tube([px,y-.61,pz],[px,y+.61,pz],.022,steel,6)
    }
   }
   b.tube([x,y-.78,z],[x,y-1.09,z],.17,black,12,.081)
   b.ball([x,y-1.11,z],.083,lamp)
   b.tube([x,y+.78,z],[x,y+1.12,z],.099,lamp,12)
  }
 }
 // The last passage opens into a broader cavity with a tethered
 // communications relay. Leave a free path underneath for manual dives.
 const p=route.at(146,2.1),x=p.x,y=-9.2,z=p.z
 const anchor=water.roof(x,z)
 b.tube([x,anchor+.86,z],[x,anchor-.32,z],.74,steel,16,.47)
 b.tube([x,anchor-.32,z],[x,anchor-.51,z],.461,black,16,.23)
 b.tube([x,anchor-.38,z],[x,anchor-.43,z],.429,cold,16)
 b.tube([x,anchor,z],[x,y,z],.085,steel,8)
 b.tube([x,y+2.6,z],[x,y+1.5,z],.58,black,16,.91)
 b.tube([x,y+2.18,z],[x,y+1.98,z],.81,cold,16)
 b.tube([x,y+1.5,z],[x,y+.24,z],.91,amber,16)
 b.tube([x,y+.28,z],[x,y-.35,z],.97,steel,16,.51)
 b.tube([x,y+.23,z],[x,y+.07,z],.95,warm,16)
 b.ball([x,y-.34,z],.51,black)
 b.rim([x,y+.95,z],1.52,.052,steel,[Math.PI*.5,0,0],24)
 for(let i=0;i<6;i++){
  const c=Math.cos(TAU*i/6),s=Math.sin(TAU*i/6)
  const px=x+c*1.52,pz=z+s*1.52
  b.tube([x+c*.71,y+1.79,z+s*.71],[px,y+.95,pz],.052,steel,7)
  b.tube([x+c*.71,y+.32,z+s*.71],[px,y+.95,pz],.052,black,7)
  b.tube([px,y+.94,pz],[px,y+.73,pz],.131,cold,9)
  b.tube([px,y+.71,pz],[px,y+.23,pz],.059,black,7)
 }
 b.finish(scene,false)
 const relay=new T.PointLight(0x71daf6,85,27)
 relay.position.set(x,y-1.42,z)
 scene.add(relay)
}

// The lit descent cable provides a depth and scale reference even when
// the floor is kilometres outside the operating envelope. These are local
// survey instruments, as with the fictional sampling stations on land.
function array(scene:T.Scene,p:V,water:WaterColumn){
 const b=new Parts(),lamp=new T.MeshBasicMaterial({color:0xbaffef})
 const metal=standard(0xb9c9c4,.44,.49),dark=standard(0x1e2b34,.25,.52)
 const orange=standard(0xff841b,.14,.53,{emissive:0x331104})
 const x=p.x-4.91,z=p.z-9.83
 const roof=water.roof(x,z),bottom=Math.max(-water.limit-3,water.bed(x,z))
 b.tube([x,roof+.1,z],[x,bottom,z],.024,dark,7)
 if(water.frozen){
  const u=roof-.61
  b.tube([x,roof+1.25,z],[x,u,z],.356,metal,15,.271)
  b.tube([x,u+.27,z],[x,u+.16,z],.352,orange,15)
  b.tube([x,u+.12,z],[x,u+.07,z],.32,lamp,15)
 }
 for(let y=roof-3;y>bottom+.85;y-=y>-24?7.5:24){
  b.tube([x,y+.39,z],[x,y-.39,z],.166,orange)
  b.tube([x,y-.17,z],[x,y-.52,z],.184,dark)
  b.tube([x,y+.39,z],[x,y+.5,z],.107,metal)
  b.tube([x,y+.53,z],[x,y+.64,z],.082,lamp)
  for(const s of [-1,1]){
   const u=x+.27*s
   b.tube([u,y+.33,z],[x,y+.33,z],.033,metal,7)
   b.tube([u,y-.34,z],[x,y-.34,z],.033,metal,7)
   b.tube([u,y-.34,z],[u,y+.33,z],.023,metal,7)
   b.ball([u,y,z],.063,lamp)
  }
  b.rim([x,y-.12,z],.171,.028,lamp,[Math.PI*.5,0,0],14)
 }
 b.finish(scene,false)
 const beacon=new T.PointLight(0x76ebff,66,21)
 beacon.position.set(x,roof-2.85,z)
 scene.add(beacon)
}

// Cassini-inspired hypothetical nitrogen exsolution in methane/ethane.
// https://www.jpl.nasa.gov/news/experiments-show-titan-lakes-may-fizz-with-nitrogen/
function nitrogen(water:WaterColumn,p:V,uniforms:ReturnType<typeof waterLight>){
 const pos:number[]=[],life:number[]=[],rand=seeded(19134)
 for(let i=0;i<63;i++){
  const a=rand()*TAU,r=rand()*196,x=p.x+(i?r*Math.cos(a):4.28),z=p.z+(i?r*Math.sin(a):-10)
  const bottom=water.bed(x,z)
  for(let j=0;j<57;j++){
   pos.push(x+rand()*.63,bottom,z+rand()*.52)
   life.push(rand(),rand(),rand())
  }
 }
 const g=new T.BufferGeometry()
 g.setAttribute('position',new T.Float32BufferAttribute(pos,3))
 g.setAttribute('life',new T.Float32BufferAttribute(life,3))
 const vertexShader=`
  attribute vec3 life;
  uniform float timer,extinction;
  varying float bubble;
  void main(){
   vec3 p=position;
   float t=fract(life.x+timer*(.21+.24*life.y)/max(1.,-p.y));
   p.y*=1.-t;
   p.x+=.85*sin(t*16.+life.z*3.)+t*.68;
   p.z+=.51*cos(t*22.+life.y*3.);
   vec4 eye=viewMatrix*vec4(p,1.);
   float d=max(.1,-eye.z);
   bubble=(.49+.43*life.z)*exp(-extinction*d);
   gl_Position=projectionMatrix*eye;
   gl_PointSize=clamp((14.+64.*life.z)/d,.1,9.);
  }`
 const fragmentShader=`
  varying float bubble;
  void main(){
   float d=distance(gl_PointCoord,vec2(.5));
   float ring=smoothstep(.15,.31,d)*(1.-smoothstep(.31,.5,d));
   float edge=1.-smoothstep(.08,.26,distance(gl_PointCoord,vec2(.31)));
   gl_FragColor=vec4(1.,.75,.41,bubble*(ring*.65+edge));
  }`
 const bubbles=new T.Points(g,new T.ShaderMaterial({vertexShader,fragmentShader,uniforms,transparent:true,depthWrite:false}))
 bubbles.frustumCulled=false
 return bubbles
}

export class Undersea{
 readonly scene=new T.Scene()
 private readonly lights:ReturnType<typeof waterLight>
 private readonly follow?:(p:V)=>void
 private readonly fog=new T.FogExp2(0,0)
 private readonly key=new T.DirectionalLight(0xebf7ff,2.1)
 private readonly fill=new T.HemisphereLight(0xdeeefc,0x8497a4,1.12)
 private readonly reduced=!!globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches
 constructor(private state:RideMotion){
  const w=state.water!,s=this.scene
  const u=this.lights=waterLight(w)
  const small=!!globalThis.matchMedia?.('(pointer:coarse)').matches||globalThis.innerWidth<740
  s.fog=this.fog
  s.add(this.fill,this.key,waterSky(u),suspension(u,small))
  if(w.frozen||w.methane){
   const grid=boundary(w,u,small,state.p)
   this.follow=grid.update;s.add(grid.surface)
  }
  if(w.methane)s.add(nitrogen(w,state.p,u))
  if(w.id==='earth')s.add(shoals(u,false,small),shoals(u,true,small))
  if(w.channel){
   survey(s,w)
   s.add(crystals(w.channel,u,small))
  }else array(s,state.p,w)
 }
 layout(camera:T.PerspectiveCamera,sunDirection:V){
  const u=this.lights,{p,pitch,heading,site,elapsed}=this.state
  this.follow?.(p)
  const water=this.state.water!,ice=water.frozen,gas=water.methane
  const depth=Math.max(0,-camera.position.y)
  const sun=ice?0:smooth(sunDirection.y,-.17,.23)*Math.exp(-depth*(gas?.042:.014))*(1-.41*site.terrain.storm)
  u.daylight.value=sun
  u.cloud.value=site.terrain.storm
  u.timer.value=elapsed*(this.reduced?.4:1)
  u.extinction.value=this.fog.density=water.channel?.036:ice?.043:gas?.057:.032+.016*smooth(depth,64,253)
  const color=u.medium.value
  if(ice)color.setRGB(.0039,.024,.044)
  else if(gas)color.setRGB(.152,.054,.013).multiplyScalar(.052+.948*sun)
  else color.setRGB(.006,.168,.27).multiplyScalar(.018+.982*sun)
  this.fog.color.copy(color)
  const dir=u.beam.value
  dir.set(-Math.sin(heading),Math.sin(pitch)+(water.channel?.47:ice?.79:gas?-.29:-.04),-Math.cos(heading)).normalize()
  u.source.value.copy(p).addScaledVector(dir,1.14)
  // Snell refraction at a locally horizontal interface.
  const k=1/(gas?1.29:1.334)
  u.keyLight.value.set(sunDirection.x*k,Math.sqrt(1-k*k*(1-sunDirection.y*sunDirection.y)),sunDirection.z*k)
  this.key.position.copy(u.keyLight.value)
  this.key.color.set(ice?0x90d5ff:gas?0xffbe7b:0xc2f4ff)
  this.fill.color.set(ice?0xa2d5ee:gas?0xffdfb9:0xcfedff)
  this.fill.groundColor.set(ice?0x426696:gas?0x916139:0x417b9b)
  this.key.intensity=.89+2.35*sun
  this.fill.intensity=1.36+.56*sun
  return this.scene
 }
}
