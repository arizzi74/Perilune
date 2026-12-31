import * as T from 'three'
import {seeded,v} from '../../sim/math'
import type {Key} from '../../sim/world'
import type {Height,SurfaceWeather} from './field'
import type {Lighting} from './material'
import {sprites} from './vents'

const uniforms=`
 uniform sampler2D grNoise;
 uniform vec4 grFog,grWeather;
 uniform vec3 grSun,grHaze;
 uniform float grTime,grDay,grFlash,grKind,grMotion,grFade,grCloud,grTerrain;
 float noiseAt(vec2 p){return texture2D(grNoise,p/256.).x;}
 float weatherField(vec2 p){
  mat2 r=mat2(1.43,-1.47,1.47,1.43);
  float q=.52*noiseAt(p);
  p=r*p;q+=.27*noiseAt(p);
  p=r*p;q+=.14*noiseAt(p);
  return q+.07*noiseAt(r*p);
 }`

const skyVertex=`
 varying vec3 skyRay;
 void main(){
  skyRay=position;
  gl_Position=projectionMatrix*vec4(mat3(modelViewMatrix)*position,1.);
  gl_Position.z=gl_Position.w*.9999999;
 }`
const skyFragment=uniforms+`
 uniform vec3 grEye,grAnchor;
 varying vec3 skyRay;
 // A low turbulent storm front separate from the globe's upper layer.
 // Each pair of samples interpolates adjacent levels of the noise field.
 vec2 vapour(vec3 p){
  vec3 cell=floor(p),f=fract(p);
  f=f*f*(3.-2.*f);
  vec2 a=cell.xy+f.xy+vec2(37.,17.)*cell.z;
  return mix(textureLod(grNoise,(a+.5)/256.,0.).xy,
   textureLod(grNoise,(a+vec2(37.5,17.5))/256.,0.).xy,f.z);
 }
 vec4 bank(vec3 ray,float air,bool dust,bool methane){
  vec3 eye=(grEye-grAnchor)*.001;
  float height=eye.y;
  float base=dust?-.43:methane?.71:1.04-.62*air;
  float top=dust?1.32:methane?2.67:2.1+1.05*air;
  float y=abs(ray.y)<.001?.001:ray.y;
  float low=(base-height)/y,high=(top-height)/y;
  float start=max(0.,min(low,high));
  float end=min(13.,max(low,high));
  if(end<start||end<.04||start>12.)return vec4(.0);
  float stride=min(end-start,7.6)/float(SURFACE_STEPS);
  vec3 wind=(dust?vec3(.034,.0,-.018):vec3(.016,.0008,-.007))*grTime;
  vec3 shadow=grSun*.27;
  vec3 color=vec3(0.);
  float weight=0.;
  for(int i=0;i<SURFACE_STEPS;i++){
   float t=start+stride*(float(i)+.51);
   vec3 p=eye+ray*t;
   float h=(p.y-base)/(top-base);
   vec3 q=(p-wind)*vec3(.83,.58,.71);
   vec2 billow=vapour(q+vec3(20.,6.1,13.43));
   vec2 tufts=vapour(q*3.1+vec3(billow,billow.y)*.86);
   vec2 chip=vapour(q*11.7+1.4*vec3(tufts,billow.y)+grTime*.008);
   float mass=.49*billow.x+.13*billow.y+.24*tufts.y+.11*chip.x+.03*chip.y;
   float shape=smoothstep(.03,.24,h+.21*(tufts.x-.5))*
    (1.-smoothstep(.59,.97,h+.22*(chip.y-.5)));
   float rho=smoothstep(.38-.16*air,.69-.13*air,mass)*shape;
   if(rho<.001)continue;
   vec2 toward=vapour(q+vec3(20.,6.1,13.43)+shadow);
   float bright=clamp(.17+.71*h+1.53*(billow.x-toward.x)+.33*(tufts.x-.5)+.28*(chip.y-.5),0.,1.);
   vec3 shade=mix(vec3(.052,.073,.102),vec3(.57,.628,.69),bright);
   if(methane)shade=mix(vec3(.157,.071,.029),vec3(.795,.427,.167),bright);
   if(dust)shade=mix(vec3(.194,.068,.028),vec3(.81,.321,.093),bright);
   float white=smoothstep(.12,.79,bright)*pow(max(0.,dot(ray,grSun)),9.);
   shade+=vec3(.29,.215,.142)*white;
   shade*=.058+.942*grDay;
   shade+=vec3(.039,.051,.081)*grFlash*bright;
   float alpha=(1.-weight)*(1.-exp(-stride*rho*(dust?1.7:2.64)));
   color+=alpha*shade;
   weight+=alpha;
   if(weight>.987)break;
  }
  return vec4(color/max(.0001,weight),weight*(1.-smoothstep(6.,13.,start)));
 }
 void main(){
  vec3 ray=normalize(skyRay);
  float alt=ray.y;
  if(alt<-.15)discard;
  float sun=clamp(dot(ray,grSun),0.,1.);
  float air=grWeather.y;
  float high=smoothstep(80.,1600.,grEye.y-grAnchor.y);
  float fairHaze=(1.-smoothstep(.0,.083,abs(alt)))*(1.-high);
  if(grTerrain==3.)fairHaze*=.51;
  if(grKind==1.&&air<.002){
   gl_FragColor=vec4(grHaze,fairHaze*.85*grCloud);
   return;
  }
  float t=grTime*.0135;
  float hearth=1.-smoothstep(-.07,.59,alt);
  vec2 spot=ray.xz/(max(.0,alt)+.085);
  vec2 coord=spot+vec2(-.76,.41)*t;
  float deep=weatherField(coord*1.31);
  vec2 rolled=coord*3.+vec2(.37,-.76)*deep;
  float lump=weatherField(rolled);
  float wisps=noiseAt(rolled*5.61+vec2(t*.4,2.4*lump));
  float cloud=.61*deep+.31*lump+.08*wisps;
  float shaft=smoothstep(.35,.68,weatherField(ray.xz*vec2(19.,23.)+vec2(.73,2.)*alt+t*.61));
  vec3 color=vec3(0.);
  float cover=.0;
  if(grKind==1.){
   // A lowered, turbulent wall cloud and streaks of falling rain.
   float base=smoothstep(.18,.79,cloud+.09*air);
   float lift=weatherField(rolled+normalize(grSun.xz+vec2(.0001))*.13)-lump;
   float obscure=smoothstep(.03,.93,air+.16*hearth);
   vec3 soft=mix(vec3(.46,.51,.56),vec3(.11,.155,.207),base);
   vec3 squall=mix(vec3(.235,.287,.317),vec3(.046,.063,.071),base);
   color=mix(soft,squall,obscure)+.086*lift;
   color+=vec3(.19,.178,.124)*pow(sun,7.)*(1.-base);
   color+=hearth*(.039+.091*shaft);
   color*=.064+.936*grDay;
   vec4 storm=bank(ray,air,false,false);
   color=mix(color,storm.rgb,storm.a*.91);
   if(grFlash>.001){
    vec2 h=normalize(ray.xz+vec2(.0001));
    float az=dot(h,vec2(.93675,.35));
    if(ray.z<.0){
     float fall=alt;
     float wiggle=(noiseAt(vec2(fall*91.,3.))-.5)*.021+
      (noiseAt(vec2(fall*29.,4.))-.5)*.056+.054*sin(12.*fall);
     float mainLine=abs(az-wiggle);
     float offshoot=abs(az-wiggle*.71-.38*(.33-fall)-.064*noiseAt(vec2(fall*54.,2.)));
     float branch=exp(-offshoot*298.)*smoothstep(.09,.19,fall)*(1.-smoothstep(.27,.34,fall));
     float core=(exp(-mainLine*248.)+.21*branch)*(1.-smoothstep(.32,.54,fall));
     color+=vec3(.65,.756,1.)*grFlash*(core*.83+.29*exp(-abs(az)*5.3))*
      smoothstep(.005,.15,fall);
    }
   }
   cover=clamp((air*.95+.13*base+.31*storm.a)*1.31,.0,1.)*smoothstep(.0,.19,air);
  }else if(grKind==2.){
   // Suspended iron-rich dust extinguishes the blue aureole at the Sun.
   float front=smoothstep(-.061,.12,.166+.32*air-alt+cloud*.34-.17);
   float roll=weatherField(vec2(12.*ray.x+7.*ray.z-grTime*.094,11.*alt+deep*2.7));
   float wind=.69*cloud+.31*roll;
   vec3 ochre=mix(vec3(.235,.08,.037),vec3(.84,.376,.129),wind);
   color=mix(vec3(.594,.274,.121),ochre,front);
   color+=vec3(.18,.107,.074)*pow(sun,15.)*(1.-.78*air);
   color*=.087+grDay*.913;
   if(air>.19){
    vec4 billows=bank(ray,air,true,false);
    color=mix(color,billows.rgb,billows.a*.84*smoothstep(.19,.62,air));
   }
   cover=air*(.56+.42*front)+.15*hearth;
  }else{
   bool methane=grKind==3.;
   vec3 pale=methane?vec3(.637,.317,.113):vec3(.84,.532,.136);
   vec3 dark=methane?vec3(.132,.073,.043):vec3(.399,.188,.031);
   float stratified=weatherField(vec2(ray.x*1.7+ray.z*.6-t,alt*10.+deep*.71));
   float coverCloud=smoothstep(.26,.76,.53*stratified+.47*cloud);
   color=mix(pale,dark,coverCloud*(.32+.51*air));
   color+=pale*hearth*(.157+.23*shaft);
   color+=vec3(.237,.185,.127)*pow(sun,13.);
   color*=.079+.921*grDay;
   if(methane&&air>.27){
    vec4 methaneCloud=bank(ray,air,false,true);
    color=mix(color,methaneCloud.rgb,methaneCloud.a*.89*smoothstep(.27,.76,air));
   }
   cover=methane?.42+.53*air:.31+.39*air;
  }
  color=pow(clamp(color,vec3(.0),vec3(1.)),vec3(.69));
  float fog=1.-smoothstep(-.01,grKind==1.?.113:.183,alt);
  color=mix(color,grHaze,fog);
  float veil=mix(cover,.998,fog);
  if(grTerrain==3.&&grKind==1.){
   float glow=exp(-max(alt,0.)*4.2)*(1.-grDay)*(1.-.84*air);
   color=mix(color,vec3(.962,.481,.242)+.11*shaft,glow);
   veil=max(veil,.87*glow);
  }
  if(grKind==1.){
   float start=smoothstep(.002,.17,air);
   color=mix(grHaze,color,start);
   veil=mix(fairHaze*.85,veil,start);
  }
  gl_FragColor=vec4(color,clamp(veil*grCloud,0.,.998)*smoothstep(-.15,-.032,alt));
 }`

