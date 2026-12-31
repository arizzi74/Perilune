import * as T from 'three'
import {seeded,v} from '../../sim/math'
import type {WaterColumn} from './hydrography'
import type {RiftSurvey} from './rift'

export function waterLight(water:WaterColumn){
 return {
  columnKind:{value:water.frozen?2:water.methane?1:0},
  survey:{value:!!water.channel},gates:{value:water.channel?.stations??[v(),v(),v()]},
  crossAxis:{value:v(-(water.channel?.alongZ??0),0,water.channel?.alongX??0)},
  relay:{value:water.channel?.at(146,2.1).setY(-8.1)??v()},
  timer:{value:0},extinction:{value:0},daylight:{value:0},cloud:{value:0},
  medium:{value:new T.Color()},beam:{value:v()},source:{value:v()},keyLight:{value:v()}
 }
}
type WaterLight=ReturnType<typeof waterLight>
const shared=`
 uniform float columnKind,timer,extinction,daylight,cloud;
 uniform vec3 medium,beam,source,keyLight;
 uniform bool survey;
 uniform vec3 gates[3],crossAxis,relay;
 float hash(vec2 p){
  vec3 q=fract(p.xyx*vec3(.1031,.103,.0973));
  q+=dot(q,q.yzx+33.33);
  return fract((q.x+q.y)*q.z);
 }
 float waterNoise(vec2 p){
  vec2 i=floor(p),u=fract(p);
  u=u*u*(3.-2.*u);
  return mix(mix(hash(i),hash(i+vec2(1.,0.)),u.x),mix(hash(i+vec2(0.,1.)),hash(i+1.),u.x),u.y);
 }
 float turbulence(vec2 p){
  mat2 r=mat2(1.59,1.33,-1.33,1.59);
  float q=.53*waterNoise(p);p=r*p;
  q+=.29*waterNoise(p);p=r*p;
  return q+.18*waterNoise(p);
 }
 float haze(float d){return exp(-d*d*extinction*extinction);}
 float torch(vec3 position){
  vec3 ray=position-source;
  float d=max(.001,length(ray));
  float cone=smoothstep(.72,.963,dot(ray/d,beam));
  return cone*exp(-extinction*d)*68./(8.+d*d);
 }
`
const encode=`
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
`
export function waterSky(uniforms:WaterLight){
 const vertexShader=`
  varying vec3 vRay;
  void main(){
   vRay=position;
   gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);
   gl_Position.z=gl_Position.w*.99999;
  }`
 const fragmentShader=shared+`
  varying vec3 vRay;
  void main(){
   vec3 ray=normalize(vRay);
   bool methane=columnKind==1.;
   vec3 sea=medium*(.24+1.53*smoothstep(-.78,.41,ray.y));
   if(columnKind<1.5){
    vec3 sunTint=methane?vec3(1.,.51,.19):vec3(.32,.844,.92);
    vec3 sky=methane?vec3(.56,.29,.12):vec3(.32,.68,.86);
    float h=max(.003,ray.y);
    float sdot=max(0.,dot(ray,keyLight));
    float glare=pow(sdot,7.)*.28+pow(sdot,120.)*.56;
    vec2 plane=cameraPosition.xz-ray.xz*cameraPosition.y/h;
    vec2 drift=vec2(.45,-.17)*timer;
    float surface=smoothstep(.09,.65,ray.y)*daylight;
    if(surface>.001){
     // The bright refracted sky is confined to Snell's window. Outside
     // the critical angle surface waves reflect the darker water below.
     vec2 micro=plane*vec2(.57,1.09);
     float chop=turbulence(micro+drift+waterNoise(micro*.44-drift));
     float rip=waterNoise(micro*vec2(1.74,4.1)-drift*.88);
     float norm=chop*.78+rip*.22-.5;
     float glitter=smoothstep(.03,.34,norm)*(.31+glare*3.);
     float aperture=smoothstep(.61,.71,h+norm*(methane?.055:.24));
     float shadow=.45+.55*aperture;
     sea+=surface*sky*(.17+.24*aperture+glitter)*shadow*(1.-cloud*.36);
     sea+=surface*sunTint*glare*(.89+norm);
    }
    // Project rays through drifting surface wave bands. Their apparent
    // motion is independent of the vessel's yaw or camera orbit.
    vec3 axis=ray-keyLight;
    vec2 crossPlane=normalize(axis.xz+vec2(.0001));
    float w=timer*.061;
    float shafts=waterNoise(crossPlane*22.+w);
    float fine=waterNoise(crossPlane*57.-w*.6);
    float glow=pow(max(0.,.61+.39*dot(ray,keyLight)),3.);
    sea+=sunTint*daylight*glow*pow(.62*shafts+.38*fine,3.)*.126*(1.-cloud*.47);
   }
   vec3 onward=source+beam*9.-cameraPosition;
   float scatter=pow(max(0.,dot(ray,normalize(onward))),21.);
   sea+=vec3(.072,.139,.161)*scatter*(.53-.36*daylight);
   gl_FragColor=vec4(max(sea,vec3(0.)),1.);
  `+encode+`}`
 const scene=new T.Mesh(new T.IcosahedronGeometry(20,3),
  new T.ShaderMaterial({uniforms,vertexShader,fragmentShader,side:T.BackSide,depthWrite:false}))
 scene.frustumCulled=false;scene.renderOrder=-30
 return scene
}

