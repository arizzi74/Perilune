varying vec3 vRay;
uniform sampler2D galaxyNoise;
uniform mat3 galaxyBasis;
uniform vec3 galaxyEye;
uniform vec3 galaxyDirection;
uniform vec3 galaxyTint;
uniform vec4 galaxyShape;
uniform vec4 galaxyOptics;
uniform float galaxySeed;
uniform float galaxyAngular;
uniform float galaxyInterior;

const vec3 OLD=vec3(1.,.738,.472);
const vec3 YOUNG=vec3(.374,.578,1.);
const vec3 ION=vec3(1.,.127,.329);
const vec3 EXTINCTION=vec3(.73,1.02,1.46);
const vec2 COMPANION=vec2(-.815,.538);
const vec2 TIDE=vec2(-.835,.551);
float squared(float x){return x*x;}
float gaussian(float x){return exp(-x*x);}
float softCap(float x){return .5*x*inversesqrt(1.+x*x);}

vec4 grain(vec2 p,float scale,float width){
 float mip=max(0.,log2(max(.001,width*scale)));
 return textureLod(galaxyNoise,(p*scale+.5)/256.,mip);
}
float nursery(vec2 p,float width,float clouds,float veils){
 float r=length(p);
 float shell=gaussian((r-width*(.78+.34*clouds))/(width*.24));
 float core=gaussian(r/(width*.32));
 return (.20+.98*veils)*(.31*shell+.17*core)*gaussian(r/(width*1.73));
}
float association(vec2 p,float width){
 vec2 local=p*162.;
 vec2 cell=floor(local);
 vec4 data=textureLod(galaxyNoise,(cell+.5)/256.,0.);
 if(data.a<.933)return 0.;
 vec2 q=fract(local)-(.5+.47*(data.gb-.5));
 float spread=.073+.057*data.r;
 float extent=length(vec2(spread,width*100.));
 return exp(-dot(q,q)/(extent*extent))*squared(spread/extent)*smoothstep(.933,.999,data.a);
}

// The vertical disk profile has a closed form column integral. Crossing
// a dust sheet thinner than one marching step still yields the right depth.
float column(float y,float dy,float height){
 float a=y/height,b=dy/height;
 if(abs(b)<.04)return .5*pow(1.+a*a,-1.5)/height;
 return (softCap(a+.5*b)-softCap(a-.5*b))/dy;
}
float diskWarp(vec2 p,float r){
 return .036*max(0.,r-.39)*sin(2.4*p.x+4.3*p.y+galaxyShape.w);
}