// Precipitation uses world metres. Relative eye motion changes the visible
// streaks smoothly as drops wrap at the outer boundary of the local field.
const particleVertex=uniforms+`
 attribute vec4 spraySeed;
 varying vec2 uvDrop;
 varying vec4 tintDrop;
 varying float dust;
 void main(){
  dust=float(grKind==2.||grKind==4.);
  vec3 eye=(cameraPosition-modelMatrix[3].xyz)*mat3(modelMatrix);
  bool rain=dust<.5;
  float wind=grWeather.y;
  vec3 velocity;
  float radius;
  float alpha;
  vec3 color;
  float box;
  float spread=.0;
  if(rain){
   bool methane=grKind==3.;
   float gravity=methane?1.7:8.4;
   float fall=gravity*(.69+.48*spraySeed.w);
   float drift=(methane?.71:2.83)*wind+.28;
   velocity=vec3(drift,-fall,-drift*.41);
   box=36.;
   radius=(methane?.009:.005)+.003*spraySeed.w;
   alpha=grWeather.x*(.47+.47*spraySeed.w);
   color=methane?vec3(1.,.817,.516):vec3(.791,.889,1.);
   spread=methane?.063:.028;
  }else{
   bool red=grKind==2.;
   velocity=vec3((red?11.:1.65)*(.51+spraySeed.w),.21,-.37);
   box=red?88.:61.;
   radius=1.3+spraySeed.w*5.7;
   alpha=(red?.147:.11)*wind;
   color=red?vec3(.956,.527,.273):vec3(.956,.68,.277);
   spread=.46;
  }
  vec3 size=vec3(box,rain?box*.71:box*.23,box);
  vec3 offset=(fract(spraySeed.xyz+(velocity*grTime-eye)/size)-.5)*size;
  if(!rain)offset.y-=.036*box;
  alpha*=(1.-smoothstep(.28,.5,length(offset/size)))*(.23+.77*grDay);
  vec4 cam=modelViewMatrix*vec4(eye+offset,1.);
  vec3 shift=mat3(modelViewMatrix)*velocity;
  vec2 trail=shift.xy-shift.z*cam.xy/min(-.1,cam.z);
  float span=length(trail);
  vec2 axis=span<.00001?vec2(0.,1.):trail/span;
  float w=max(radius,-cam.z*.00113);
  vec2 corner=position.xy;
  cam.xy+=axis*(w+span*spread)*corner.y+w*vec2(axis.y,-axis.x)*corner.x;
  uvDrop=corner;
  alpha*=min(1.,radius/w)*smoothstep(.52,rain?1.72:5.,-cam.z);
  tintDrop=vec4(color*(.35+.65*grDay+.52*grFlash),alpha*grFade*grMotion);
  gl_Position=projectionMatrix*cam;
 }`
