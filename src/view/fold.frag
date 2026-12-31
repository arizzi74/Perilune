varying vec2 uv0;
uniform sampler2D departure;
uniform sampler2D destination;
uniform sampler2D grain;
uniform float phase;
uniform float cruising;
uniform vec4 sphere;
uniform vec4 fieldAxis;
uniform vec4 engines;
uniform float prism;
uniform float aspect;
uniform float soften;
uniform float cockpit;
uniform float shortSide;
const float PI=3.14159265359;
float sq(float a){return a*a;}
float hash(vec2 p){vec3 a=fract(vec3(p.xyx)*.1031);a+=dot(a,a.yzx+33.33);return fract((a.x+a.y)*a.z);}
float value(vec2 p){return textureLod(grain,p/256.,0.).x;}
float smoke(vec2 p){
 mat2 r=mat2(1.46,-1.47,1.47,1.46);
 float n=.5*value(p);
 p=r*p;n+=.25*value(p);p=r*p;n+=.14*value(p);
 p=r*p;n+=.075*value(p);return n+.035*value(r*p);
}
vec2 guarded(vec2 p){return vec2(1.)-abs(mod(p,vec2(2.))-1.);}
vec2 imageUV(vec2 p){
 #ifdef PERILUNE_NATIVE
 return vec2(p.x,1.-p.y);
 #else
 return p;
 #endif
}
vec3 chromatic(sampler2D image,vec2 center,vec2 uv,float split){
 vec2 x=uv-center;
 return vec3(texture2D(image,imageUV(guarded(uv+split*x))).r,texture2D(image,imageUV(guarded(uv))).g,texture2D(image,imageUV(guarded(uv-split*x))).b);
}
// Three families of rays meet at a caustic. Treat their separation as
// wavelength dependent. Use the same angle at either side of the wrap.
vec3 membrane(float rad,float diff,float a,vec2 normal,float t,float px,float energy,float amber){
 float bell=exp(-abs(diff)*6.55);
 vec2 p=normal*(4.35+diff*4.9);
 float cells=smoke(p+vec2(-.45*t,.83*t));
 float torus=sin(3.*a-.71*t+1.3*cells)*.051+sin(7.*a+.9*t)*.015;
 float lift=smoothstep(.03,.13,rad);
 float optic=sin(a*2.+t*.4)*.5+.5;
 vec3 azure=mix(vec3(.32,.23,.94),vec3(.07,.88,1.14),optic);
 vec3 bronze=mix(vec3(1.02,.35,.12),vec3(1.05,.81,.39),optic);
 vec3 hue=mix(azure,bronze,amber);
 vec3 reply=mix(vec3(1.,.51,.25),vec3(.11,.88,1.),amber);
 float path=diff-torus*lift;
 float hot=exp(-abs(path)*105.);
 float fine=exp(-abs(path)/max(px*.8,.0011));
 float arc=sin(6.*a+cells*4.+t);
 vec3 color=hue*(hot*.26+fine*.27)*(.36+.35*arc+.73*cells);
 float u=diff*(29.+13.*cells)+cells*2.7;
 float loop=sin(u*2.3+2.*a-t)+.37*sin(5.*a+u*.88+t*1.52);
 float sparks=exp(-abs(loop)*5.5)*hot;
 color+=vec3(.86,.94,1.)*sparks*.75;
 // A tilted set of arcs peels away from the contact surface, then
 // converges again. The fluted lines describe a shell, not a velocity field.
 float rim=diff-(.162+.076*sin(2.*a+t)+.021*cos(5.*a-t))*lift;
 float fil=exp(-abs(rim)*23.);
 float ridge=exp(-abs(rim)/max(px*.72,.0008));
 float winding=cos(a*3.+t*.68-.42);
 float distance2=diff+(.057+.035*winding)*lift;
 float highlights=exp(-sq(distance2*87.))*.17+exp(-abs(distance2)/max(px,.001))*.40;
 float glow=.5+.5*cos(a*3.+t*.43);
 color+=mix(hue,reply,.73)*(.13*fil+.78*ridge)*(.04+glow*glow*glow)*smoothstep(.07,.28,rad);
 color+=hue*highlights*(.24+.36*(1.+winding));
 float wave=sin(a*9.-t*1.3+diff*62.+cells*1.8);
 color+=mix(hue,reply,.16+.15*wave)*(.046+.043*cos(12.*u+4.*wave))*bell*glow;
 float spark=pow(max(0.,cos(3.*a-t*.61+cells*.43)),128.);
 color+=(vec3(.51,.89,1.)+reply*.6)*spark*(.15*bell+.89*hot+.53*fine)*lift;
 return color*energy;
}
// The craft is rendered after this pass. Distort the radiance behind the
// hull using the projected field poles, so banking the camera also moves
// the regions of compression and expansion. This is an optical illustration.
float profile(float x){
 // x is nonnegative. At the junction the field radius shrinks to .05
 // and even the near corners can drive a sinh/cosh implementation of
 // tanh past float range. The result already rounds to one at ten.
 return (tanh(min(10.,7.5*(x+1.)))-tanh(min(10.,7.5*(x-1.))))*.5;
}
vec3 achromat(float x){
 vec3 ice=vec3(.21,.89,1.3);
 vec3 gold=vec3(1.38,.49,.14);
 return mix(gold,ice,smoothstep(-.49,.46,x));
}
// Twin layers of ionized gas near the nacelle apertures. Polarized light
// splits into thin blue and warm caustics along the field's winding.
vec3 collector(vec2 p,vec2 axis,float t,float amp,float pixel){
 vec2 right=vec2(-axis.y,axis.x);
 float h=dot(p,axis),l=dot(p,right);
 float fade=exp(-abs(h)*4.5)*(1.-smoothstep(.0,.13,h));
 float trail=(.018+.016*sin(h*12.+t*1.6))*h;
 float width=max(pixel,.001);
 float path=abs(l-trail);
 float core=exp(-path/(width+.014*abs(h)));
 float halo=exp(-path*38.)*(.46+.28*cos(h*21.+t*2.7));
 vec3 hue=mix(vec3(.26,.26,1.),vec3(.05,.87,1.2),.5+.45*cos(h*13.+1.8*t));
 return amp*fade*(hue*(core*.57+halo*.32)+vec3(.6,.81,1.1)*exp(-length(p)*38.));
}
// A moving caustic has a short bright head and a long, dissipating tail.
// Both ends of the phase wrap are dark, so a lane never flashes on reset.
float glider(float phase,float span){
 float s=(fract(phase)-.63)/span;
 return smoothstep(-1.,-.12,s)*(1.-smoothstep(-.04,.105,s))*(.12+.88*exp(-abs(s)*4.8));
}
// Light shed by the wall, measured from its projected forward pole.
// Sky objects keep their own positions. These rays exist only in the
// energized envelope. Analytic widths keep thin rays stable on a phone.
vec3 currents(vec2 ray,float count,float t,float back,float px,float warp){
 float radius=max(.0001,length(ray));
 float lane=(atan(ray.y,ray.x+.000001)/(2.*PI)+.5)*count;
 float seed=hash(vec2(floor(lane),count));
 float tag=fract(seed*17.27+.38);
 float width=2.*PI*radius/count;
 float gap=abs(fract(lane)-.5+.36*(tag-.5))*width;
 float core=.00044+.00065*tag*tag;
 float footprint=max(px*.66,core);
 float strand=exp(-gap/footprint)*core/footprint;
 float haze=exp(-gap/(.0036+px))*.102;
 float depth=.58*log(radius)+seed*4.7;
 float time=t*(.73+.54*tag);
 float span=.22+.24*seed;
 float wave=mix(glider(depth-time,span),glider(-depth-time,span),back);
 float weight=smoothstep(.04,.31,radius)*smoothstep(3.*px,8.*px,width);
 vec3 cool=mix(vec3(.06,.68,1.26),vec3(.25,.31,1.42),warp);
 vec3 tint=mix(cool,vec3(.73,.96,1.29),tag);
 tint=mix(tint,vec3(1.3,.46,.18),smoothstep(.88,.97,seed)*(.85-.37*warp));
 return tint*(strand+haze)*wave*weight*(.5+1.9*seed);
}
vec3 fieldSky(vec2 shape,bool crossed){
 bool live=cruising>.5;
 float surge=max(0.,cruising-1.);
 bool warp=prism>3.5;
 float warpAmount=warp?1.:0.;
 float t=fieldAxis.w;
 float px=1./shortSide;
 float energy=sphere.w;
 float load=live?energy:smoothstep(.018,.28,phase)*(1.-smoothstep(.655,.99,phase));
 float release=live?0.:smoothstep(.35,.551,phase);
 float echo=live?0.:smoothstep(.554,.96,phase);
 vec2 pole=fieldAxis.xy;
 vec2 axis=length(pole)>.01?normalize(pole):vec2(.975,.2222);
 vec2 normal=vec2(-axis.y,axis.x);
 vec2 center=sphere.xy;
 float extent=length(shape)*.58;
 float size=sphere.z;
 // At the junction the two skies meet on an expanding wavefront. It has
 // reached beyond every image corner before the simulation changes frame.
 if(!live){
  center=mix(center,vec2(.5),release);
  size=mix(size*(.82+.18*load),extent+.165,release*release);
  if(crossed)size=mix(.05,extent+.34,1.-sq(1.-echo));
 }
 vec2 p=(uv0-center)*shape;
 float axial=dot(p,axis);
 float lateral=dot(p,normal);
 float stretch=length(pole)*((warp?.28:.12)+.19*surge);
 vec2 path=axis*(axial/(1.+stretch))+normal*lateral;
 float r=length(path);
 vec2 dir=path/max(r,.000001);
 float a=atan(dir.y,dir.x+.0000001);
 float mu=dot(dir,pole);
 float v=dot(dir,normal);
 float x=r/size;
 float wall=profile(x);
 float shell=4.*wall*(1.-wall);
 float trace=abs(r-size);
 float ripple=smoke(dir*4.2+vec2(.19*t,-.35*t));
 float thin=smoke(dir*17.5+vec2(-.81*t,.46*t)+2.4*ripple);
 float atPole=mu*mu;
 float front=mu+.3*fieldAxis.z*cos(2.*a);
 float shear=(.5-ripple)*.011+sin(a*5.+t*.84)*.0012;
 float focused=smoothstep(.0,.22,x);
 float lens=load*focused;
 // Red/blue shifts on the trailing/leading edge of the moving wall.
 // Fade lensing near the frame boundary instead of stretching edge texels.
 vec2 inset=min(uv0,1.-uv0)*shape;
 float guard=smoothstep(.0,.074,min(inset.x,inset.y));
 vec2 bend=dir*((.046+.036*mu)*shell+.007*wall*x+shear*shell);
 bend+=pole*(.023*wall-.018*shell);
 bend+=normal*(.014*v*mu*shell);
 if(warp)bend=dir*(.045*wall*x+.033*shell)+pole*.035*wall;
 bend+=surge*shell*(.019*dir-.012*pole);
 vec2 shift=guard*lens*bend/shape;
 float split=(.003*wall+.029*shell)*lens*guard;
 // Bound chromatic separation in screen pixels during a sustained run.
 // A distant point stays a star even on a large Retina display.
 if(live)split=min(split,(.29*wall+1.24*shell)*px/max(.12,length(p)));
 vec3 bg;
 if(live||crossed){
  bg=chromatic(destination,center,uv0-shift,split);
 }else{
  vec3 start=chromatic(departure,center,uv0+shift,-split);
  vec2 farUV=vec2(.5)+(uv0-center)*(1.+(.52+.3*warpAmount)*load*(1.-release))-shift;
  vec3 end=chromatic(destination,vec2(.5),farUV,split);
  float opening=smoothstep(.212,.476,phase);
  float aperture=1.-smoothstep(-.04,.04,r-size*opening+.32*shear);
  bg=mix(start,end,aperture*smoothstep(.209,.321,phase));
 }
 vec3 glow=vec3(.0);
 if(!warp){
  float g=(r-size)+shear;
  float ray=sin(3.*a-.86*t+ripple*4.7);
  float line=exp(-abs(g)/max(.00115,.98*px));
  float flare=exp(-abs(g)/.014);
  float facet=.22+.53*sq(ray)+.82*atPole;
  float pool=exp(-sq((g+.012)*19.));
  float silk=cos(179.*g+thin*4.1+ripple*6.4+.84*t);
  float ring=exp(-abs(g-.024-.013*ray-.031*v)/max(.0012,1.28*px));
  float inner=exp(-abs(g+.056+.033*v+.027*sin(a*2.-t*.62))/max(1.22*px,.0011));
  float spot=pow(abs(clamp(dot(dir,axis),-1.,1.)),28.);
  vec3 tint=achromat(front);
  glow+=tint*(line*.84+flare*.27+pool*(.051+.047*silk))*facet;
  glow+=mix(tint,vec3(.98,.92,1.),.61)*(.31*line+.13*flare)*(.17+2.6*spot);
  glow+=mix(tint,vec3(.48,.35,1.),.38)*(ring*.47+inner*.23)*sq(ray);
  glow+=tint*exp(-trace*10.)*(.014+.072*atPole)*(.45+.82*thin);
  // A pair of shear lobes travels along the projected bow and stern.
  float knots=pow(max(0.,cos(5.*a+.66*t+2.2*ripple)),50.);
  glow+=vec3(.56,.94,1.1)*knots*(line+.24*pool)*.84;
  bg*=1.+load*shell*(.23*front-.14);
 }else{
  // Layered translucent contours with a swept, paired wake on the aft
  // side. The filaments belong to the field, never to the star catalogue.
  float psi=dot(dir,axis);
  float bow=1.-smoothstep(-.98,.46,psi);
  float depth=(r-size)/max(.21,size);
  float arcs=sin(3.*a+1.55*ripple+.62*t)+.64*cos(6.*a-.71*t);
  float b=depth+.048*arcs+.016*thin+.097*bow;
  float seam=exp(-abs(b)*size/max(.0014,1.1*px));
  float pulse=exp(-abs(b)*12.);
  float blue=exp(-abs(b-.059-.047*sin(4.*a-.7*t))*87.);
  float red=exp(-abs(b-.091-.061*sin(4.*a-.7*t))*150.);
  float fan=cos(63.*b+arcs*6.+4.7*thin+2.55*t);
  float wing=pow(1.-min(1.,abs(lateral)/max(.001,size)),3.);
  vec3 hue=mix(vec3(.25,.22,.98),vec3(.09,.8,1.42),.55+.45*cos(2.*a+.72*t));
  float radiant=.22+wing*1.18+bow*.34+sq(arcs)*.18;
  glow+=hue*(.76*seam+.22*pulse+.094*blue)*radiant;
  glow+=vec3(1.06,.22,.1)*red*pow(abs(arcs)*.6,3.);
  glow+=hue*shell*(.048+.036*fan)*(.32+bow+thin);
  glow+=vec3(.69,.85,1.23)*pulse*(.25+.75*wing)*(.55+.35*fan);
  if(cockpit<.5){
   glow+=collector((uv0-engines.xy)*shape,axis,t,.85,px);
   glow+=collector((uv0-engines.zw)*shape,axis,t+.77,.85,px);
  }
  bg*=1.-.18*load*wall;
 }
 if(surge>.001){
  float back=1.-smoothstep(-.82,-.15,fieldAxis.z);
  vec2 source=p-pole*size*.85;
  float outside=smoothstep(.53,1.24,x);
  vec3 streams=currents(source,86.,t*.74,back,px,warpAmount);
  streams+=currents(source,163.,t+.68,back,px,warpAmount)*surge*.83;
  // The travelling low-frequency contours run at fixed phase rates.
  // Changing the throttle mixes their energy without jumping in time.
  float phaseR=log(max(.25,x))*1.56;
  float curl=.031*sin(4.*a+1.2*t)+.019*sin(7.*a-.89*t);
  float bow=glider(phaseR-t*.85+curl,.44);
  float wake=glider(phaseR-1.42*t-.5*curl,.27);
  float lobes=.27+.73*sq(cos(2.*a+.38*t));
  vec3 contour=mix(achromat(front),vec3(.19,.53,1.26),warpAmount*.86);
  float attenuation=exp(-1.55*abs(x-1.05));
  glow+=surge*contour*lobes*attenuation*(.18*bow+.13*surge*wake+.043*shell);
  glow+=surge*streams*outside*(1.15+.36*guard);
 }
 vec3 radiance=bg+glow*load*focused*(.58+.42*guard);
 if(!live){
  // Spectral glint that masks the coordinate swap without a full-frame flash.
  float flash=exp(-sq((phase-.554)*18.5));
  vec3 star=warp?vec3(.46,.69,1.35):vec3(.46,1.09,1.28);
  float rays=exp(-abs(p.y)*118.)*exp(-abs(p.x)*2.1)+exp(-length(p)*17.)*1.8;
  radiance+=star*flash*(.12+1.34*rays+.33*exp(-length(p)*2.7));
 }
 return radiance+(hash(gl_FragCoord.xy)-.5)/320.;
}
void main(){
 vec2 shape=vec2(aspect,1.)/min(aspect,1.);
 bool crossed=phase>=.554;
 float grand=min(1.,prism);
 float amber=clamp(prism-1.,0.,1.);
 if(soften>.5){
   float k=smoothstep(.22,.554,phase);
   vec3 base=texture2D(destination,imageUV(uv0)).rgb;
   if(!crossed)base=mix(texture2D(departure,imageUV(uv0)).rgb,base,k);
   gl_FragColor=vec4(base+vec3(.044,.075,.097)*exp(-sq((phase-.554)*7.)),1.);
   return;
 }
 if(prism>2.5){
   vec3 sky=fieldSky(shape,crossed);
   #ifdef PERILUNE_NATIVE
   gl_FragColor=vec4(clamp(sky,0.,4.2),1.);
   #else
   gl_FragColor=vec4(clamp(sky,0.,1.),1.);
   #endif
   return;
 }
 // A hole in the sky grows in angular size. Rays near the throat sample
 // different world cameras on opposite sides. No radial star trails.
 vec2 center=vec2(.5)+vec2(.124*(1.-cockpit),.124-.055*cockpit)/shape*(1.-smoothstep(.31,.548,phase));
 vec2 p=(uv0-center)*shape;
 float r=length(p);
 vec2 dir=p/max(.0001,r);
 float angle=atan(p.y,p.x+.0000001);
 vec2 side=vec2(-dir.y,dir.x);
 float extent=length(shape)*.53;
 float grow=smoothstep(.025,.305,phase);
 float surge=smoothstep(.345,.552,phase);surge*=surge;
 float radius=mix(.018+.242*grow+.093*smoothstep(.228,.43,phase),extent+.26,surge);
 if(crossed)radius=extent+.26;
 float sec=phase*3.45;
 float energy=smoothstep(.0,.154,phase)*(1.-smoothstep(.504,.575,phase));
 float pressure=smoke(dir*5.7+vec2(sec*1.3,-sec*2.9));
 float lens=smoke(dir*16.8+vec2(sec*1.8,-sec*5.3)+4.3*pressure);
 float fold=(pressure-.53)*.027+(lens-.5)*.010;
 float difference=r-radius+fold*energy;
 float d=abs(difference);
 float width=max(1.28/shortSide,.00117);
 float micro=smoothstep(360.,1070.,shortSide);
 float caustic=exp(-d*28.);
 float refraction=exp(-d*10.)*energy;
 float k=1.-smoothstep(-2.*width,width,difference);
 vec2 offset=dir*(.054+.029*lens)*pow(max(.0,refraction),.78)*(1.-surge*.72);
 offset+=side*(.018*refraction*(pressure-.33));
 vec3 base;
 if(!crossed){
  float magnification=1.+(.105+grand*.48)*grow*(1.-smoothstep(.33,.55,phase));
  vec2 portalUV=.5+(uv0-center)*magnification+offset/shape;
  vec3 through=chromatic(destination,vec2(.5),portalUV,.032*refraction);
  vec3 from=chromatic(departure,center,uv0-offset/shape,.035*refraction);
  base=mix(from,through,k*grow);
  // Fine plasma strands follow a rippling boundary layer. The turbulent
  // field is sampled on a circle to avoid an angular seam.
  vec2 coord=dir*(9.+difference*26.)+vec2(sec*2.,-sec*1.6);
  float foam=smoke(coord+vec2(pressure*4.,difference*57.));
  float broad=smoke(coord*2.9+vec2(lens*6.,difference*91.));
  float thread=mix(broad,smoke(coord*(5.+micro*5.)+vec2(foam*7.,difference*(198.+micro*218.))),.5+.5*micro);
  float ridges=pow(abs(sin((difference+.015*(foam-.5))*mix(121.,210.,micro)+lens*3.6)),4.);
  float veil=smoothstep(.29,.83,foam*.58+broad*.34+thread*.2);
  float fringe=exp(-d*21.)*(.25+1.93*veil*veil)*(.41+.62*ridges);
  float fire=exp(-abs(difference-.016*(foam-.4))*88.)*(.16+1.47*broad*broad);
  float shapeA=pressure+.19*sin(3.*angle+sec*.9)+.21*side.y;
  vec3 tone=mix(vec3(.26,.22,.93),vec3(.099,.765,1.18),smoothstep(.13,.75,shapeA));
  vec3 heat=mix(tone,vec3(1.,.44,.20),smoothstep(.79,.99,shapeA));
  heat=mix(heat,mix(vec3(1.,.4,.15),vec3(1.,.85,.40),smoothstep(.14,.83,shapeA)),amber);
  float cut=exp(-d/(width*1.05));
  float outer=exp(-abs(difference-.017*pressure)*271.);
  float inner=exp(-abs(difference+.023*foam)*302.);
  float speck=pow(value(dir*104.+vec2(difference*226.,sec*9.)),10.);
  float arc=pow(value(dir*61.+vec2(sec*.51,0.)),4.)*exp(-d*13.);
  vec3 electric=heat*(.16*refraction+.46*fringe+fire+outer*.64+inner*.48+speck*caustic*3.2+arc*.16);
  electric+=vec3(.84,.99,1.)*(cut*1.72+.12*refraction+.53*fire);
  base*=1.-.32*refraction;
  base+=energy*electric;
  if(prism>.5&&d<.48){
   base+=membrane(radius,difference,angle,dir,sec,width,energy,amber)*(1.-smoothstep(.40,.48,d));
   float spark=exp(-abs(p.y)*155.)*exp(-abs(p.x)*2.65)*energy*grow;
   base+=mix(vec3(.07,.30,.56),vec3(.69,.31,.06),amber)*spark*.62;
  }
 }else{
  float echo=(phase-.554)/.446;
  float comoving=-.12+extent*1.35*(1.-pow(1.-echo,2.1));
  float wake=exp(-sq((r-comoving)*8.));
  vec2 curve=dir*(.034*wake+.048)*(1.-smoothstep(0.,.77,echo));
  base=chromatic(destination,vec2(.5),uv0+curve/shape,(.062*wake+.018)*(1.-echo));
  base+=mix(vec3(.031,.153,.235),vec3(.22,.105,.032),amber)*wake*(1.-echo);
  if(prism>.5){
   float crinkle=.039*sin(3.*angle+sec*.74)+.014*sin(7.*angle-sec*1.72);
   float path=r-comoving+crinkle;
   float halo=exp(-abs(path)*27.)*.175+exp(-abs(path)*228.)*.091;
   float trace=exp(-abs(path+.067+.043*cos(3.*angle-sec))*49.)*.138;
   float glow=.38+.61*sq(cos(angle*2.+sec*.29));
   base+=mix(vec3(.23,.72,1.),vec3(1.,.48,.21),amber)*(halo+trace)*glow*(1.-echo);
  }
 }
 // Short, diffuse overlap at the join covers the coordinate handoff.
 float sheet=exp(-sq((phase-.551)*15.7));
 vec3 tint=vec3(.285,.53,.66)*(1.-smoothstep(.535,.72,phase));
 base=mix(base,mix(vec3(.78,.93,1.),vec3(1.,.84,.65),amber),sheet*.62);
 base+=tint*sheet*(.58-r*.32);
 base+=(hash(gl_FragCoord.xy)-.5)/256.;
 // Preserve highlight radiance for the native scatter pyramid.
 #ifdef PERILUNE_NATIVE
 gl_FragColor=vec4(clamp(base,0.,1.+grand*1.65),1.);
 #else
 gl_FragColor=vec4(clamp(base,0.,1.),1.);
 #endif
}