// The barred spiral, M31's eccentric ring, M33's broken arms and the
// interacting M51 pair all have different stellar distribution fields.
vec4 spiral(vec2 p,float r,float width,int profile){
 vec2 seed=vec2(galaxySeed*79.17,galaxySeed*53.89);
 vec4 large=grain(p+seed,9.23,width);
 vec4 mid=grain(p+seed*.61+(large.gb-.5)*.064,28.5,width);
 vec2 q=vec2(.765*p.x+.644*p.y,-.644*p.x+.765*p.y);
 vec4 small=grain(q+seed*.31+(mid.gb-.5)*.074,91.,width);
 vec4 fine=grain(q-seed*.43+(small.ba-.5)*.011,301.,width);
 float angle=atan(p.y,p.x);
 float phase=galaxyShape.y*(angle+galaxyShape.z*log(r+.124))+galaxyShape.w;
 phase+=1.29*(large.r-.5)+.57*sin(3.*angle+.7)+.46*sin(angle-4.*r);
 if(profile==2)phase+=.91*sin(2.*angle-4.9*r)+.69*sin(7.*r+2.*angle);
 float wave=.5+.5*cos(phase);
 float armDrift=phase-galaxyShape.y*angle;
 float companionWave=.5+.5*cos(phase*2.-.74)*cos(2.*angle+armDrift*.5+.71);
 float arms=pow(wave,3.8)*(.36+.83*large.g)+.24*pow(companionWave,4.7);
 if(profile==2){
  float spur=.5+.5*cos(2.*angle+armDrift*.674-2.8*r+.98*large.b);
  arms=arms*(.17+.95*smoothstep(.17,.79,large.g))+.37*pow(spur,5.1)*(.29+.92*large.b);
 }
 float lane=pow(.5+.5*cos(phase+.62+.28*mid.r),6.2);
 float outer=1.-smoothstep(.76+.15*large.a,1.10+.11*large.g,r);
 float inner=smoothstep(.096,.255,r);
 float broad=exp(-r*3.35);
 float old=broad*(.29+(.46+.40*mid.g)*arms*inner);
 float young=outer*inner*exp(-r*1.52)*(.045+.68*arms)*(.24+.87*mid.r);
 float dust=(.12+.92*lane)*inner*exp(-r*2.35);
 float starFormation=young*(.49+.87*small.g);

 if(profile==0){
  float barAngle=galaxyShape.w-.82;
  float c=cos(barAngle),s=sin(barAngle);
  vec2 bar=vec2(p.x*c-p.y*s,p.x*s+p.y*c);
  float barRadius=length(bar/vec2(.258,.055));
  float spindle=exp(-pow(barRadius,1.6));
  old+=spindle*(.29+.54*large.r);
  float feeder=gaussian((abs(bar.y)-.07*abs(bar.x))/.018)*smoothstep(.045,.19,abs(bar.x))*exp(-squared(bar.x/.29));
  dust+=.23*feeder;
 }else if(profile==1){
  float offsetRing=length(p-vec2(-.041,.033));
  float arc=.74+.24*sin(angle+4.38*r)+.19*cos(2.*angle-.61);
  float bulgedRing=.435+.016*cos(angle)+.013*cos(2.*angle+.42)+.045*(large.a-.5);
  float ring=gaussian((offsetRing-bulgedRing)/(.054+.029*large.b));
  float thread=offsetRing-bulgedRing-.050-.019*(mid.r-.5)-.013*sin(angle*8.);
  thread+=galaxyOptics.w*(.013*(small.g-.5)+.004*(fine.r-.5));
  float laneA=gaussian(thread/(.014+.021*mid.a));
  float laneB=gaussian((offsetRing-bulgedRing+.087-.028*(small.g-.5))/.018);
  float fringe=gaussian((thread-.035-.012*(small.b-.5))/.011)*(.43+.61*large.a);
  old*=1.09+.38*arc;
  old+=.075*ring*arc;
  young=young*.63+.240*ring*(.29+1.05*mid.b)*(.51+.42*wave)*arc;
  dust+=(.68*laneA+.53*laneB+.29*fringe)*(1.+galaxyOptics.w*.85*(small.r-.5));
  starFormation+=.16*ring*(.32+.82*arms)*arc;
 }else if(profile==2){
  old*=.60;
  young*=1.32;
  starFormation*=1.8;
  float giant=gaussian(length(p-vec2(.194,.326))/.046);
  float knot=gaussian(length(p-vec2(-.286,-.31))/.061);
  starFormation+=(.57*giant+.19*knot)*(.47+1.6*small.r);
 }else if(profile==5){
  old*=.86;
  young*=1.32;
  vec2 across=vec2(-TIDE.y,TIDE.x);
  float along=dot(p,TIDE),crossing=dot(p,across);
  float arc=.78*(along-.48)*(.98-along)+.037*(large.g-.5);
  float bridge=smoothstep(.43,.64,along)*(1.-smoothstep(.89,1.09,along));
  float ribbon=gaussian((crossing-arc)/(.050+.022*large.b));
  float filament=gaussian((crossing-arc+.040+.023*(mid.g-.5))/.023);
  old+=.22*bridge*ribbon*(.56+.73*small.b);
  young+=.22*bridge*ribbon*(.27+small.r);
  dust+=.40*bridge*filament;
  starFormation+=.22*bridge*ribbon;
 }
 // Dust is more intermittent than starlight. Split the clouds in the
 // shearing direction to expose dense lanes and thin branching filaments.
 float knot=mid.a*.41+small.r*.38+fine.g*.21;
 float web=1.-smoothstep(.053,.21,abs(small.a-.53+.39*(fine.r-.5)));
 float grainy=.31+.76*small.b+.39*fine.a;
 dust*=outer*grainy*(.36+1.19*smoothstep(.32,.68,knot)+.52*web);
 old*=outer*(.83+.24*mid.g+.13*small.b);
 young*=outer*(.54+.71*small.b+.53*smoothstep(.61,.86,.54*fine.g+.58*small.g));
 float filaments=squared(web)*squared(.43+.83*fine.b);
 float ion=starFormation*outer*smoothstep(.57,.84,.24*mid.b+.50*small.g+.33*fine.r);
 ion*=(.21+filaments*1.30)*(profile==1?.58:1.);
 // The optical footprint controls the grain scale. A close telescope
 // resolves finer extinction strands and bright associations within a cloud.
 float resolved=(1.-smoothstep(.00054,.00173,width))*galaxyOptics.w;
 if(resolved>0.){
  vec4 filament=grain(q+seed*.29+(fine.ga-.5)*.0031,747.,width);
  vec4 aggregate=grain(q-seed*.53+(filament.rg-.5)*.00128,2069.,width);
  float cells=1.-smoothstep(.027,.133,abs(.64*filament.b+.36*aggregate.r-.49));
  float powder=.58*filament.g+.42*aggregate.a;
  dust*=1.+resolved*(.63*(cells-.35)+1.08*(powder-.50));
  young*=1.+resolved*.86*(filament.r-.50);
  ion*=1.+resolved*(.47*cells+.71*(aggregate.g-.5));
 }
 float clusters=association(q-seed*.21,width)*young;
 young+=2.4*clusters;
 ion+=.32*clusters*small.r;
 if(profile==1){
  float blueCloud=gaussian(length((p-vec2(-.367,.284))/vec2(.036,.054)));
  float outerCloud=gaussian(length((p-vec2(.23,-.308))/vec2(.040,.027)));
  young+=(.27*blueCloud+.15*outerCloud)*(.18+1.08*small.b+.86*clusters);
  ion+=nursery(p-vec2(-.383,.293),.022,small.r,fine.r)*.65;
  ion+=nursery(p-vec2(.218,-.297),.016,small.g,fine.g)*.42;
  ion+=nursery(p-vec2(-.451,-.244),.018,small.g,fine.g)*.36;
 }else if(profile==2){
  ion+=nursery(p-vec2(.194,.326),.027,small.r,fine.r)*.94;
  ion+=nursery(p-vec2(-.286,-.31),.019,small.g,fine.g)*.62;
 }
 return vec4(old,young,ion,dust);
}