const particleFragment=`
 varying vec2 uvDrop;
 varying vec4 tintDrop;
 varying float dust;
 void main(){
  float r=dot(uvDrop,uvDrop);
  if(r>=1.)discard;
  float alpha=1.-r;
  if(dust>.5)alpha*=alpha*(1.+.21*sin(uvDrop.x*10.+.76*sin(uvDrop.y*10.)));
  gl_FragColor=vec4(tintDrop.rgb,tintDrop.a*alpha);
 }`

const funnelVertex=uniforms+`
 uniform vec3 root;
 uniform vec2 extent;
 varying vec3 turn;
 varying vec3 direction;
 varying float grazing;
 void main(){
  float h=uv.y;
  float rot=grTime*(grKind==2.?1.22:.58);
  float a=6.283185*uv.x;
  vec2 e=vec2(cos(a),sin(a));
  float ring=textureLod(grNoise,(vec2(2.4*h,7.23*h)-.21*rot)/256.,0.).r;
  float skin=textureLod(grNoise,(e*1.52+vec2(h*3.1,-.31*rot))/256.,0.).g;
  vec2 bend=vec2(.10*sin(h*9.1-rot*.32)+.49,.14*cos(8.6*h+rot*.21));
  float radius=grKind==2.?(.46+1.23*h):(.54+.92*h+7.82*pow(h,5.));
  radius+=1.71*exp(-h*43.);
  radius*=1.+.49*(ring-.5)+.46*(skin-.5);
  vec3 p=root;
  p.y+=extent.y*h;
  p.xz+=extent.x*e*radius+bend*h*extent.y*.37;
  float spin=a+rot*1.9-.81*h+sin(h*8.6-rot*.61)*.71;
  turn=vec3(cos(spin),h,sin(spin));
  direction=vec3(e.x,.13,e.y);
  vec4 view=modelViewMatrix*vec4(p,1.);
  grazing=dot(normalize(view.xyz),mat3(modelViewMatrix)*vec3(e.x,.0,e.y));
  gl_Position=projectionMatrix*view;
 }`