export function boundaryMaterial(uniforms:WaterLight){
 const vertexShader=`
  varying vec3 world,norm;
  void main(){
   world=position;
   norm=normal;
   gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);
  }`
 const fragmentShader=shared+`
  varying vec3 world,norm;
  void main(){
   vec3 toEye=cameraPosition-world;
   float distance=length(toEye);
   float vis=haze(distance);
   vec3 col=medium;
   if(vis>.001){
    bool ice=columnKind>1.5;
    vec3 n=normalize(norm)*(ice?-1.:1.);
    vec2 p=world.xz+world.y*vec2(.11,.24);
    float flats=turbulence(p*.21);
    float chips=turbulence(p*1.3+flats);
    float grains=waterNoise(p*10.4);
    float lamp=torch(world);
    vec3 toLight=normalize(source-world);
    float contact=clamp(dot(n,toLight),0.,1.);
    if(ice){
     // Snow and salt scatter lamp light along the folded base of the
     // shell. Almost no solar light crosses kilometres of opaque ice.
     float veil=sin(world.y*3.1+flats*8.6+chips*1.33);
     float line=abs(turbulence(p*vec2(.18,.041)+flats*.7)-.48);
     float fault=smoothstep(.011,.14,line);
     float translucent=pow(1.-clamp(dot(n,toEye/max(distance,.01)),0.,1.),3.);
     vec3 blue=mix(vec3(.026,.134,.243),vec3(.62,.837,.94),.48*flats+.36*chips+.16*grains);
     float shade=.74+.25*dot(n,normalize(vec3(.61,-.3,-.74)));
     blue*=.85+.096*veil+.1*grains;
     blue*=.27+.73*fault;
     vec3 fill=vec3(.096,.313,.475)*shade*(.53+.47*flats);
     col=blue*(fill+lamp*(.91+contact*1.26)+vec3(.037,.193,.245)*translucent);
     col+=vec3(.013,.066,.079)*smoothstep(.42,.88,chips)*lamp;
     if(survey){
      // Scattered light from the pendants brings out stress lines in
      // the overhead slab. The sweep is slow and low contrast.
      vec3 toRelay=world-relay;
      vec3 light=vec3(.11,.76,1.)*39./(5.+dot(toRelay,toRelay));
      for(int i=0;i<3;i++){
       vec3 d=world-gates[i]-vec3(0.,2.8,0.);
       vec3 a=d+4.52*crossAxis,b=d-4.52*crossAxis;
       light+=vec3(1.,.51,.19)*5.5/(4.+dot(a,a));
       light+=vec3(.15,.83,1.)*7.5/(4.+dot(b,b));
      }
      vec2 wall=vec2(dot(world.xz,vec2(-crossAxis.z,crossAxis.x)),world.y);
      float flake=turbulence(wall*vec2(.49,.85)-.6*flats);
      float lens=turbulence(wall*vec2(.19,.62)+.62*flake);
      float groove=turbulence(wall*vec2(.27,.076)+.18*flake+.43*lens);
      float stripes=sin(world.y*9.+flake*8.+lens*5.);
      float cracks=1.-smoothstep(.008,.052,abs(groove-.49));
      float edge=1.-smoothstep(.016,.09,abs(lens-.51));
      float steep=1.-smoothstep(.17,.79,abs(n.y));
      col*=mix(vec3(1.),vec3(.62,.85,.96)*(.42+.51*flake+.45*lens+.21*edge),steep);
      col*=1.-steep*.42*cracks;
      float glint=1.-smoothstep(.0,.48,abs(8.+6.*sin(timer*.58)-length(source-world)));
      vec3 rimLight=vec3(.18,.83,.97)*(.23+.52*translucent);
      col+=(.5+.5*blue)*light*(1.+.081*stripes);
      col+=rimLight*(.49*lamp+.047*edge+.031*glint)*(.8+.24*stripes);
     }
    }else{
     float ripple=sin(.4*p.x+6.6*p.y+5.*flats+3.*chips);
     float rough=step(.51,grains)*.09+.12*ripple;
     vec3 sediment=mix(vec3(.064,.034,.018),vec3(.73,.451,.16),.69*flats+.31*chips);
     float shade=.54+.46*max(dot(n,keyLight),0.);
     col=sediment*(.92+rough)*(.06+daylight*.32*shade+lamp*(.34+contact));
    }
    col=mix(medium,col,vis);
   }
   gl_FragColor=vec4(col,smoothstep(.008,.22,vis));
  `+encode+`}`
 return new T.ShaderMaterial({uniforms,vertexShader,fragmentShader,side:T.DoubleSide,transparent:true,forceSinglePass:true})
}

