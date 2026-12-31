// Front-to-back radiative transfer through a bounded gas volume. Each
// camera samples the same static 3D field, including the interior.
uniform highp sampler3D vapor;
vec4 rnd3(vec3 p){
 return textureLod(vapor,(p+.5)/64.,0.);
}
const mat3 twist=mat3(.00,.80,.60,-.80,.36,-.48,-.60,-.48,.64);
vec4 billow(vec3 p){
 vec4 n=rnd3(p);p=twist*p*2.037+11.7;
 n+=rnd3(p)*.565;p=twist*p*2.051+13.8;
 n+=rnd3(p)*.327;p=twist*p*2.016+37.8;
 n+=rnd3(p)*.189;p=twist*p*2.039+8.23;
 n+=rnd3(p)*.109;
 return n*.45662;
}
float sq(float x){return x*x;}
vec3 hotStar(vec3 ray,vec3 pt,float size,vec3 tint){
 vec3 d=pt-viewer;
 float r=length(d);
 d/=max(.001,r);
 vec2 p=vec2(dot(ray-d,lensFrame[0]),dot(ray-d,lensFrame[1]))/size;
 float m=length(p);
 float beam=exp(-m*15.)+3.*exp(-m*128.)+8.*exp(-m*345.);
 beam+=.31*exp(-abs(p.x)*4.-abs(p.y)*881.)+.35*exp(-abs(p.y)*4.-abs(p.x)*856.);
 return tint*beam/(.38+.21*r*r)*smoothstep(.76,1.,dot(ray,d));
}
#if CLOUD == 0
// Ionized hydrogen, reflection nebulosity and a partly evacuated blister.
vec4 sampleMatter(vec3 p){
 vec3 q=p;
 q.xy=turn(-.47)*p.xy;
 q.y+=q.x*.12;
 vec4 low=billow(q*2.+7.23);
 vec4 s=billow(q*10.8+(low.xyz-.5)*2.87+9.);
 vec3 loc=q+(low.xyz-.5)*.49+(s.yzx-.5)*.082;
 float r=length(loc*vec3(.83,1.,1.15));
 float u=length(loc.xy);
 float n=low.w+.51*s.y-.754;
 float shape=1.-smoothstep(.64,1.52,r);
 float wave=abs(r-.61+.25*loc.y+.219*n+.23*loc.z);
 float wall=exp(-wave*23.);
 float beam=exp(-8.*u)*exp(-.65*r);
 float hot=exp(-r*3.1);
 float m=smoothstep(-.19,.25,n);
 float h=shape*mix(.19,1.6,m);
 float front=exp(-22.*abs(loc.y+.31+loc.x*.13+n*.5))*exp(-5.*abs(loc.z-.19));
 float dust=smoothstep(.27,.53,low.x+.59*s.x-.523)*smoothstep(-.39,.42,loc.z);
 float band=smoothstep(.0,.37,n+.09)*exp(-6.*abs(loc.y+.11-loc.x*.56))*smoothstep(-.14,.28,loc.z);
 float dark=(8.9*dust+16.*band)*smoothstep(.0,.54,u);
 vec3 hydrogen=mix(vec3(.41,.058,.103),vec3(1.69,.325,.364),m);
 vec3 dustGlow=vec3(.49,.206,.37)+vec3(.724,.357,.35)*m;
 vec3 reflection=vec3(.39,.964,1.56);
 vec3 gas=mix(hydrogen,dustGlow,sat(.5+low.z-.79*low.x));
 gas=mix(gas,reflection,smoothstep(.12,.80,hot+.21*beam)*(.82+.7*(s.x-.48)));
 vec3 emit=h*(gas*(.27+.79*wall+1.52*hot)+vec3(.8,.21,.115)*(front*3.+wall*1.1));
 emit+=shape*(vec3(.66,.49,.82)*hot*.48+vec3(.4,.72,1.01)*beam*1.72);
 emit+=vec3(.51,.83,1.17)*exp(-13.*length(loc-vec3(-.72,.38,-.16)))*8.;
 float ridge=exp(-71.*abs(low.y+.42*s.x-.691));
 float plume=exp(-6.*abs(loc.z+.173+.123*n));
 emit+=vec3(.79,.176,.088)*shape*plume*(.21+wall*3.2)*(.51+ridge*3.2);
 float taper=1.-smoothstep(1.19,1.482,length(p));
 return vec4(emit*taper,(shape*(dark+.35)+h*.24)*taper);
}
#elif CLOUD == 1
// Molecular pillars, their dust cores and the photoevaporating rims.
float finger(vec3 p,vec2 offset,float height,float width,float lean){
 vec3 d=p;
 d.xz-=offset;
 d.y-=height;
 d.x+=d.y*lean;
 d.z-=d.y*.07;
 float w=width*(.72+.29*smoothstep(-.36,-.023,d.y)+.65*smoothstep(.84,1.55,-d.y));
 return length(vec3(d.x,max(d.y,0.),d.z))-w;
}
vec4 sampleMatter(vec3 p){
 vec4 low=billow(p*2.63+28.6);
 vec4 hi=billow(p*12.01+low.xyz*2.43);
 vec3 q=p+(low.xyz-.5)*.354+(hi.xyz-.5)*.148;
 float a=finger(q,vec2(-.52,-.13),.71,.221,.28);
 float b=finger(q,vec2(.052,.15),.19,.168,.294);
 float c=finger(q,vec2(.51,-.14),-.13,.136,.224);
 float inner=min(a,min(b,c));
 inner=min(inner,finger(q,vec2(-.545,-.12),.916,.049,.46));
 inner=min(inner,finger(q,vec2(-.735,-.069),.803,.054,.31));
 inner=min(inner,finger(q,vec2(-.051,.109),.38,.042,.38));
 inner=min(inner,finger(q,vec2(.457,-.19),-.024,.053,.26));
 inner=min(inner,.95+q.y+.22*q.x+.15*(hi.x-.5));
 float taper=1.-smoothstep(1.13,1.49,length(p));
 float core=1.-smoothstep(-.035,.037,inner);
 float noise=.44*low.w+.56*hi.a;
 float cloud=smoothstep(.27,.79,noise);
 float strand=exp(-44.*abs(inner-.019));
 float shine=smoothstep(.25,.68,low.x+.29*hi.y-.089*q.y);
 float torch=exp(-3.3*length(q-vec3(-.77,.84,.42)));
 float mist=.37+.68*cloud;
 float halo=exp(-6.3*max(0.,inner))*(.31+1.46*cloud);
 vec3 teal=mix(vec3(.061,.32,.54),vec3(.36,1.13,1.12),cloud);
 vec3 orange=mix(vec3(.6,.103,.015),vec3(2.17,1.09,.24),shine);
 vec3 amber=vec3(.68,.28,.036);
 vec3 excited=vec3(.99,.78,.28);
 vec3 plume=(.23+.72*noise)*teal*(.26+.56*mist)*(.43+.61*smoothstep(-.47,.13,-p.z));
 plume+=mix(amber,excited,shine)*(.68*halo+7.86*strand)*(.28+.95*shine+.62*torch);
 vec3 emit=mix(plume,orange*(.28+1.2*cloud+.13*strand),core);
 emit+=vec3(1.32,1.44,.87)*torch*.41;
 float absorb=.39+mist*.28+core*(13.+19.*cloud);
 return vec4(emit*taper,absorb*taper);
}
#else
// Shock filaments surrounding the pulsar's synchrotron-emitting bubble.
vec4 sampleMatter(vec3 p){
 vec3 q=p;
 q.xy=turn(-.57)*q.xy;
 vec4 low=billow(q*2.8+9.);
 vec4 hi=billow(q*11.1+low.xyz*2.37);
 float n=low.x+.381*hi.z-.689;
 float r=length(q*vec3(.943,1.22,1.17));
 float shock=exp(-sq((r-.895+.38*n)*7.08));
 float web=abs(low.z+.44*hi.x-.701);
 float fiber=exp(-web*54.)+.67*exp(-83.*abs(hi.y+.51*low.x-.717));
 float knots=max(0.,hi.w+low.y-.82);
 float veil=exp(-sq(3.83*(r-.844)))*sat(.36+2.6*n);
 float hot=exp(-3.7*r*r);
 float wind=exp(-7.3*r);
 float axis=length(q.xz),polar=abs(q.y);
 float jet=exp(-axis*47.)*exp(-polar*4.2);
 float ring=exp(-abs(polar+.03*n)*47.)*(exp(-abs(axis-.18)*58.)+.62*exp(-abs(axis-.31)*51.));
 float shell=shock*(.012+.31*knots+fiber*(.27+2.42*knots));
 vec3 rusty=mix(vec3(2.9,.55,.16),vec3(2.42,1.35,.52),sat(knots*2.4));
 vec3 oxygen=vec3(.161,.801,1.26);
 vec3 cyan=mix(vec3(.17,.33,.79),vec3(.48,1.,1.34),hi.x);
 vec3 emit=(shell*rusty*(1.09+.36*hi.a)+oxygen*veil*(.29+fiber*.78));
 emit+=cyan*(hot*(.23+.46*hi.z+1.21*fiber*knots)+wind*1.42+jet*4.7+ring*3.8);
 return vec4(emit,.193*hot+shock*(.31+knots*1.31));
}
#endif
vec3 journey(vec2 uv){
 vec3 ray=cameraRay(uv);
 vec3 sky=skyLight(ray);
 vec3 light=vec3(0.);
 float range;
#if CLOUD == 0
 const vec3 blue=vec3(.74,.87,1.27),gold=vec3(1.1,.9,.647);
 light+=hotStar(ray,vec3(.0,.014,-.019),.8,blue);
 light+=hotStar(ray,vec3(.051,-.017,.041),.75,gold);
 light+=hotStar(ray,vec3(-.046,-.017,.032),.42,blue);
 light+=hotStar(ray,vec3(-.008,-.064,-.037),.43,gold);
 light+=hotStar(ray,vec3(-.68,.37,-.13),.81,blue);
 range=length(viewer);
#elif CLOUD == 1
 light+=hotStar(ray,vec3(-.873,.928,.46),1.01,vec3(.78,1.09,1.23));
 light+=hotStar(ray,vec3(.218,.59,.22),.71,vec3(1.16,.94,.653));
 light+=hotStar(ray,vec3(.398,.27,.12),.58,vec3(.81,1.,1.32));
 range=length(viewer-vec3(-.3,.51,.36));
#else
 light+=hotStar(ray,vec3(0.),.74,vec3(.69,1.01,1.4));
 range=length(viewer);
#endif
 float b=dot(viewer,ray);
 float det=b*b+2.25-dot(viewer,viewer);
 float transmission=1.,spark=1.;
 vec3 lit=vec3(0.);
 if(det>0.){
  float edge=sqrt(det);
  float nearT=max(0.,-b-edge),farT=-b+edge;
  if(farT>nearT){
   int count=quality>.5?56:36;
   float stepT=(farT-nearT)/float(count);
   float depth=nearT+(.424+.152*rng(gl_FragCoord.xy).b)*stepT;
   for(int i=0;i<56;++i){
    if(i>=count||transmission<.014)break;
    vec3 loc=viewer+depth*ray;
    vec4 gas=sampleMatter(loc);
    float ext=exp(-gas.a*stepT);
    lit+=transmission*gas.rgb*stepT*sqrt(ext);
    transmission*=ext;
    if(depth<range)spark=transmission;
    depth+=stepT;
   }
  }
 }
 vec3 color=lit+transmission*sky+light*spark;
#if CLOUD == 0
 color+=.31*sky*(1.-transmission);
#endif
 return 1.-exp(-color*1.36);
}