const funnelFragment=uniforms+`
 varying vec3 turn;
 varying vec3 direction;
 varying float grazing;
 void main(){
  float h=turn.y;
  float phase=grTime*.51;
  vec2 braid=turn.xz*2.35+vec2(h*3.,h*10.-phase);
  float ridge=weatherField(braid);
  float eddy=weatherField(braid*1.83+ridge*1.1+phase*.21);
  float dust=weatherField(braid*3.21+vec2(eddy,phase));
  float mass=.49*ridge+.36*eddy+.15*dust;
  float shade=.42+.41*max(0.,dot(normalize(direction),grSun))+.23*eddy;
  float optical=clamp((mass-.19)*1.91,.0,1.);
  bool mars=grKind==2.;
  vec3 c=mars?mix(vec3(.573,.224,.117),vec3(1.,.719,.442),shade):
   mix(vec3(.039,.06,.082),vec3(.427,.512,.578),shade*.72);
  if(h<.13)c=mix(c,mars?vec3(.68,.35,.163):vec3(.284,.248,.197),exp(-h*26.));
  float alpha=(mars?.69:.85)*optical;
  alpha*=smoothstep(.11,.83,abs(grazing)+.61*(eddy-.5));
  alpha*=(1.-smoothstep(mars?.36:.52,1.,h+mass*.16))*grWeather.z;
  gl_FragColor=vec4(c*(.17+.83*grDay+.59*grFlash),alpha*grFade);
 }`

