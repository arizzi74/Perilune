precision highp float;
varying vec3 vRay;
uniform sampler2D uFlux;
uniform mat3 uLocal;
uniform vec4 foregroundA;
uniform vec4 uObserver; // camera in Rj, equator / pole
uniform vec4 uNova;     // seconds since blackout, front radius, low detail, reduce flashes
uniform vec4 uMotion;   // two continuous circular flows

const vec3 copper=vec3(1.,.242,.046);
const vec3 gold=vec3(1.,.575,.21);
const vec3 ice=vec3(.195,.634,1.);
const vec3 pole=vec3(.234,.929,.287);

vec3 unit3(vec3 p){return p*inversesqrt(max(1.e-12,dot(p,p)));}

// Four independent advecting scalar fields from the simulation's noise atlas.
vec4 flux(vec3 p){
 vec3 cell=floor(p),f=fract(p);
 f=f*f*(3.-2.*f);
 vec2 uv=(cell.xy+cell.z*vec2(37.,17.)+f.xy+.5)/256.;
 return mix(textureLod(uFlux,uv,0.),textureLod(uFlux,uv+vec2(37.,17.)/256.,0.),f.z);
}

// On the encased spheroid the first ruptures follow a connected pressure
// field. The same field delays ignition inside darker, cooler cells.
vec4 photosphere(vec3 n,float mu,float px,float flare){
 float age=uNova.x;
 vec3 flow=uMotion.xyz;
 vec4 eddy=flux(n*3.79+.31*flow);
 vec4 band=flux(n*10.4+2.25*eddy.zyx+.47*flow);
 vec3 curl=(eddy.xyz-.5)*3.02+(band.zyx-.5);
 vec4 sheet=flux(n*32.1+curl*2.35+.68*flow);
 vec4 braid=flux(n*97.6+sheet.yzw*1.76+curl*4.+uMotion.zwx);
 float branch=eddy.x+.33*band.w+.104*sheet.y+.042*braid.z;
 float wake=dot(eddy.zw,vec2(.64,.36))+.182*band.y+.074*sheet.z;
 float lead=dot(n,vec3(.19,.35,.23))+.77*(branch-.72);
 float on=smoothstep(2.07,3.54,age+lead);
 float opening=smoothstep(0.,2.8,age+.33*lead);
 vec4 result=vec4(0.);
 if(age<4.8){
  float d=min(abs(branch-.736),abs(wake-.621)*1.37);
  float fracture=exp(-d/(.0036+.017*opening+px*.76));
  float heat=exp(-d*11.7)*(.3+sheet.a);
  float line=smoothstep(.03,1.9,age)*(.48+.64*band.z);
  vec3 seam=(copper*heat*.72+gold*fracture*(1.+opening))*line;
  seam+=vec3(.91,.077,.014)*pow(opening,3.)*band.z*1.15;
  result=vec4(seam,.38*line*(fracture+.28*heat));
 }
 if(on>0.){
  // A surface texel stretches along the limb. Filter the finest plumes
  // there so that an orbiting camera doesn't turn them into flashing grit.
  float texel=px*inversesqrt(max(mu,.054));
  float resolution=1.-smoothstep(.007,.039,texel);
  float filament=exp(-14.*abs(sheet.x+.225*braid.z-.65));
  float cells=braid.x-.5;
  float fine=1.-smoothstep(.0012,.008,texel);
  if(fine>0.){
   vec4 grain=flux(n*311.2+braid.yzw*1.76+flow*1.3);
   cells+=fine*(grain.a-.5)*.84;
   if(texel<.0026&&uNova.z<.5)cells+=.52*(1.-smoothstep(.0008,.0026,texel))*
    (flux(n*877.4+grain.xyz*1.7+uMotion.zwx*2.1).b-.5);
  }
  float spot=smoothstep(.736,.835,.47*eddy.y+.33*band.x+.15*sheet.z+.05*braid.x);
  float edge=sqrt(mu);
  float field=.31*(wake-.62)+.213*(band.g-.5);
  float convection=.28*(sheet.w-.5)+.195*cells+.086*filament-.61*spot;
  float heat=.595+.18*edge+field+resolution*convection;
  vec3 sun=mix(vec3(.33,.031,.009),vec3(1.09,.425,.078),smoothstep(.12,.607,heat));
  sun=mix(sun,vec3(1.31,1.024,.687),smoothstep(.51,.974,heat));
  sun*=.66+.36*edge;
  sun+=vec3(1.,.35,.096)*filament*.176*resolution;
  sun+=flare*(.18+.45*band.w)*vec3(.79,.71,.581);
  sun+=gold*.25*exp(-abs(age+lead-3.17)*5.);
  result=mix(result,vec4(sun,1.),on);
 }
 return result;
}