// Compact associations stay at fixed sites in the disk. Broaden their
// projected profiles with the pixel footprint while conserving each flux.
float stellarKernel(float impact,float radius,float pixel){
 float spread=length(vec2(radius,pixel*.62));
 return squared(radius/spread)*gaussian(impact/spread);
}
vec3 spiralSites(vec2 p,vec3 ray,float pixel,vec4 cloud,int profile){
 vec2 across=vec2(.649,-.761);
 vec2 q=vec2(dot(p,across),dot(p,vec2(.761,.649)));
 vec3 light=vec3(0.);
 float activity=smoothstep(.066,.36,cloud.y);
 if(activity<=0.)return light;
 for(int i=0;i<2;i++){
  float band=float(i);
  float scale=79.+58.*band;
  vec2 chart=(i==0?q:vec2(q.y,-q.x))*scale+vec2(71.3,91.7)*galaxySeed+band*59.7;
  vec2 cell=floor(chart);
  vec4 data=textureLod(galaxyNoise,(cell+.5)/256.,0.);
  float clusterFlux=smoothstep(.91-.13*activity,.99,data.a)*activity;
  if(clusterFlux<=0.)continue;
  vec2 local=fract(chart)-.5;
  vec2 d=local-.68*(data.rg-.5);
  float inside=1.-smoothstep(.395,.495,max(abs(local.x),abs(local.y)));
  vec2 disk=i==0?vec2(.649*d.x+.761*d.y,-.761*d.x+.649*d.y):
   vec2(.761*d.x-.649*d.y,.649*d.x+.761*d.y);
  float impact=length(cross(ray,vec3(disk.x,0.,disk.y)))/scale;
  float radius=mix(.00155,.00094,band)*(.78+.46*data.b);
  float core=stellarKernel(impact,radius,pixel);
  float group=stellarKernel(impact,radius*2.15,pixel);
  vec3 young=mix(vec3(.30,.58,1.),vec3(.59,.77,1.),data.g);
  light+=inside*clusterFlux*young*(.053+activity*.134)*(core*.72+group*.23);
  if(i==0){
   float shellRadius=radius*(1.9+.8*data.g);
   float shell=stellarKernel(abs(impact-shellRadius),radius*.49,pixel);
   float broken=smoothstep(.25,.78,.70*data.r+.60*d.x-.21*d.y);
   light+=inside*clusterFlux*shell*broken*vec3(1.,.29,.40)*(.028+.086*activity+.061*cloud.z);
  }
 }
 return light*(profile==1?.86:1.04);
}