// The condensation funnel ends above a separate layer of lifted spray,
// dust and debris. Its outer radius grows as the near-surface air turns.
const skirtVertex=uniforms+`
 uniform vec3 root;
 uniform vec2 extent;
 uniform bool overWater;
 attribute vec4 spraySeed;
 varying vec3 uvDust;
 varying vec4 pigment;
 void main(){
  float height=fract(spraySeed.x+grTime*(.16+.11*spraySeed.z));
  float spin=grTime*(grKind==2.?1.71:.91);
  float a=6.283*spraySeed.y+spin+height*4.;
  vec2 e=vec2(cos(a),sin(a));
  float r=extent.x*(.52+spraySeed.z*1.41)*(1.-.49*height);
  float w=extent.x*(.24+.32*spraySeed.w+.21*height);
  vec3 p=root;
  p.xz+=r*e;
  p.y+=extent.x*(.22+height*(2.5+.86*spraySeed.z));
  vec4 cam=modelViewMatrix*vec4(p,1.);
  cam.xy+=position.xy*w*vec2(1.43,1.);
  float sun=.66+.24*dot(e,grSun.xz)+.14*spraySeed.z;
  vec3 color=overWater?vec3(.69,.78,.853):grKind==2.?vec3(.87,.487,.253):vec3(.36,.279,.214);
  float alpha=.41*grWeather.z*smoothstep(.0,.11,height)*(1.-smoothstep(.15,.83,height));
  pigment=vec4(color*(sun*grDay+.15+.33*grFlash),alpha*grFade);
  uvDust=vec3(position.xy,spraySeed.w);
  gl_Position=projectionMatrix*cam;
 }`
const skirtFragment=`
 varying vec3 uvDust;
 varying vec4 pigment;
 void main(){
  float alpha=1.-dot(uvDust.xy,uvDust.xy);
  if(alpha<.0)discard;
  float curl=sin(9.*uvDust.x+uvDust.z*5.+sin(8.*uvDust.y));
  gl_FragColor=vec4(pigment.rgb,pigment.a*alpha*alpha*(1.+.21*curl));
 }`