// Magnetic arches intersect inclined planes anchored at pairs of active
// latitudes. Both footpoints vanish as they rotate behind the star.
vec3 arches(vec3 rd,vec3 q,float start,float stop,float px,float flare){
 vec3 total=vec3(0.);
 for(int i=0;i<18;i++){
  if(i>=10&&uNova.z>.5)break;
  float id=float(i),phi=id*2.399963;
  float y=(i<10?-.85+.187*id:-.87+.246*(id-10.));
  float limb=sqrt(max(0.,1.-y*y));
  vec3 radial=i==0?normalize(vec3(.099,.608,.816)):vec3(limb*cos(phi),y,limb*sin(phi));
  vec3 east=unit3(cross(radial,vec3(0.,1.,0.)));
  vec3 axis=unit3(cross(east,radial)+east*.61*sin(3.13*phi));
  vec3 side=cross(radial,axis);
  float facing=dot(rd,side);
  if(abs(facing)<.056)continue;
  float t=-dot(q,side)/facing;
  if(t<start||t>stop)continue;
  vec3 p=q+t*rd;
  float height=dot(p,radial)-.977;
  float life=.5+.5*dot(uMotion.xy,vec2(cos(phi),sin(phi)));
  float width=i==0?.197:.071+.041*life;
  float apex=width*(.873+.631*life+.53*flare);
  vec2 uv=vec2(dot(p,axis)/width,height/apex);
  if(height<.0||dot(uv,uv)>2.18)continue;
  vec4 a=flux(p*24.1+uMotion.xyz*.362);
  vec4 b=flux(p*91.2+a.xyz*1.21+uMotion.zwx*.78);
  float arc=length(uv+.073*(a.xy-.5))+.049*(b.z-.5);
  vec3 ds=abs(arc-vec3(1.,.895,.746)-.083*(a.zyx-.5));
  float w=max(.018,px/width);
  vec3 strands=exp(-ds*ds/(w*w));
  float thread=dot(strands,vec3(.93,.65,.41))*min(1.,.032/w);
  float haze=.392*exp(-abs(arc-.955)*6.13)+.58*exp(-height*32.);
  float power=(i==0?.94:.43)+.58*life+.61*flare;
  float gain=smoothstep(.056,.25,abs(facing))*(1.-smoothstep(1.24,1.47,arc));
  total+=mix(copper,gold,a.z)*power*gain*(.37+b.y)*(haze+thread);
 }
 return total;
}

// Radially stretched streamers are fixed to the magnetic axis, so banking
// or moving behind the star never rotates a camera-facing texture in space.
vec3 corona(vec3 direction,float r,float px,float flare){
 float tail=max(0.,r-1.);
 float lat=dot(direction,pole);
 vec3 advect=uMotion.xyz*.41-direction*tail*.79;
 vec4 field=flux(direction*9.73+advect*.29);
 vec4 plume=flux(direction*30.4+field.yzw*1.74+advect);
 vec4 braid=flux(direction*111.3+plume.wyz*1.64+advect*1.52);
 float current=.51*field.z+.33*plume.x+.16*braid.y;
 float strand=mix(pow(.43+1.17*current,3.71),1.,smoothstep(.008,.127,px));
 float jet=pow(abs(lat),6.)*.67;
 float reach=(.22+jet+.44*field.b+flare*.73);
 float live=smoothstep(.0,3.8,uNova.x);
 float edge=exp(-abs(r-1.)*83.);
 float sheath=exp(-tail*10.5);
 float haze=exp(-tail*1.68/reach);
 float spill=.24*live+.25*flare;
 vec3 light=copper*(.45*sheath+.125*haze)*strand*live;
 light+=gold*strand*edge*(.47+braid.w)*live;
 light+=vec3(1.,.703,.457)*spill*haze*(.57+plume.b);
 light+=vec3(.574,.45,.69)*(strand+.13)*(.077+jet*.192)*exp(-tail*.94)*live;
 return light*smoothstep(.965,1.001,r)*(1.-smoothstep(5.5,9.,r));
}

// Length of the visible part of a hollow shell on one side of closest
// approach. A camera inside the shock sees the opposite wall ahead of it.
float chord(float h2,float radius,float width,float start,float stop,float side){
 float outer=sqrt(max(0.,radius*radius-h2));
 float inner=sqrt(max(0.,(radius-width)*(radius-width)-h2));
 vec2 pair=side>0.?vec2(inner,outer):vec2(-outer,-inner);
 return max(0.,min(pair.y,stop)-max(pair.x,start));
}

