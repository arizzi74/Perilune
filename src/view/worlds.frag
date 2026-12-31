// The shared spherical projection, light cones, coordinate transforms and
// noise live in the header of planet.frag. Surface colors below are sRGB.
uniform vec4 geology;
uniform vec4 coastParams;
uniform int climate;
uniform bool cartography;
uniform sampler2D venusClouds;
uniform sampler2D basins;
uniform float weatherTime;
uniform float airTop;
#if ROCK_MESH == 1
varying vec3 vLocal,vNormal;
#endif
// An orthogonal change of axes between octaves breaks up lattice patterns.
const mat3 turn=mat3(.00,.8,.60,-.8,.36,-.48,-.60,-.48,.64);
float field(vec3 p){
 float value=.52*noise3(p);
 p=turn*p*2.08; value+=.26*noise3(p);
 p=turn*p*2.07; value+=.132*noise3(p);
 p=turn*p*2.11; value+=.066*noise3(p);
 if(detail)value+=.035*noise3(turn*p*2.02);
 return value;
}
vec3 spinY(vec3 n,float a){
 float c=cos(a),s=sin(a);
 return vec3(c*n.x-s*n.z,n.y,s*n.x+c*n.z);
}
vec3 skyColor(){
 if(climate==1)return vec3(.91,.646,.494);
 if(climate==2)return vec3(1.,.733,.376);
 if(climate==3)return vec3(.902,.576,.251);
 if(climate==4)return vec3(.573,.671,.843);
 if(climate==5)return vec3(.565,.71,.835);
 return vec3(.44,.67,.91);
}
float scaleH(){
 if(climate==1)return 10800.;
 if(climate==2)return 11900.;
 if(climate==3)return 34300.;
 if(climate==4||climate==5)return 16200.;
 return 8500.;
}
float referenceHeight(){
 return climate==2?57500.:climate==3?81000.:0.;
}
vec3 tradewinds(vec3 n,float speed){
 float pole=n.y;
 // Keep the bulk wind moving throughout a transfer. Differential flow
 // stretches a cloud field for a finite lifetime. It then relaxes and
 // renews, never winding one texture around the planet for years.
 float jet=.21*cos(pole*14.),band=.1*cos(pole*23.);
 float v=speed*(.69+jet+band);
 float phase=weatherTime*v/max(radius,1.);
 float travel=weatherTime*speed/max(radius,1.);
 if(abs(travel)>1.){
  // Value and derivative match the initial advection at one radian.
  // The resulting zonal speed stays between .38 and 1 times speed.
  float relative=sign(travel)*(1.+sin((abs(travel)-1.)*1.6)/1.6);
  phase=.69*travel+relative*(jet+band);
 }
 vec3 p=spinY(n,phase);
 float shear=field(p*4.2+geology.x+1.6*vec3(sin(phase),.3,cos(phase)));
 float angle=(shear-.51)*.18;
 return spinY(p,angle)+vec3(0.,angle*.32,0.);
}
float cloudField(vec3 p){
 float a=field(p*5.2+geology.x);
 vec3 q=p*(21.+geology.z*3.)+1.29*a;
 float b=field(q);
 float f=.48*a+.32*b+.20*field(p*80.+b*2.);
 if(detail){
  f+=.108*(field(p*330.+b*1.6)-.48);
  f+=.073*(field(p*1200.+a)-.49);
 }
 return f;
}
// Triplanar crater relief on uncharted bodies. Store tangent gradients
// in red and green, so the terminator follows the actual light direction.
vec4 grooves(vec3 n,vec3 p){
 vec3 w=n*n;w*=w;w=w/max(.001,w.x+w.y+w.z);
 vec3 x=texture2D(basins,p.yz).rgb;
 vec3 y=texture2D(basins,p.zx).rgb;
 vec3 z=texture2D(basins,p.xy).rgb;
 vec3 grad=vec3(0.,x.rg-.5)*w.x+vec3(y.g-.5,0.,y.r-.5)*w.y+vec3(z.rg-.5,0.)*w.z;
 return vec4(grad-n*dot(n,grad),dot(w,vec3(x.b,y.b,z.b)));
}
// Terrain and landing contact use the same field in sim/climates.ts.
vec2 coastline(vec3 n){
 float seed=geology.x;
 float a=noise3(3.13*n+vec3(seed,0.,0.));
 float b=noise3(7.21*n.yzx+vec3(0.,seed,1.86*a));
 float h=.55*a+.257*b+.125*noise3(18.9*n.zxy+vec3(2.*b,0.,seed))
  +.053*noise3(52.*n+vec3(seed,0.,4.*b))+.015*noise3(224.*n.xzy+vec3(seed,0.,0.));
 float warmth=.74*dot(n.xz,coastParams.xy)+.26*(1.-abs(n.y));
 return vec2(h-coastParams.z,geology.z-warmth+.31*(b-.5));
}
vec3 groundColor(vec3 p,vec3 n,vec3 view,float mu,float lightFraction,vec2 uv,float distanceToGround){
 vec3 color=vec3(0.),emission=vec3(0.),glint=vec3(0.);
 vec3 texTint=pow(tint,vec3(.4545));
 vec3 base=normalize(p),q=base+vec3(3.17,6.45,17.1)*geology.x;
 vec3 slope=vec3(0.);
 vec4 plate=cartography?readMap(albedo,uv):vec4(0.);
 float terrain=field(q*4.71);
 float rock=field(q*39.+terrain*2.3);
 vec4 crater=grooves(n,base*vec3(.71,.91,.68)+geology.x);
 if(detail){
  vec4 small=grooves(n,base*6.3+geology.x);
  crater.xyz+=.52*small.xyz;crater.w+=.35*(small.w-.62);
 }
 float high=.166*(terrain-.51)+.116*(rock-.5)+.195*(crater.w-.63);
 float bright=geology.y;
 vec3 unseen=texTint*(.649+high*2.1);
 // A quiet fallback at the unmapped caps of flyby mosaics.
 if(climate==4)unseen=vec3(.615,.513,.47)+high*.59;
 if(climate==5)unseen=vec3(.51,.523,.464)+high*.77;
 vec3 measured=plate.rgb*bright;
 if(climate==0)measured*=mix(texTint,vec3(1.),.66);
 if(climate==1)measured=mix(measured,vec3(.85,.51,.28)*dot(measured,vec3(.72,.49,.20)),.23);
 if(climate==2)measured=measured*vec3(.92,.74,.55);
 if(climate==3)measured=vec3(.87,.61,.29)*(.13+.74*plate.r);
 color=mix(unseen,measured,plate.a);
 slope=crater.xyz*mix(1.19,.095,plate.a);
 if(geology.y>1.3&&plate.a<.5){
  float fault=abs(field(q*8.+terrain)-.53);
  color+=vec3(.119,.132,.151)*smoothstep(.0,.012,fault)-vec3(.065);
 }
 if(detail){
  float grit=field(q*452.+terrain);
  float nearBlend=1.-smoothstep(.027,.37,distanceToGround);
  color+=vec3(.075*(grit-.5)+nearBlend*.093*(field(q*3900.+rock)-.5));
  if(nearBlend>.04)slope+=.56*grooves(n,base*96.+geology.x).xyz*nearBlend;
 }
 vec3 lamp=vec3(1.);
 if(geology.w>0.)lamp=vec3(1.,.87,.792);
 if(climate==7){
  vec2 shore=coastline(base);
  float land=smoothstep(-.002,.003,shore.x);
  float freeze=smoothstep(-.036,.016,shore.y);
  float dry=1.-smoothstep(.373,.555,coastParams.z);
  vec3 ocean=mix(vec3(.012,.053,.122),vec3(.014,.126,.177),sat(geology.z));
  float shelf=smoothstep(-.046,.003,shore.x);
  ocean=mix(ocean,vec3(.071,.475,.526),shelf*.67);
  vec3 plains=mix(vec3(.112,.166,.136),vec3(.491,.391,.283),sat(.22+shore.x*2.7+.61*(terrain-.46)));
  plains=mix(plains,vec3(.67,.415,.213)+.24*(rock-.5),dry*.85);
  plains+=vec3(.202,.142,.089)*(rock-.54)+.095*(crater.w-.58);
  plains=mix(vec3(.725,.618,.453),plains,smoothstep(.0,.012,shore.x));
  vec3 ice=vec3(.773,.864,.921)+vec3(high)+.235*(rock-.47);
  ice=mix(vec3(.301,.537,.622),ice,smoothstep(-.022,.032,shore.y));
  color=mix(mix(ocean,plains,land),ice,freeze);
  slope*=.25*max(land,freeze);
  vec3 h=normalize(light+view);
  glint=(1.-land)*(1.-freeze)*pow(max(0.,dot(n,h)),175.)*vec3(.79,.65,.41);
 }
 if(climate==6){
  // Illustrative 55 Cancri e lava seas and cooling crust.
  float sea=.68*terrain+.32*rock-.19*max(0.,mu);
  float fissure=.55*field(q*14.+1.8*terrain)+.45*field(q*52.+rock);
  float lines=1.-smoothstep(.001,.018,abs(fissure-.48));
  float lava=sat(1.-smoothstep(.198,.482,sea)+.29*lines);
  vec3 hot=mix(vec3(.74,.055,.003),vec3(1.23,.76,.176),pow(lava,2.4));
  emission=hot*lava*(.42+.76*smoothstep(-.32,.68,mu));
  color=vec3(.165,.102,.069)+high*.65;
  slope*=.43;
 }
 vec3 normal=normalize(n-slope);
 float shade=max(0.,dot(normal,light));
 float absorb=smoothstep(-.067,.095,mu);
 float visible=max(.04,dot(n,view));
 float moonlight=.61*sqrt(shade)+.46*shade/max(.19,visible+shade);
 float contrast=(.045+.955*absorb*moonlight*lightFraction);
 vec3 lit=max(vec3(0.),color)*(lamp*contrast+vec3(.008,.015,.029));
 float dawn=smoothstep(-.13,.14,dot(n,dawnLight))*sqrt(sat(dot(normal,dawnLight)*.94+.06));
 lit+=max(vec3(0.),color)*dawnColor*dawn;
 return lit+emission+glint*lightFraction+artificial*.042*color;
}
vec3 windsAndHaze(vec3 rd,vec3 p,vec3 n,vec2 uv,float distanceToGround,float mu,float lightFraction){
 float h=scaleH(),ref=referenceHeight();
 vec3 gold=skyColor();
 float day=smoothstep(-.19,.25,mu)*lightFraction;
 float facing=sat(-dot(rd,n));
 float path=1./max(.038,facing);
 float scale=climate==4||climate==5?.0049:climate==1?.058:climate==7?.121:.855;
 float opacity=1.-exp(-scale*path*sat(distanceToGround*radius/(h*path+.1)));
 vec3 rim=mix(gold,vec3(.69,.759,.92),climate==3?.36:climate==7?.27:.08);
 vec3 lightColor=rim*(.053+.922*pow(max(0.,mu),.46)+.085*day);
 return mix(groundColor(p,n,-rd,mu,lightFraction,uv,distanceToGround),lightColor,opacity);
}
vec4 clouds(vec3 point,float mu,float sun,float thickness){
 float phase=fract(weatherTime/36000.);
 vec3 n=normalize(point);
 float speed=climate==2?-102.:climate==3?87.:climate==1?34.:44.;
 vec3 drift=tradewinds(n,speed);
 float layer=cloudField(drift);
 vec3 col=vec3(.90,.91,.94);
 float alpha=0.;
 if(climate==2){
  vec3 plate=readMap(venusClouds,uvmap(normalize(drift))).rgb;
  float luminance=(plate.g-.68)*1.27+.79;
  col=mix(plate,vec3(1.,.876,.65)*luminance,.63)+.28*(layer-.51);
  alpha=.995;
 }else if(climate==3){
  float latitude=abs(n.y);
  float veil=cloudField(tradewinds(n,36.)*1.6);
  col=mix(vec3(.92,.552,.207),vec3(.984,.773,.404),.58*layer+.26*latitude);
  col+=.158*(veil-.48)+.018*cos(n.y*24.+layer);
  col=mix(col,vec3(.50,.616,.715),smoothstep(.72,1.,latitude)*.49);
  alpha=.85+.14*layer;
 }else if(climate==1){
  float jet=pow(abs(n.y),3.);
  alpha=.4*smoothstep(.525,.688,layer+.072*jet);
  float dust=smoothstep(.58,.725,cloudField(tradewinds(n*1.11,-16.)));
  col=mix(col,vec3(.887,.578,.311),dust);
  alpha+=dust*.19;
 }else{
  float cirrus=cloudField(tradewinds(n*1.34,92.));
  float veil=coastParams.w+.064*pow(max(0.,mu),7.);
  alpha=sat(.97*smoothstep(.468,.648,layer+veil)+.36*smoothstep(.56,.672,cirrus+veil));
  col=mix(vec3(.69,.684,.699),vec3(.994,.958,.943),smoothstep(.41,.72,layer));
 }
 float day=smoothstep(-.122,.125,mu);
 vec3 radiance=col*(.028+sun*day*(.248+.77*sqrt(sat(mu))));
 radiance+=vec3(.31,.095,.044)*(1.-smoothstep(.01,.162,abs(mu)))*sun;
 return vec4(radiance,alpha*thickness);
}
// A narrow transmission window over the real photosphere below this
// layer. Work with chords, retaining precision for small distant stars
// and the shift of the apparent stellar position across a planet.
float diskWindow(vec3 rd,vec3 source,vec2 size,float pixel){
 if(size.x<=0.)return 0.;
 vec3 toStar=source-eye*size.y;
 if(dot(rd,toStar)<=0.)return 0.;
 float edge=max(size.x*.042,pixel*.77);
 return 1.-smoothstep(max(0.,size.x-edge*.4),size.x+edge,length(cross(rd,toStar)));
}
void main(){
 vec3 ray=normalize(vRay);
 clipStars(ray);
 vec3 rd=modelSpace(ray);
 #if ROCK_MESH == 1
 vec3 n=normalize(vNormal);
 float eclipse=illumination(vLocal);
 vec3 col=groundColor(vLocal,n,-rd,dot(n,light),eclipse,uvmap(normalize(vLocal)),length(vLocal-eye));
 gl_FragColor=vec4(clamp(col*exposure,0.,1.),1.);
 #else
 float pixel=climate==7?max(length(dFdx(rd)),length(dFdy(rd))):0.;
 vec3 dir=rd*vec3(1.,flatten,1.);
 float q=dot(eye,dir),a=dot(dir,dir);
 vec3 angular=vec3(0.);
 float disc=q*q-a*c;
 if(c>1.){
  angular=(moment*vec3(vScreen,1.))/length(vRay);
  disc=a-dot(angular,angular);
 }
 bool air=airTop>0.;
 bool hit=disc>=0.&&q<0.&&c>=0.;
 float closest=sqrt(max(0.,q<0.?1.-disc/a:c+1.));
 float limb=max(0.,(closest-1.)*radius);
 float ref=referenceHeight(),h=scaleH();
 float skyTop=air?min(airTop,ref+8.*h):0.;
 if(!hit&&(!air||limb>skyTop))discard;
 float d=hit?c/(-q+sqrt(max(0.,disc))):max(0.,-q/a);
 vec3 p=(c>1.&&q<0.)?(cross(dir,angular)-sqrt(max(0.,disc))*dir)/a:eye+d*dir;
 vec3 n=normalize(p*vec3(1.,flatten,1.));
 float mu=dot(n,light);
 float solar=illumination(p*vec3(1.,1./flatten,1.));
 vec2 uv=uvmap(normalize(p));
 vec3 col=vec3(0.);
 float alpha=hit?1.:0.;
 if(hit){
  col=air?windsAndHaze(rd,p,n,uv,d,mu,solar):groundColor(p,n,-rd,mu,solar,uv,d);
 }
 if(air){
  float clearSky=1.;
  float sun=solar*smoothstep(-.23,.23,mu);
  vec3 haze=skyColor();
  vec3 rim=climate==3?vec3(.327,.663,1.):climate==2?vec3(1.,.873,.665):climate==1?vec3(.704,.709,.936):vec3(.196,.526,1.);
  float limbScale=climate==4||climate==5?.30:climate==1?1.38:climate==7?4.5:6.4;
  if(!hit){
   float level=max(0.,limb-ref)/h;
   alpha=(1.-exp(-limbScale*exp(-level)))*(.3+.70*sun)*(1.-smoothstep(6.6,8.,level));
   col=mix(haze,rim,smoothstep(.1,2.4,level));
   col*=.08+.96*sun;
   col+=vec3(.73,.172,.028)*(1.-smoothstep(.038,.17,abs(mu+.027)))*exp(-level*.58);
   if(q>0.)alpha*=1.-smoothstep(0.,skyTop,altitude);
  }
  if(climate!=4&&climate!=5){
   float roof=climate==1?23400.:climate==2?67100.:climate==3?84000.:8800.;
   float shell=1.+roof/radius;
   float gap=disc+a*(shell*shell-1.);
   if(gap>0.){
    bool under=altitude<roof;
    float side=under?1.:-1.;
    float t=(-q+side*sqrt(gap))/a;
    if(t>0.&&(!hit||t<d)){
     vec3 cp=c>1.?(cross(dir,angular)+side*sqrt(gap)*dir)/a:eye+t*dir;
     vec3 cn=normalize(cp);
     float transition=smoothstep(0.,climate==3?26000.:climate==2?9200.:2200.,abs(altitude-roof));
     vec4 cover=clouds(cp,dot(cn,light),solar,transition*smoothstep(0.,.0004,gap));
     clearSky=1.-cover.a;
     float combined=alpha+(1.-alpha)*cover.a;
     col=mix(col,cover.rgb,cover.a/max(.001,combined));
     alpha=combined;
    }
   }
  }
  if(altitude<skyTop){
   // Fade into a diffuse lower sky and extinct distant terrain along the
   // horizon. Retain the stars above genuinely thin nitrogen exospheres.
   vec3 zenith=normalize(eye);
   float lift=dot(zenith,rd),day=dot(zenith,light);
   float sunHeight=smoothstep(-.114,.35,day)*solar;
   bool trace=climate==4||climate==5;
   float amount=trace?.118:climate==1?.818:climate==2||climate==3?1.:.997;
   float below=amount*(1.-smoothstep(ref-.15*h,ref+3.51*h,altitude));
   float overcast=climate==2||climate==3?1.:0.;
   float horizon=exp(-max(0.,lift)*3.3);
   vec3 upColor=climate==1?vec3(.75,.45,.278):climate==2?vec3(.809,.47,.128):climate==3?vec3(.591,.303,.098):vec3(.128,.338,.615);
   vec3 lightSky=mix(upColor,haze,horizon);
   float halo=pow(sat(dot(rd,light)),35.);
   lightSky+=halo*(climate==1?vec3(.11,.346,.68):vec3(.43,.299,.13))*(1.-.84*overcast);
   lightSky*=.073+.96*sunHeight;
   if(climate==7){
    float dusk=smoothstep(-.17,-.033,day)*(1.-smoothstep(.049,.26,day));
    lightSky+=vec3(.375,.114,.019)*dusk*horizon*(.28+.72*halo)*solar;
    // At low elevations, forward scattering is concentrated around
    // each star rather than the flux-weighted midpoint of a binary.
    float glow=1./(1.+15300.*(1.-sat(dot(rd,shadowSun.xyz))));
    if(shadowSun.w>0.){
     float other=1./(1.+15300.*(1.-sat(dot(rd,shadowPartner))));
     glow=mix(glow,other,shadowSun.w);
    }
    lightSky+=vec3(.497,.281,.107)*glow*dusk*solar*(.36+.64*clearSky);
   }
   float local=(1.-smoothstep(0.,skyTop,altitude))*(1.-overcast);
   if(!hit){
    float thin=trace?.15:1.;
    float skyMix=sat((.89+.10*overcast)*below+.15*local*horizon)*thin;
    if(climate==7)skyMix*=.48+.52*clearSky;
    col=mix(col,lightSky,skyMix);
    alpha=mix(alpha,1.,sat(below*(1.+horizon*.54)));
    if(climate==7&&clearSky>.001){
     float disk=diskWindow(rd,shadowSun.xyz,shadowSource.xy,pixel);
     disk=max(disk,diskWindow(rd,shadowPartner,shadowSource.zw,pixel));
     if(disk>0.){
      // Approximate the slant column of an exponential atmosphere.
      // A horizontal ray starts with half a tangent column. Looking
      // down from altitude adds the far side of the same column.
      float k=2.*h/(PI*radius);
      float depth=exp(-max(0.,altitude)/h)*inversesqrt(lift*lift+k);
      if(lift<0.)depth=2.*exp(-limb/h)*inversesqrt(k)-depth;
      float through=disk*clearSky*local*exp(-.047*max(0.,depth));
      // Both layers use display colors. Preserve part of the warm
      // foreground radiance as the stellar layer shows through.
      alpha*=1.-through;
      col/=1.-.64*through;
     }
    }
   }else{
    float fog=1.-exp(-d*radius/(h*mix(7.,.92,overcast)));
    col=mix(col,lightSky,fog*below);
   }
  }
 }
 col*=exposure;
 col+=(hash(gl_FragCoord.xy)-.5)/256.;
 gl_FragColor=vec4(clamp(col,0.,1.),alpha);
 #endif
}
