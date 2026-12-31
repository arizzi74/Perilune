import * as T from 'three'
import {clamp,seeded,smooth,TAU} from '../../sim/math'
import type {PadFrame} from './contract'
import type {PadLight} from './pad-light'
import steamFragment from './pad-steam.glsl?raw'

const shapes=`
 attribute vec4 origin,widths,cloud;
 uniform vec3 yardEye,yardSun;
 varying vec2 coord;
 varying vec3 sunLocal,engineLocal;
 varying vec4 atmosphere,character;
 varying float ground;
 void main(){
  vec3 towards=normalize(yardEye-origin.xyz+vec3(.00001,0.,0.));
  vec3 across=normalize(vec3(towards.z,0.,-towards.x));
  vec3 up=cross(towards,across);
  // The horizontal components of a billow become visible as the
  // camera ascends. A flat sprite would turn edge-on under the ship.
  float height=length(vec2(widths.y*up.y,widths.x*towards.y));
  vec3 q=origin.xyz+across*widths.x*position.x+up*height*position.y;
  ground=origin.y/widths.y+position.y*up.y;
  gl_Position=projectionMatrix*modelViewMatrix*vec4(q,1.);
  coord=position.xy;character=cloud;
  sunLocal=vec3(dot(across,yardSun),dot(up,yardSun),dot(towards,yardSun));
  vec3 hot=normalize(vec3(0.,11.,0.)-origin.xyz);
  engineLocal=vec3(dot(across,hot),dot(up,hot),dot(towards,hot));
  float d=distance(yardEye,origin.xyz);
  atmosphere=vec4(origin.w,widths.z,widths.w,1.-exp(-.00016*max(0.,d-105.)));
 }`

function sheet(count:number){
 const g=new T.InstancedBufferGeometry()
 g.setAttribute('position',new T.Float32BufferAttribute([-1,-1,0,1,-1,0,-1,1,0,1,1,0],3))
 g.setIndex([0,1,2,2,1,3]);g.instanceCount=count
 return g
}

// Projected streak ends follow the ballistic arcs of short water jets
// on the wet deck. These droplets turn into a diffuse mist on ignition.
function spray(mobile:boolean,light:PadLight){
 const geo=sheet(mobile?312:762)
 const mat=new T.ShaderMaterial({
  depthWrite:false,transparent:true,uniforms:light.uniforms,
  vertexShader:`
   uniform float yardTime,yardMist,yardNight,yardFlash;
   varying vec2 uvSpray;varying vec4 hue;
   float salt(float t){return fract(sin(t*23.145+3.455)*3711.53);}
   vec3 path(vec2 aim,float u,float width,float height){
    float r=8.5+u*width;
    return vec3(r*aim.x,.73+height*4.*u*(1.-u),r*aim.y);
   }
   void main(){
    float i=float(gl_InstanceID);
    float a=mod(i,22.)*.285599+.078*(salt(i)-.53);
    vec2 aim=vec2(cos(a),sin(a));
    float u=fract(yardTime*(.47+.61*salt(i+421.))+salt(i+27.1));
    float width=4.2+14.2*salt(i+77.);
    float h=(1.61+5.23*salt(i+33.))*yardMist;
    vec4 p=modelViewMatrix*vec4(path(aim,u,width,h),1.);
    vec3 other=(modelViewMatrix*vec4(path(aim,u+.061,width,h),1.)).xyz;
    vec2 dir=normalize(other.xy-p.xy+vec2(.0001));
    p.xy+=position.y*(other.xy-p.xy)*.545+position.x*vec2(dir.y,-dir.x)*.089;
    gl_Position=projectionMatrix*p;
    uvSpray=position.xy;
    hue=vec4(vec3(.694,.863,.988)*(.136+1.23*(1.-yardNight))+vec3(1.,.57,.29)*yardFlash,
      yardMist*(.36+.14*salt(i+30.))*sin(3.141592*u)*(1.-smoothstep(235.,716.,-p.z)));
   }`,
  fragmentShader:`
   varying vec2 uvSpray;varying vec4 hue;
   void main(){
    float v=max(0.,1.-abs(uvSpray.x))*max(0.,1.-uvSpray.y*uvSpray.y);
    gl_FragColor=vec4(hue.rgb,hue.a*v);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
   }`
 })
 const water=new T.Mesh(geo,mat)
 water.frustumCulled=false;water.name='Deck water';water.renderOrder=5
 return water
}