// NGC 5195 has a compressed inner lens and a tidal fan, with backlit
// foreground dust following the end of the Whirlpool's north arm.
vec3 companion(vec3 ray,float width,vec3 transmission){
 vec3 center=vec3(COMPANION.x,.011,COMPANION.y);
 vec3 relative=galaxyEye-center;
 float distance=-dot(relative,ray);
 if(distance<=0.)return vec3(0.);
 vec3 closest=relative+distance*ray;
 if(dot(closest,closest)>.090)return vec3(0.);
 vec2 side=vec2(-TIDE.y,TIDE.x);
 vec2 axis=TIDE*.947+side*.321;
 vec2 equator=vec2(axis.y,-axis.x);
 vec2 p=vec2(dot(closest.xz,axis),dot(closest.xz,equator));
 vec2 q=vec2(p.x,p.y-.14*p.x);
 float vertical=closest.y;
 vec4 clouds=grain(p+galaxySeed*.37,55.,width);
 vec4 wisps=grain(q-galaxySeed*.66+(clouds.gb-.5)*.021,142.,width);
 float uneven=.014*(clouds.g-.5);
 float envelope=length(vec3((q.x+.004)/.183,(q.y+uneven)/.102,vertical/.074));
 float body=exp(-2.51*envelope)*(1.-smoothstep(1.05,1.55,envelope));
 float lens=gaussian(length(vec3((p.x-.006)/.071,(p.y+.006)/.037,vertical/.039)));
 float core=gaussian(length(vec3(p.x/.023,p.y/.017,vertical/.021)));
 float curved=q.y-.10*p.x-.72*p.x*p.x+.019*(clouds.a-.5);
 float fan=gaussian(length(vec3((p.x-.108)/.149,(curved-.039)/.056,vertical/.083)));
 fan*=smoothstep(-.02,.08,p.x)*(1.-smoothstep(.137,.219,p.x));
 float lane=gaussian((q.y+.024+.038*sin(12.*p.x)+.013*(clouds.r-.5))/.013)
  *gaussian(length(vec2((p.x+.031)/.115,vertical/.068)));
 float tail=gaussian(length(vec3((p.x+.092)/.111,(curved+.056)/.034,vertical/.058)));
 vec3 dust=exp(-EXTINCTION*lane*(.52+.71*wisps.b));
 vec3 amber=vec3(1.,.79,.58),warm=vec3(1.,.88,.70);
 vec3 glow=(amber*(.69*body+.088*fan*(.35+.83*clouds.b))+
  warm*(.46*lens+.39*core)+vec3(.55,.65,.90)*.048*tail)*dust;
 return glow*mix(vec3(1.),transmission,.37)*(1.-smoothstep(.247,.30,length(closest)));
}