vec3 wave(vec3 rd,vec3 q,float start,float stop,float radius,float px){
 vec3 v=q/radius;
 float h2=dot(v,v),a=start/radius,b=stop/radius;
 if(h2>1.23||a>1.11||b< -1.11)return vec3(0.);
 vec3 light=vec3(0.);
 for(int i=0;i<2;i++){
  float side=i==0?-1.:1.;
  if((i==0&&a>=0.)||(i==1&&b<=0.))continue;
  float slope=1.-h2;
  float t=side*sqrt(.5*(slope+sqrt(slope*slope+.00076)));
  vec3 p=v+rd*clamp(t,a,b);
  vec4 drift=flux(p*4.82+uMotion.xyz*.11);
  vec4 twist=flux(p*17.35+drift.xyw*2.12+uMotion.zwx*.27);
  vec4 fold=flux(p*59.6+twist.wzy*1.423);
  float shape=.041*(drift.y-.5)+.019*(twist.x-.5)+.009*(fold.a-.5);
  float outer=1.+shape;
  float thick=max(.008,px/radius);
  float front=chord(h2,outer,thick,a,b,side)*(.008/thick);
  float bloom=chord(h2,outer+.009,.05,a,b,side);
  float wind=chord(h2,outer-.023,.085,a,b,side);
  float after=chord(h2,.912+2.23*shape,.019,a,b,side);
  float haze=chord(h2,1.062+1.31*shape,.069,a,b,side);
  float knot=.31*drift.r+.44*twist.g+.25*fold.b;
  float glow=.135+3.53*knot*knot*knot;
  vec3 leading=mix(ice,vec3(.77,.902,1.),twist.a);
  vec3 trailing=mix(vec3(.61,.094,.038),gold,fold.b);
  vec3 veil=mix(vec3(.345,.101,.489),ice,drift.b);
  light+=(leading*(front*5.61+bloom*.81)+trailing*(wind*.53+after*1.67)+veil*haze*.54)*glow;
 }
 return light;
}

// A slower, turbulent pair of lobes and an equatorial torus. Integrate the
// emitting gas between the eye and the first opaque surface, in a frame
// expanding with the nebula. Sampling is stable between frames.
vec4 outflow(vec3 rd,vec3 q,float start,float stop,float age){
 float t=max(0.,age-3.);
 float radius=1.+.282*t/(1.+.026*t);
 vec3 v=q/radius;
 float h2=dot(v,v);
 if(h2>1.239)return vec4(0.);
 float l=sqrt(max(0.,1.239-h2));
 float a=max(start/radius,-l),b=min(stop/radius,l);
 if(b<=a)return vec4(0.);
 float count=uNova.z>.5?8.:16.;
 float stepSize=(b-a)/count;
 vec3 light=vec3(0.);
 float depth=0.;
 for(int i=0;i<16;i++){
  if(float(i)>=count)break;
  vec3 p=v+(a+(float(i)+.5)*stepSize)*rd;
  float r=length(p);
  if(r<.25)continue;
  vec3 n=p/r;
  float lat=dot(n,pole);
  vec4 mass=flux(3.23*n+1.62*p+uMotion.xyz*.19);
  vec4 knots=flux(10.47*n+3.41*p+mass.yzw*2.112+uMotion.zwx*.341);
  float z=lat+.156*(mass.x-.5)+.05*(knots.w-.5);
  float dust=mass.z*.56+knots.r*.44;
  float shell=.584+.373*z*z+.249*(mass.y-.5)+.134*(knots.z-.5);
  float bell=(r-shell)*6.9;
  float ring=(r-.77+.16*(mass.a-.5))*9.1;
  float skirt=exp(-ring*ring-38.*z*z);
  float hot=exp(-bell*bell);
  float rift=smoothstep(.03,.294,abs(abs(z)-.39+.114*(mass.a-.5)));
  float gas=hot*(.42+.59*abs(z))*(.2+.93*rift)+.79*skirt;
  if(gas<.008)continue;
  // Keep the fine ionised filaments in dense knots on mobile. Skip that
  // texture pair in the diffuse gas and fade across the density threshold.
  float field=1.;
  float detail=uNova.z>.5?smoothstep(.094,.273,gas):1.;
  if(detail>0.){
   vec4 fiber=flux(38.1*n+4.19*p+knots.xyz*1.93+uMotion.zwx*.482);
   float line=.32+1.54*fiber.b+1.47*exp(-abs(fiber.x+.44*knots.b-.731)*16.);
   field=mix(1.,line,detail);
  }
  float density=gas*field*stepSize*pow(max(.0,dust*1.72),3.7);
  vec3 hue=mix(vec3(.11,.072,.237),vec3(.209,.64,.928),.26+abs(z)*.74);
  vec3 c=mix(hue,mix(vec3(.662,.126,.041),vec3(1.,.681,.262),knots.y),
   smoothstep(.373,.712,dust+.23*skirt-.172*abs(lat)));
  light+=c*density*(1.-depth);
  depth+=(1.-depth)*(1.-exp(-density*.74));
 }
 return vec4(light,depth);
}