type Cloud={
 group:number,phase:number,seed:number,speed:number,azimuth:number,height:number,size:number,
 x:number,y:number,z:number,radius:number,depth:number,density:number,heat:number,beam:number,
 age:number,dirt:number,mist:number,distance:number
}

// Analytic paths keep the launch sequence independent of render cadence
// and allow the director to jump directly to any time in the countdown.
export class DeckSteam{
 readonly group=new T.Group()
 private readonly water:T.Mesh
 private readonly clouds:T.Mesh<T.InstancedBufferGeometry,T.ShaderMaterial>
 private readonly plumes:Cloud[]=[]
 private readonly entries:Cloud[]=[]
 constructor(private readonly mobile:boolean,light:PadLight){
  const rng=seeded(4079)
  // Condensation, deluge, radial jets, advancing billows, and low dust.
  const counts=mobile?[12,17,26,46,16]:[19,31,42,89,29]
  for(let j=0;j<counts.length;j++)for(let i=0;i<counts[j];i++){
   this.plumes.push({
    group:j,phase:rng(),seed:rng(),speed:rng(),azimuth:TAU*(i+rng()*.72)/counts[j],height:rng(),size:rng(),
    x:0,y:0,z:0,radius:0,depth:0,density:0,heat:0,beam:0,age:0,dirt:0,mist:0,distance:0
   })
  }
  const geo=sheet(0)
  for(const name of ['origin','widths','cloud']){
   const attr=new T.InstancedBufferAttribute(new Float32Array(this.plumes.length*4),4)
   attr.setUsage(T.DynamicDrawUsage);geo.setAttribute(name,attr)
  }
  const material=new T.ShaderMaterial({
   transparent:true,depthWrite:false,uniforms:light.uniforms,
   defines:{PAD_DETAIL:mobile?0:1},vertexShader:shapes,fragmentShader:steamFragment
  })
  this.clouds=new T.Mesh(geo,material)
  this.clouds.name='Condensation and entrained dust';this.clouds.renderOrder=6;this.clouds.frustumCulled=false
  this.water=spray(mobile,light)
  this.group.add(this.clouds,this.water)
 }
 update(frame:PadFrame){
  const {time:t,throttle,lift,camera}=frame
  const range=camera.length()
  this.group.visible=t<53&&range<6800
  if(!this.group.visible)return
  const wash=smooth(t,-4.15,-2.61)*(1-smooth(t,4,12))
  this.water.visible=wash>.003&&range<721
  const force=clamp(throttle)*(1-smooth(lift,1,147))
  const history=clamp(Math.max(throttle,smooth(lift,0,2)))
  const age=t+1.53
  const gain=this.mobile?1.36:1
  this.entries.length=0
  for(const c of this.plumes){
   const {phase:p,speed:s,azimuth:a,size:k,height:h,seed}=c
   const cycle=t*(.16+.141*s)+p
   let r=0,y=0,width=0,height=0,alpha=0,dirt=0,mist=0,life=0,drift=0
   if(c.group===0){
    if(t>0||range>920)continue
    // Thin ground-level cryogenic condensation, swept by a crosswind.
    const u=cycle-Math.floor(cycle)
    life=u*2.4
    r=6.9+u*10;y=1.22+h*1.54
    width=4.4+u*10.4;height=1.68+u*2.99
    alpha=.28*Math.sin(Math.PI*u)*(1-smooth(t,-2.3,-.51))
    drift=-u*7.31;mist=1
   }else if(c.group===1){
    if(!wash)continue
    const tick=cycle*2.49
    const u=tick-Math.floor(tick)
    life=u*2.54
    r=6+u*15.3;y=1.43+h*2.97
    width=5.1+u*7.61;height=3.12+h*3.1+2.55*u
    alpha=.63*wash*Math.sin(Math.PI*u);mist=1
   }else if(c.group===2){
    if(force<.001)continue
    const tick=(.93+.37*s)*t+p
    const u=tick-Math.floor(tick)
    life=u*2.24
    r=2.3+u*(24+s*20)*Math.sqrt(force)
    y=2.4+u*6.28*h
    width=(5.4+14.85*u)*(1+.37*k);height=5.1+9.39*u*h
    alpha=1.38*Math.sin(Math.PI*u)*Math.sqrt(force)
    mist=.71
   }else{
    const earth=c.group===4
    const start=earth?.78+p*1.03:.11+p*p*5.31
    const u=age-start
    if(u<=0||!history)continue
    // Broad front slows as it entrains surrounding air. The heavier
    // fraction hugs the deck while the hotter steam rolls upward.
    life=Math.log1p(u)*1.57
    const run=1-Math.exp(-u*(earth?.27:.191))
    const wave=1-Math.exp(-u*.187)
    const puff=1-Math.exp(-u*.57)
    const size=.71+.58*k
    // The stand and openings in its legs break the leading edge into
    // lobes. The fastest jets spread laterally and then lift clear.
    const lobe=.68+.32*Math.cos(a+.13)**2+.08*Math.sin(6*a)
    r=6.43+lobe*run*(earth?231+129*s:136+115*s)*(1.-.086*start)
    width=(earth?17+61*wave:6.75+27*puff+34*wave)*size
    height=(earth?4+9*puff*h:4.7+(6+16*h)*puff+(17+29*h)*wave)*size*lobe
    y=earth?1.2+2.17*h:1.75+puff*(2.37+h*5.9)+wave*h*17.4*lobe
    y+=earth?.57*u:Math.max(0,u-4)*(2.46+4.4*h)
    width+=Math.max(0,u-4)*2.84
    height+=Math.max(0,u-3)*(earth?.61:2.61)
    drift=-Math.max(0,u-1.6)*(3.1+3.49*seed)
    alpha=smooth(u,0,.64)*(earth?.63:2.43)*history
    alpha*=1-smooth(u,earth?3:7,earth?18:39+8*s)
    dirt=earth?.94:.41*s*s+.175*(1-h)
   }
   if(alpha<.01)continue
   const x=r*Math.cos(a)+drift,z=r*Math.sin(a)-.29*drift
   const d=Math.hypot(x-camera.x,y-camera.y,z-camera.z)
   // Avoid a full-screen wipe if the vehicle, a ground camera or the
   // pilot's orbiting lens moves through a billow.
   alpha*=smooth(d,width*.66,width*1.89)*(1-smooth(range,3300,6720))
   if(alpha<.009)continue
   c.x=x;c.y=y;c.z=z;c.radius=width;c.depth=height
   c.density=alpha*gain;c.heat=7.24*Math.exp(-r*.056-y*.036)
   c.age=life;c.dirt=dirt;c.mist=mist
   c.beam=Math.exp(-r*.016-y*.018)
   c.distance=d
   this.entries.push(c)
  }
  this.entries.sort((a,b)=>b.distance-a.distance)
  const geo=this.clouds.geometry,attributes=geo.attributes
  geo.instanceCount=this.entries.length
  this.clouds.visible=geo.instanceCount>0
  for(let i=0;i<this.entries.length;i++){
   const c=this.entries[i]
   attributes.origin.setXYZW(i,c.x,c.y,c.z,c.density)
   attributes.widths.setXYZW(i,c.radius,c.depth,c.heat,c.beam)
   attributes.cloud.setXYZW(i,c.seed,c.age,c.dirt,c.mist)
  }
  for(const name of ['origin','widths','cloud'])attributes[name].needsUpdate=true
 }
}