function skin(u:Record<string,T.IUniform>,vertexShader:string,fragmentShader:string){
 return new T.ShaderMaterial({uniforms:u,vertexShader,fragmentShader,
  transparent:true,depthWrite:false,forceSinglePass:true,side:T.DoubleSide})
}
export class Atmosphere{
 readonly group=new T.Group()
 private sky:T.Mesh<T.IcosahedronGeometry,T.ShaderMaterial>
 private streaks:T.Mesh<T.InstancedBufferGeometry,T.ShaderMaterial>
 private funnel:T.Mesh<T.PlaneGeometry,T.ShaderMaterial>
 private skirt:T.Mesh<T.InstancedBufferGeometry,T.ShaderMaterial>
 private root=v()
 private reference=v()
 private size=new T.Vector2()
 private terrain?:Height
 private current?:Key
 constructor(private u:Lighting,small:boolean){
  const sky=skin(u,skyVertex,skyFragment)
  sky.defines={SURFACE_STEPS:small?5:9}
  this.sky=new T.Mesh(new T.IcosahedronGeometry(20,1),sky)
  this.sky.name='Low cloud deck'
  this.sky.renderOrder=-8;this.sky.material.side=T.BackSide
  const g=sprites(),n=small?1350:2650,values=new Float32Array(n*4),rand=seeded(7001)
  for(let i=0;i<values.length;i++)values[i]=rand()
  g.setAttribute('spraySeed',new T.InstancedBufferAttribute(values,4))
  this.streaks=new T.Mesh(g,skin(u,particleVertex,particleFragment))
  this.streaks.material.side=T.FrontSide
  this.streaks.name='Precipitation and airborne dust'
  this.streaks.renderOrder=2
  this.funnel=new T.Mesh(new T.PlaneGeometry(1,1,small?27:42,small?32:59),
   skin({...u,root:{value:this.root},extent:{value:this.size}},funnelVertex,funnelFragment))
  this.funnel.name='Rotating updraft'
  this.funnel.renderOrder=-4
  const skirt=sprites()
  skirt.setAttribute('spraySeed',g.attributes.spraySeed)
  skirt.instanceCount=small?106:193
  this.skirt=new T.Mesh(skirt,skin({...u,root:{value:this.root},extent:{value:this.size},
   overWater:{value:false}},skirtVertex,skirtFragment))
  this.skirt.material.side=T.FrontSide
  this.skirt.name='Rotating surface spray'
  this.skirt.renderOrder=-3
  for(const item of [this.sky,this.streaks,this.funnel,this.skirt]){
   item.frustumCulled=false;this.group.add(item)
  }
  this.group.name='Surface weather'
 }
 locate(id:Key,height:Height,x:number,z:number,water:boolean){
  this.current=id;this.terrain=height
  this.skirt.material.uniforms.overWater.value=water
  if(id==='earth')this.size.set(34,615)
  if(id==='mars')this.size.set(11.9,136)
  this.reference.set(x+(id==='mars'?28:water?196:91),0,z-(id==='mars'?151:484))
  this.reference.y=height(this.reference.x,this.reference.z)
 }
 update(id:Key,w:SurfaceWeather){
  const u=this.u
  u.grKind.value=id==='earth'?1:id==='mars'?2:id==='titan'?3:id==='venus'?4:0
  this.group.visible=u.grKind.value!==0&&u.grCloud.value>.005
  if(!this.group.visible)return
  this.sky.visible=id!=='earth'||w.storm>.002||u.grEye.value.y-u.grAnchor.value.y<1600
  const dusty=id==='mars'||id==='venus'
  this.streaks.visible=u.grFade.value>.01&&(dusty?w.storm>.03:w.rain>.01)
  this.streaks.geometry.instanceCount=dusty?117:
   Math.floor(this.streaks.geometry.attributes.spraySeed.count*(.37+.63*w.rain))
  this.funnel.visible=this.current===id&&w.whirl>.006&&u.grFade.value>.01
  this.skirt.visible=this.funnel.visible
  if(this.funnel.visible&&this.terrain){
   const t=w.time
   this.root.copy(this.reference)
   this.root.x+=Math.sin(t*.078)*this.size.x*1.59
   this.root.z+=Math.cos(t*.112)*this.size.x*.53
   this.root.y=this.terrain(this.root.x,this.root.z)-this.size.x*.39
  }
 }
}
