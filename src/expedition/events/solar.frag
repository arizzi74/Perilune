// The observing ray and the event source are both represented in the
// Sun's co-rotating frame. Distances below are measured in solar radii.
uniform sampler2D solNoise;
uniform vec3 solActivity;
uniform float solPhase;
const vec3 activePole=vec3(.935111,.304834,.180363);
vec4 granulation(vec3 p){
 vec3 i=floor(p),f=fract(p);
 f=f*f*(3.-2.*f);
 vec2 a=(i.xy+i.z*vec2(37.,17.)+f.xy+.5)/256.;
 return mix(textureLod(solNoise,a,0.),textureLod(solNoise,a+vec2(37.,17.)/256.,0.),f.z);
}
vec3 solarDisk(vec3 n,float mu,float pixel,vec3 flow){
 // A changing surface veil above the co-rotating magnetic structure.
 vec4 network=granulation(7.37*n+flow*.141);
 vec3 whorl=network.xyz-.5;
 vec4 region=granulation(19.*n+whorl*2.7+flow*.18);
 vec4 plume=granulation(47.55*n+whorl*4.8+region.yzx*1.72+flow*.22);
 vec4 cell=granulation(137.*n+whorl*7.+plume.xyz*1.39+flow*.79);
 float fine=1.-smoothstep(.001,.007,pixel);
 float detail=1.-smoothstep(.003,.038,pixel);
 float grain=cell.x-.5;
 if(fine>0.)grain+=fine*.83*(granulation(435.*n+cell.xyz*1.3+flow*1.21).y-.5);
 float belt=1.-smoothstep(.28,.65,abs(n.y));
 float activity=network.a*.36+region.x*.44+plume.w*.2;
 float spot=smoothstep(.727,.794,activity)*belt;
 float penumbra=smoothstep(.656,.757,activity)*belt;
 float field=abs(plume.z+.24*cell.y-.574);
 float arc=exp(-19.*field)*smoothstep(.481,.797,region.y);
 float heat=.47+.117*(network.x-.5)+.172*(region.x-.5)
  +detail*(.238*(plume.y-.5)+.133*grain+.117*arc-.427*spot-.116*penumbra);
 vec3 c=mix(vec3(.238,.021,.007),vec3(.981,.307,.041),smoothstep(.041,.47,heat));
 c=mix(c,vec3(1.19,.843,.394),smoothstep(.389,.786,heat));
 c*=(.673+.423*mu);
 c+=vec3(.853,.289,.073)*arc*detail*.52;
 float d=distance(n,activePole);
 c+=vec3(1.15,.539,.115)*(.3+solActivity.x)*exp(-9.2*d)*(1.+2.9*plume.x);
 return c;
}
vec3 solarLoops(vec3 ray,vec3 closest,float start,float end,float pixel,vec3 flow){
 if(pixel>.094)return vec3(0.);
 vec3 arcs=vec3(0.);
 for(int i=0;i<6;i++){
  float id=float(i);
  float phase=id*2.414;
  vec3 radial=i==0?activePole:normalize(vec3(cos(phase),.38*cos(phase*1.61),sin(phase)));
  if(i==5)radial=normalize(activePole+vec3(-.018,.043,.039));
  vec3 east=normalize(cross(radial,vec3(0.,1.,0.)));
  vec3 axis=normalize(cross(east,radial)+east*.43*cos(phase*5.73));
  vec3 side=cross(axis,radial);
  float facing=dot(ray,side);
  if(abs(facing)<.047)continue;
  float t=-dot(closest,side)/facing;
  if(t<start||t>end)continue;
  vec3 p=closest+t*ray;
  float h=dot(p,radial)-.977;
  float width=i==0?.167:i==5?.119:.079+.019*cos(phase);
  float power=i==0?.482+1.12*solActivity.x:i==5?.331+.94*solActivity.x:.244+.21*flow.x;
  vec2 q=vec2(dot(p,axis)/width,h/(width*(.845+.57*power)));
  float r=length(q);
  if(h<0.||r>1.55)continue;
  vec4 a=granulation(p*43.+flow*.47);
  vec4 b=granulation(p*107.+flow*.71+a.w*1.4);
  float radius=r+.057*(b.y-.5)+.092*(a.x-.5);
  float w=max(.025,1.14*pixel/width);
  vec3 edges=abs(radius-vec3(.974,.918,.809)-.069*(a.zxy-.5));
  vec3 shells=exp(-edges*edges/(w*w));
  float strands=dot(shells,vec3(.84,.5,.385))*min(1.,.049/w);
  float sheath=exp(-6.48*abs(radius-.951));
  vec3 color=mix(vec3(1.,.216,.025),vec3(1.16,.632,.19),a.y);
  arcs+=color*power*smoothstep(.047,.285,abs(facing))*(.48+b.w)*
   (strands+.572*sheath+.72*exp(-h*31.));
 }
 return arcs;
}
vec3 ejectaShell(vec3 ray,vec3 closest,float start,float end,vec3 flow){
 if(solActivity.y<=.0001)return vec3(0.);
 float size=.24+5.25*solActivity.z;
 vec3 center=activePole*(.925+.59*size);
 // A hollow, roughly ellipsoidal front. Reject any part of the shell
 // that lies behind the near photosphere or behind the camera.
 vec3 p=closest-center;
 vec3 d=ray+.38*ray.z*vec3(0.,0.,1.);
 vec3 origin=p+.38*p.z*vec3(0.,0.,1.);
 float rate=dot(d,d);
 float t=-dot(origin,d)/rate;
 vec3 impact=origin+t*d;
 float r=length(impact)/size;
 if(r>1.31||t-size>end||t+size<start)return vec3(0.);
 vec4 low=granulation(impact*4.82/size+flow*.092);
 vec4 fine=granulation(impact*18.6/size+low.xyz*2.5+flow*.31);
 vec4 fiber=granulation(impact*43./size+fine.xyz*1.14);
 float reach=.91+.119*(low.r-.5)+.063*(fine.r-.5)+.024*(fiber.r-.5);
 float arc=sqrt(max(0.,reach*reach-r*r)/rate)*size;
 if(t-arc>end||t+arc<start)return vec3(0.);
 float edge=abs(r-reach);
 float fold=abs(r-reach+.132+.065*(low.a-.5));
 float dust=.41*exp(-5.*edge)+.69*exp(-29.*edge)+.59*exp(-150.*edge);
 dust+=.32*exp(-16.*fold)+.27*exp(-110.*fold);
 vec3 surface=closest+max(start,t-arc)*ray;
 float outward=dot(surface,activePole);
 float front=smoothstep(.71,.96,outward)*(1.-smoothstep(1.032,1.31,r));
 float ridges=low.z*.39+.38*fine.y+.23*fiber.x;
 vec3 color=mix(vec3(.913,.103,.015),vec3(1.17,.816,.517),ridges);
 return color*solActivity.y*dust*front*(.154+2.94*ridges*ridges);
}
vec3 solarEmitter(vec3 ray,vec3 closest,float start,float footprint,float disk){
 float r=length(closest);
 float mu=sqrt(max(0.,1.-r*r));
 float end=r<1.?-mu:99.;
 float phase=solPhase*.02617993878;
 vec3 flow=vec3(sin(phase*15.),cos(phase*18.),sin(phase*32.));
 vec3 result=vec3(0.);
 if(disk>.001)result+=disk*solarDisk(normalize(closest-ray*mu),mu,footprint,flow);
 if(r>.98){
  float tail=max(0.,r-1.);
  vec3 rim=closest/r;
  vec4 sheet=granulation(rim*32.+flow*.179);
  vec4 swirls=granulation(rim*106.+sheet.yzw*2.3-tail*.73+flow*.471);
  vec4 strand=granulation(rim*339.+swirls.yzx*1.67-tail*1.41+flow);
  float thread=.45*sheet.r+.32*swirls.a+.23*strand.g;
  float stream=pow(.38+thread*1.14,4.)*(.23+.72*strand.z);
  float haze=.61*exp(-11.*tail)+.24*exp(-2.51*tail)+.073*exp(-1.07*tail);
  float edge=.65*exp(-abs(r-1.)*127.+1.47*strand.b);
  result+=vec3(1.,.389,.126)*(haze*stream+edge)*smoothstep(.98,1.,r);
  result+=vec3(.212,.157,.111)*exp(-1.8*tail)*(.42+.74*sheet.b)*smoothstep(1.,1.4,r);
 }
 if(r<1.6)result+=solarLoops(ray,closest,start,end,footprint,flow);
 if(solActivity.x>0.){
  // The compact flare sits in the low corona. Let it rise above the
  // limb, then occult it once the active longitude turns out of view.
  vec3 burst=activePole*1.049;
  float t=dot(burst-closest,ray);
  if(t>start&&t<end){
   float d=distance(closest+ray*t,burst);
   result+=vec3(1.23,.86,.54)*solActivity.x*(.47*exp(-d*7.)+1.62*exp(-d*29.)+3.1*exp(-d*78.));
  }
 }
 result+=ejectaShell(ray,closest,start,end,flow);
 return result;
}