void main(){
 vec3 ro=uObserver.xyz,rd=normalize(uLocal*vRay);
 float d=length(ro);
 float px=max(1.e-5,max(length(dFdx(rd)),length(dFdy(rd)))*d);
 float age=uNova.x,shock=uNova.y;
 float boost=1.-uNova.w*.71;
 float flare=smoothstep(2.14,3.84,age)*(1.-smoothstep(4.,8.42,age))*boost;
 float flash=smoothstep(2.8,3.74,age)*(1.-smoothstep(15.,27.,age));
 float cloud=smoothstep(3.45,7.8,age)*(1.-smoothstep(22.,44.,age));
 float start=dot(ro,rd);
 vec3 q=cross(rd,cross(ro,rd));
 float h=length(q);
 float reach=max(max(9.,flash>0.?shock*1.113:0.),px*7.);
 if(age<=.0||h>reach||start>reach)discard;
 if(foregroundA.w>0.){
  vec3 ray=normalize(vRay);
  if(dot(ray,foregroundA.xyz)>0.&&length(cross(ray,foregroundA.xyz))<foregroundA.w)discard;
 }

 // Convolve the distant source with a small lens response before its disc
 // shrinks below a pixel. Preserve its direction, including off-axis views.
 float distant=smoothstep(.28,1.16,px);
 vec4 pointSource=vec4(0.);
 if(distant>0.){
  if(start>=0.)discard;
  float footprint=max(1.,px);
  float s=h/footprint;
  float core=exp(-s*s);
  float halo=exp(-.72*s)*(1.-smoothstep(4.,7.,s));
  float response=(.34+.66*min(1.,4./px))*smoothstep(.3,3.8,age);
  pointSource=vec4((vec3(1.,.89,.621)*core+.286*gold*halo)*response,core*response);
  if(distant>=1.){gl_FragColor=pointSource;return;}
 }

 vec3 scale=vec3(1.,uObserver.w,1.);
 vec3 s=ro*scale,u=normalize(rd*scale);
 vec3 closest=cross(u,cross(s,u));
 float r=length(closest);
 float axis=dot(s,u);
 float aa=clamp(px*.65,.00005,.4);
 float disc=(1.-smoothstep(1.-aa,1.+aa,r))*step(axis,0.);
 float mu=sqrt(max(0.,1.-r*r));
 float stop=1.e6;
 vec4 result=vec4(0.);
 if(disc>0.||dot(s,s)<1.){
  bool inside=dot(s,s)<1.;
  vec3 n=unit3(closest+u*(inside?mu:-mu));
  if(inside)disc=1.;
  result=photosphere(n,mu,px,flare)*disc;
  if(disc>.5)stop=inside?start:start+max(0.,(-axis-mu)/length(rd*scale));
 }
 vec3 glow=vec3(0.);
 // At low altitude the eye sits in the corona. Once the tangent point
 // passes behind us the near half of the column is still visible. Fade
 // its optical depth and sample the tail instead of cutting the sky in two.
 float column=1.-smoothstep(-.28,.32,axis);
 if(column>0.&&r<9.){
  float back=max(0.,axis);
  float tailRadius=axis<=0.?r:sqrt(r*r+1.85*back*back);
  if(tailRadius>.965)glow+=corona(closest/max(.001,r),tailRadius,px,flare);
  if(age>2.&&h>.86&&h<1.53&&px<.086)glow+=arches(rd,q,start,stop,px,flare)*
   smoothstep(2.,4.,age)*(1.-smoothstep(.044,.086,px));
  float glare=.148*exp(-.51*tailRadius)+.18*flare*exp(-.45*tailRadius);
  glow+=vec3(1.,.593,.309)*glare*smoothstep(.7,3.8,age)*(1.-smoothstep(5.5,9.,tailRadius));
  glow*=column;
 }
 if(cloud>0.){
  vec4 dust=outflow(rd,q,start,stop,age)*cloud;
  result.rgb*=1.-dust.a*.31;
  glow=glow*(1.-dust.a*.68)+dust.rgb*1.28;
  result.a+=dust.a*(1.-result.a);
 }
 if(flash>0.)glow+=wave(rd,q,start,stop,shock,px)*flash*(.5+.5*boost);
 vec3 rgb=result.rgb+glow;
 // Soft shoulder in sky display space. Keep the flash gold even when the
 // gas, the limb and the hot face coincide in a single pixel.
 vec3 over=max(rgb-.773,vec3(0.));
 rgb=min(rgb,vec3(.773))+.227*(1.-exp(-over/.227));
 gl_FragColor=mix(vec4(rgb,clamp(result.a,0.,1.)),pointSource,distant);
}