vec4 irregular(vec2 p,float r,float width,bool smallCloud){
 vec2 seed=vec2(galaxySeed*79.17,galaxySeed*53.89);
 vec4 broad=grain(p+seed,8.2,width);
 vec4 mid=grain(p+seed*.4+(broad.ga-.5)*.105,38.2,width);
 vec4 fine=grain(p-seed*.21+(mid.gb-.5)*.041,131.7,width);
 vec4 wisps=grain(p+seed*.8+(fine.ra-.5)*.006,377.,width);
 vec2 q=p+vec2(.065,-.076)+(broad.ga-.5)*.23;
 vec2 band=vec2(.906*q.x+.424*q.y,-.424*q.x+.906*q.y);
 float asymmetric=gaussian(length(band/vec2(.66,.38)));
 float bulge=gaussian(length((band-vec2(-.21,.08))/vec2(.45,.14)));
 float tail=gaussian(length((band-vec2(.36,-.22))/vec2(.53,.19)));
 float bar=gaussian(length(band/vec2(.54,.107+.033*mid.a)));
 float outskirts=1.-smoothstep(.67,1.14,r);
 float clouds=outskirts*(asymmetric+tail*.54)*(.15+.65*broad.b+.44*mid.b)*(.41+.69*fine.r);
 float filaments=1.-smoothstep(.026,.189,abs(fine.g+.40*(wisps.a-.5)-.55));
 float pools=clouds*(.22+.78*smoothstep(.32,.70,fine.a));
 float tarantula=smallCloud?0.:gaussian(length(p-vec2(.325,-.193))/.095)*(.32+2.1*mid.r);
 float pink=clouds*smoothstep(.59,.84,.52*fine.b+.53*wisps.r)*(.24+.75*filaments);
 pink+=.27*tarantula*(.27+.66*squared(filaments)+.13*wisps.b);
 if(!smallCloud)pink+=1.30*nursery(p-vec2(.325,-.193),.056,fine.g,wisps.a);
 float old=(.19*asymmetric+.17*bulge+(smallCloud?.079:.18)*bar)*outskirts*(.55+.72*mid.r);
 float young=(.25*clouds+.079*pools+.21*tarantula)*(.40+.77*fine.g+.48*wisps.a);
 young+=.43*association(p-seed*.22,width)*clouds;
 float dust=(.09*clouds+.17*bar+.20*tarantula)*(.35+1.21*filaments)*(.43+.78*mid.r);
 return vec4(old,young,pink,dust);
}

vec4 dustGalaxy(vec2 p,float r,float width,bool sombrero){
 vec4 large=grain(p+galaxySeed*7.7,14.,width);
 vec4 mid=grain(p-galaxySeed*5.4+(large.ga-.5)*.046,72.3,width);
 vec4 fine=grain(p+galaxySeed*2.6+(mid.gb-.5)*.018,227.,width);
 float warp=large.r-.5;
 float ring=gaussian((r-.738+.013*warp)/.157);
 float outer=1.-smoothstep(.98,1.17,r);
 float split=1.-smoothstep(.035,.18,abs(.58*mid.g+.38*fine.r-.487));
 if(sombrero){
  float strip=gaussian((r-.718+.03*warp)/.077);
  float braid=gaussian((r-.847+.032*warp)/.034);
  return vec4(.087*ring+.15*exp(-4.4*r),.022*ring*(.4+fine.g),0.,
   outer*(.55*ring+.43*strip+.28*braid)*(.47+.57*mid.g+.34*split));
 }
 float ribbon=(.41+.79*large.g)*smoothstep(.039,.20,r)*exp(-r*2.2);
 float clouds=pow(.55*large.b+.32*mid.r+.26*fine.g,2.);
 return vec4(.039*ribbon,.018*ribbon*clouds,.026*ribbon*split*clouds,
  outer*(2.08*ribbon*(.48+.85*split+.42*mid.a)+.21*ring)*(.72+.68*fine.a));
}

