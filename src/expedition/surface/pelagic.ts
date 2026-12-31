import * as T from 'three'
import {seeded,TAU} from '../../sim/math'
import {Batch,type P} from './batch'
import type {waterLight} from './ocean-shaders'

function fish(){
 const b=new Batch()
 let prev:P[]=[]
 // Streamlined silver pelagic fish. The tail flexes progressively from
 // the peduncle. The upper and lower lobes stay joined at its narrow waist.
 for(const [x,a] of [[-.36,.19],[-.27,.41],[-.054,.94],[.143,1],[.31,.76],[.41,.4],[.453,.108]]){
  const ring:P[]=Array.from({length:8},(_,j)=>[x,Math.cos(j*TAU/8)*a*.118,Math.sin(j*TAU/8)*a*.063])
  if(prev.length)for(let i=0;i<8;i++){
   const j=(i+1)%8
   const c=i===0||i===7?0x19566a:i===1||i===6?0x4a989f:i===2||i===5?0xc0e8e6:0xdbf8f2
   b.tint(c).quad(prev[i],prev[j],ring[j],ring[i])
  }
  prev=ring
 }
 for(const s of [-1,1]){
  b.tint(0xe4b958).quad([-.34,0,0],[-.36,s*.041,0],[-.57,s*.159,0],[-.451,0,0])
  b.tint(0x398094).tri([.1,.022,s*.064],[-.038,-.048,s*.147],[-.05,-.015,s*.053])
  b.tint(0x0b2433).quad([.285,.053,s*.045],[.316,.047,s*.045],[.314,.017,s*.048],[.28,.021,s*.05])
 }
 b.tint(0x2a6679).tri([-.24,.058,0],[.105,.106,0],[-.105,.189,0])
 return b.geometry()
}

function ray(){
 const b=new Batch()
 for(const s of [-1,1]){
  const spine:P[]=[[.49,.05,0],[.28,.11,0],[-.27,.065,0],[-.52,0,0]]
  const edge:P[]=[[.46,.014,.19*s],[.25,.04,.48*s],[-.176,.012,1.08*s],[-.23,.018,.325*s]]
  b.tint(0x173b4a)
  for(let i=1;i<4;i++)b.quad(spine[i-1],edge[i-1],edge[i],spine[i])
  b.tri(edge[0],edge[1],edge[2])
  b.tint(0x315160).tri(edge[0],[.661,.017,.24*s],[.407,.015,.29*s])
  b.tint(0xc9dedb).tri([.23,.069,.28*s],[.306,.055,.379*s],[.156,.059,.298*s])
  b.tint(0x192f3a).tri(spine[2],[-1.41,.027,0],[-.375,.021,.036*s])
 }
 return b.geometry()
}

// Open-water schools only occur on Earth. A repeating domain keeps the
// shoals moving in world space even when a pilot stops and pans the camera.
// https://oceanservice.noaa.gov/facts/pelagic.html
export function shoals(uniforms:ReturnType<typeof waterLight>,manta:boolean,small:boolean){
 const vertexShader=`
  attribute vec4 swim;
  attribute vec3 start;
  uniform vec3 medium,source;
  uniform float timer,extinction,daylight;
  varying vec3 pigment;
  void main(){
   float size=swim.x,phase=swim.y,v=swim.z,signX=swim.w;
   float t=timer*v;
   vec3 p=position;
   #ifdef RAY
    p.y+=sin(t*1.65+phase-abs(p.z)*1.3)*p.z*p.z*.38;
    p.z+=sin(t*2.08+phase)*max(0.,-p.x-.38)*.17;
   #else
    p.z+=sin(7.7*t+phase+4.4*p.x)*(.027+.11*(1.-smoothstep(-.49,.14,p.x)));
   #endif
   p.x*=signX;
   vec3 bank=start+vec3(t*signX,.46*sin(t*.71+phase),1.6*sin(.21*t+phase*.28));
   vec2 range=vec2(98.,102.);
   bank.xz=mod(bank.xz-cameraPosition.xz+range*.5,range)+cameraPosition.xz-range*.5;
   vec3 world=bank+p*size;
   vec3 lamp=world-source;
   float d=distance(world,cameraPosition);
   float vis=exp(-d*d*extinction*extinction);
   float sunlight=.13+.87*daylight;
   float glow=2.1/(1.+.2*dot(lamp,lamp));
   vec3 scales=color*vec3(.69,.94,1.)*(sunlight+glow)*(.66+.26*sin(t*4.3+phase));
   #ifndef RAY
    if(bank.y< -145.)scales+=vec3(.033,.26,.23)*step(position.y,.0)*.62;
   #endif
   pigment=mix(medium,scales,vis);
   gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
   if(vis<.068||distance(bank,source)<2.13||distance(cameraPosition,bank)<3.15)gl_Position=vec4(3.,3.,3.,1.);
  }`
 const fragmentShader=`
  varying vec3 pigment;
  void main(){
   gl_FragColor=vec4(pigment,1.);
   #include <tonemapping_fragment>
   #include <colorspace_fragment>
  }`
 const rand=seeded(manta?971:8141),g=new T.InstancedBufferGeometry()
 const shape=manta?ray():fish()
 for(const name of ['position','color'])g.setAttribute(name,shape.getAttribute(name))
 const starts:number[]=[],swims:number[]=[]
 if(manta){
  for(const [x,y,z,phase] of [[5,-5,-16,.6],[12,-6,-22,2],[53,-15,21,3],[36,-37,-16,1]]){
   starts.push(x,y,z);swims.push(1.86+rand()*.63,phase,1.07,1)
  }
 }else{
  const columns=small?19:31
  for(let i=0;i<columns;i++){
   const x=i<2?9:rand()*90-45,y=i===0?-8:i===1?-15:-4-rand()**1.55*307
   const z=i===0?-11:i===1?-22:rand()*94-47
   const direction=rand()<.5?1:-1,length=.31+rand()*.49
   const speed=.59+.71*rand(),count=small?24:46
   for(let j=0;j<count;j++){
    const u=(rand()-.5)*17,w=(rand()-.5)*6
    starts.push(x+u,y+w*.65,z+u*.36+(rand()-.5)*3.1)
    swims.push(length*(.51+rand()*.55),rand()*TAU,speed+.046*rand(),direction)
   }
  }
 }
 g.setAttribute('start',new T.InstancedBufferAttribute(new Float32Array(starts),3))
 g.setAttribute('swim',new T.InstancedBufferAttribute(new Float32Array(swims),4))
 g.instanceCount=starts.length/3
 const material=new T.ShaderMaterial({defines:manta?{RAY:1}:{},uniforms,vertexShader,fragmentShader,vertexColors:true,side:T.DoubleSide})
 const mesh=new T.Mesh(g,material)
 mesh.frustumCulled=false
 return mesh
}