export function suspension(uniforms:WaterLight,small:boolean){
 const vertexShader=shared+`
  varying vec4 pigment;
  void main(){
   vec3 drift=vec3(timer*.076,-timer*.026,timer*.037);
   vec3 p=mod(position+drift-cameraPosition+16.,32.)-16.;
   vec4 eye=viewMatrix*vec4(p+cameraPosition,1.);
   float d=max(.1,length(p));
   float seed=hash(position.xz);
   float edge=1.-smoothstep(10.,15.5,d);
   float alpha=smoothstep(.31,1.4,d)*edge*(.136+.46*seed);
   float lit=daylight+torch(p+cameraPosition)*1.41;
   pigment=vec4(mix(vec3(.25,.55,.72),vec3(.986,.94,.71),step(.99,columnKind)*step(columnKind,1.1)),
    alpha*clamp(.24+lit,.09,1.));
   gl_PointSize=clamp((5.+12.*seed)/max(1.,-eye.z),1.,4.);
   gl_Position=projectionMatrix*eye;
  }`
 const fragmentShader=`
  varying vec4 pigment;
  void main(){
   float d=distance(gl_PointCoord,vec2(.5));
   gl_FragColor=vec4(pigment.rgb,pigment.a*(1.-smoothstep(.11,.5,d)));
  }`
 const random=seeded(181),g=new T.BufferGeometry()
 const positions=Float32Array.from({length:3*(small?1900:3900)},()=>random()*32-16)
 g.setAttribute('position',new T.BufferAttribute(positions,3))
 const dust=new T.Points(g,new T.ShaderMaterial({uniforms,vertexShader,fragmentShader,
  transparent:true,blending:T.AdditiveBlending,depthWrite:false}))
 dust.frustumCulled=false;dust.renderOrder=4
 return dust
}

// Slender suspended platelets drifting below the shear zone. The
// beacons double as a spatial scale reference in the darker sections.
export function crystals(route:RiftSurvey,uniforms:WaterLight,small:boolean){
 const g=new T.BufferGeometry(),random=seeded(2647)
 const points:number[]=[],velocity:number[]=[]
 for(const s of route.stations){
  for(let i=0;i<(small?410:850);i++){
   const k=random()>.5?1:-1
   const x=s.x-route.alongZ*4.52*k,z=s.z+route.alongX*4.52*k
   const w=random()**1.25*4,az=random()*Math.PI*2
   if(i<2){
    points.push(s.x-route.alongZ*4.52*(i?1:-1),s.y+1.6,s.z+route.alongX*4.52*(i?1:-1))
    velocity.push(i?1:-1,0,2)
   }else{
    points.push(x+w*Math.sin(az),s.y-7.9+random()*15.8,z+w*1.77*Math.cos(az))
    velocity.push(random(),random(),random())
   }
  }
 }
 g.setAttribute('position',new T.Float32BufferAttribute(points,3))
 g.setAttribute('drift',new T.Float32BufferAttribute(velocity,3))
 const vertexShader=shared+`
  attribute vec3 drift;
  varying vec4 pigment;
  varying float lamp;
  void main(){
   vec3 p=position;
   lamp=step(1.5,drift.z);
   float phase=timer*(.26+drift.x*.81)+drift.y*91.;
   p+=(1.-lamp)*vec3(.37*sin(phase),.62*cos(phase),.68*cos(phase*.71));
   vec4 eye=viewMatrix*vec4(p,1.);
   float d=max(.1,-eye.z);
   float twinkle=.3+.7*pow(.5+.5*cos(phase*1.87),2.);
   pigment=vec4(vec3(.48,.91,1.),(.35+torch(p))*twinkle*(.57+.43*drift.z)*haze(d));
   float size=clamp((8.+16.*drift.y)/d,1.,6.);
   if(lamp>.5){
    pigment=vec4(drift.x<0.?vec3(1.,.31,.048):vec3(.057,.71,1.),.92*haze(d));
    size=clamp(1320./d,6.,190.);
   }
   gl_PointSize=size;
   gl_Position=projectionMatrix*eye;
  }`
 const fragmentShader=`
  varying vec4 pigment;
  varying float lamp;
  void main(){
   vec2 q=gl_PointCoord-.5;
   float r=length(q);
   float core=1.-smoothstep(.01,.48,abs(q.x)+abs(q.y));
   float halo=exp(-r*9.)*(1.-smoothstep(.34,.5,r));
   gl_FragColor=vec4(pigment.rgb,pigment.a*mix(core,halo,lamp));
  }`
 const chips=new T.Points(g,new T.ShaderMaterial({uniforms,vertexShader,fragmentShader,
  transparent:true,blending:T.AdditiveBlending,depthWrite:false}))
 chips.frustumCulled=false;chips.renderOrder=5
 return chips
}