// A projected stellar spheroid is analytic. It remains smooth at very
// large scales and is obscured by the resolved dust in the foreground disk.
float impact(vec3 ray,float flatten){
 vec3 stretch=vec3(1.,1./flatten,1.);
 return length(cross(galaxyEye*stretch,normalize(ray*stretch)));
}
vec3 spheroid(vec3 ray,int profile){
 float b=impact(ray,profile==8?.83:profile==6?.72:profile==7?.54:.49);
 float core=.067,head=.69,halo=.079;
 if(profile==1){core=.072;head=1.38;halo=.15;}
 else if(profile==2){core=.053;head=.35;halo=.036;}
 else if(profile==3||profile==4){core=.069;head=.065;halo=.015;}
 else if(profile==5){core=.079;head=.95;halo=.092;}
 else if(profile==6){core=.103;head=1.57;halo=.51;}
 else if(profile==7){core=.129;head=1.88;halo=.44;}
 else if(profile==8){core=.087;head=1.81;halo=.37;}
 float nucleus=head*pow(1.+squared(b/core),-1.42);
 float extended=halo*exp(-b*(profile==6?4.25:profile==7||profile==8?4.7:5.7));
 float envelope=1.-smoothstep(.86,1.25,b);
 vec3 color=mix(OLD,vec3(1.,.88,.71),.35+.32*exp(-b*12.));
 return color*(nucleus+extended)*envelope;
}

vec3 jet(vec3 ray,float width,bool m87){
 vec3 axis=normalize(m87?vec3(.30,.944,-.152):vec3(.12,.98,.15));
 vec3 normal=cross(axis,ray);
 float side2=max(.00004,dot(normal,normal));
 float altitude=dot(cross(galaxyEye,ray),normal)/side2;
 float r=length(cross(galaxyEye-axis*altitude,ray));
 float jetLength=m87?.117:.115;
 float width0=(m87?.0042:.0025)+max(0.,altitude)*.038;
 float spread=length(vec2(width0,width*.57));
 float cord=gaussian(r/spread)*width0/spread;
 float knots=.20
  +.75*gaussian((altitude-.032)/.0071)
  +.56*gaussian((altitude-.049)/.004)
  +.97*gaussian((altitude-.076)/.0079)
  +.28*gaussian((altitude-.098)/.0059);
 float end=1.-smoothstep(jetLength*.62,jetLength,altitude);
 float glow=gaussian(r/(spread*3.8))*.067;
 return (smoothstep(.009,.022,altitude)*end)*(cord*knots*(m87?1.34:.61)+glow)*vec3(.454,.668,1.);
}
vec3 globulars(vec3 ray,vec3 anchor,float closest,float width){
 vec3 glow=vec3(0.);
 if(abs(ray.y)<.085)return glow;
 for(int i=0;i<5;i++){
  float height=.178*(float(i)-2.);
  float t=(height-anchor.y)/ray.y;
  if(t+closest<=0.)continue;
  vec3 p=anchor+t*ray;
  vec2 q=p.xz*66.;
  vec2 cell=floor(q);
  vec2 chart=(cell+vec2(float(i)*31.4,float(i)*13.17)+.5)/256.;
  vec4 data=textureLod(galaxyNoise,chart,0.);
  float density=exp(-dot(p,p)*5.1);
  if(data.a<1.-density*.086)continue;
  vec2 center=cell+.5+(data.gb-.5)*.49;
  vec3 offset=vec3(center.x/66.-p.x,0.,center.y/66.-p.z);
  float impact=length(cross(ray,offset));
  float resolution=length(vec2(width*.61,.00112));
  float visible=.00112/resolution;
  float energy=.25*gaussian(impact/resolution)+.051*gaussian(impact/(resolution*2.9));
  glow+=mix(vec3(1.,.53,.29),vec3(.60,.78,1.),data.r)*energy*visible*visible;
 }
 return glow*smoothstep(.085,.18,abs(ray.y));
}

// Low-angular-size objects retain their integrated light as they fall below
// a pixel. Their angular extent and position still come from the catalogue.
vec3 unresolved(vec3 ray,float pixel,int profile){
 vec3 chord=cross(ray,galaxyDirection);
 float width=length(vec2(pixel*.7,galaxyAngular*.34));
 float offset=length(chord);
 float ratio=galaxyAngular/max(pixel,.0000001);
 float visible=min(1.,ratio*ratio*1.8);
 float light=gaussian(offset/width);
 float halo=gaussian(offset/(width*2.1));
 vec3 color=mix(vec3(.51,.67,.95),vec3(.95,.76,.58),profile>=6?.84:.25);
 return color*visible*(.315*light+.08*halo);
}

void main(){
 vec3 world=normalize(vRay);
 float pixel=max(length(dFdx(world)),length(dFdy(world)));
 float angle=dot(world,galaxyDirection);
 int profile=int(galaxyShape.x);
 float gain=pow(clamp(galaxyOptics.z,.04,24.),.74)*galaxyOptics.y;
 if(angle<-.03&&galaxyAngular<.78){gl_FragColor=vec4(0.);return;}
 float ratio=galaxyAngular/max(pixel,.0000001);
 if(ratio<3.){
  gl_FragColor=vec4(unresolved(world,pixel,profile)*gain,0.);
  return;
 }
 vec3 ray=galaxyBasis*world;
 vec3 extent=vec3(1.,1./galaxyOptics.x,1.);
 vec3 eye=galaxyEye*extent;
 vec3 direction=ray*extent;
 float speed=length(direction);
 vec3 line=direction/speed;
 vec3 chord=cross(eye,line);
 float determinant=1.28*1.28-dot(chord,chord);
 if(determinant<=0.){gl_FragColor=vec4(0.);return;}
 float halfPath=sqrt(determinant)/speed;
 float closest=-dot(eye,line)/speed;
 if(closest+halfPath<=0.){gl_FragColor=vec4(0.);return;}
 vec3 anchor=cross(line,chord)/extent;
 float footprint=max(.000024,pixel*max(.35,closest));
 float observerDistance=length(galaxyEye);
 vec3 bulge=spheroid(ray,profile);
 if(observerDistance<.79)bulge*=smoothstep(-.046,.043,-dot(galaxyEye,ray));
 vec3 total=vec3(0.),transmission=vec3(1.),sites=vec3(0.);
 if(profile!=8){
  // Clip the march to the optical disk. A thick halo is handled above, so
  // high resolution is spent on the lanes and individual associations.
  float start=max(-closest,-halfPath),end=halfPath;
  float slab=profile==3||profile==4?.185:profile==6?.115:.119;
  if(abs(ray.y)>.001){
   float t=(-slab-anchor.y)/ray.y,exit=(slab-anchor.y)/ray.y;
   start=max(start,min(t,exit));end=min(end,max(t,exit));
  }
  float span=end-start;
  bool narrow=abs(ray.y)<.055&&abs(anchor.y)>slab+.08;
  if(span>0.&&!narrow){
   float detail=galaxyOptics.w;
   // Keep the count fixed across a projected disk. A per-pixel sample
   // count changes discontinuously as the view pans over grazing rays.
   float inclination=abs(galaxyEye.y)/max(.001,observerDistance);
   float centerSpan=2.*slab*(1.+.27*galaxyAngular)/max(.051,inclination);
   float samples=galaxyInterior>.5?mix(12.,20.,detail):
    ceil(clamp(centerSpan*mix(13.,24.,detail),mix(6.,9.,detail),mix(20.,34.,detail)));
   float width=max(footprint,galaxyInterior*.011);
   bool spiralDetail=(profile==1||profile==5)&&detail>.5;
   if(spiralDetail&&width<.007&&abs(ray.y)>.16){
    float diskTime=-anchor.y/ray.y;
    vec2 p=(anchor+diskTime*ray).xz;
    diskTime+=diskWarp(p,length(p))/ray.y;
    p=(anchor+diskTime*ray).xz;
    float r=length(p);
    if(r<1.12&&diskTime>=start&&diskTime<=end)
     sites=spiralSites(p,ray,width,spiral(p,r,width,profile),profile)*
      smoothstep(.16,.44,abs(ray.y))*(1.-smoothstep(.0029,.007,width))*(1.-smoothstep(.96,1.12,r));
   }
   float dt=span/samples,dy=ray.y*dt;
   for(int i=0;i<34;i++){
    if(float(i)>=samples)break;
    vec3 loc=anchor+(start+(float(i)+.5)*dt)*ray;
    // Break the regular in-plane step spacing without changing the
    // vertical columns or rotating a dither pattern with the camera.
    float offset=spiralDetail?.28*(fract((float(i)+.5)*.61803399)-.5):0.;
    vec2 p=loc.xz+ray.xz*(offset*dt);
    float r=length(p);
    if(r>1.17)continue;
    vec4 density;
    if(profile==3||profile==4)density=irregular(p,r,width,profile==4);
    else if(profile==6||profile==7)density=dustGalaxy(p,r,width,profile==7);
    else density=spiral(p,r,width,profile);
    float warp=diskWarp(p,r);
    if(profile==6)warp=.029*sin(5.5*p.x-2.4*p.y)+.014*sin(7.*p.y);
    float height=loc.y-warp;
    float dH=profile==7?.008:profile==6?.013:profile==3||profile==4?.032:.0093;
    float disk=column(height,dy,.021+.025*r);
    float gas=column(height,dy,.011+.012*r);
    float lane=column(height,dy,length(vec2(dH,footprint*.43)));
    float optical=density.a*lane*dt;
    vec3 extinction=exp(-EXTINCTION*optical);
    vec3 diskTint=mix(OLD,vec3(1.,.891,.759),.40+.21*cos(r*4.4));
    vec3 youngTint=YOUNG*mix(vec3(1.),galaxyTint*vec3(2.02,1.35,1.),.29);
    vec3 light=diskTint*density.x*disk+vec3(.245,.46,.91)*density.y*disk*.18+youngTint*density.y*gas;
    light+=ION*density.z*gas*1.4;
    total+=transmission*sqrt(extinction)*light*dt;
    transmission*=extinction;
   }
  }
 }
 vec3 glow=bulge*(.42+.58*transmission)+sites*sqrt(transmission);
 if(profile==5){
  glow+=companion(ray,footprint,transmission);
 }
 if(profile==8||profile==6)glow+=jet(ray,footprint,profile==8);
 if(profile==8&&ratio>65.&&galaxyOptics.w>.5)glow+=globulars(ray,anchor,closest,footprint)*smoothstep(65.,108.,ratio);
 vec3 energy=max(vec3(0.),total+glow);
 // Optical response balances the color of young stars with the broad red
 // half of old stellar populations. Preserve headroom in the nucleus.
 vec3 rgb=pow(1.-exp(-energy*gain*1.35),vec3(.70));
 rgb=mix(rgb,unresolved(world,pixel,profile)*gain,1.-smoothstep(3.,7.,ratio));
 float alpha=(1.-dot(transmission,vec3(.25,.55,.20)))*smoothstep(3.,7.,ratio);
 gl_FragColor=vec4(min(rgb,vec3(.996)),alpha);
}
