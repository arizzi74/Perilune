varying vec3 vRay;
varying vec2 vScreen;
#if defined(PERILUNE_NATIVE) && WORLD == 0
#define NATIVE_EARTH 1
uniform vec3 uRight;
uniform vec3 uUp;
uniform vec2 uSize;
#endif
uniform sampler2D albedo;
uniform sampler2D weather;
uniform sampler2D ocean;
uniform sampler2D heightTex;
uniform sampler2D randomMap;
#if VOLUME == 1
uniform highp sampler3D droplets;
uniform sampler2D rayOffsets;
#ifdef PERILUNE_NATIVE
uniform highp sampler3D nativeCloudVolume;
#endif
#endif
uniform sampler2D localTile;
uniform vec2 tileOrigin;
uniform float tileWeight;
uniform int tileBody;
uniform vec3 eye;
uniform mat3 moment;
uniform vec3 light;
#if WORLD == 1 || WORLD == 5
uniform vec3 dawnLight,dawnColor;
#endif
uniform vec3 axisX;
uniform vec3 axisY;
uniform vec3 axisZ;
uniform vec3 tint;
uniform float time;
uniform float simTime;
uniform float radius;
uniform float flatten;
uniform float c;
uniform float altitude;
uniform int shadowCount;
uniform vec4 shadowSource;
uniform vec4 shadowSun;
uniform vec3 shadowPartner;
uniform vec4 casters[4];
uniform vec4 shadowStretch[4];
float sunlit;
uniform float exposure;

uniform float pressure;
uniform float artificial;
#if WORLD == 1 || WORLD == 3
uniform int body;
#else
const int body=WORLD;
#endif
uniform bool detail;

const float PI=3.14159265359;
float sat(float a){return clamp(a,0.,1.);}
float sq(float a){return a*a;}
// Integrate the visible part of a finite solar disk. Most fragments and all
// views outside eclipses skip the inverse trigonometry.
float capArea(float x){
 x=clamp(x,-1.,1.);
 return acos(x)-x*sqrt(max(0.,1.-x*x));
}
float transmitted(float d,float r,float s){
 if(d>=r+s)return 1.;
 if(d<=abs(r-s))return r>=s?0.:1.-sq(r/s);
 float x=(d*d+(r-s)*(r+s))/(2.*d);
 return sat(1.-(capArea(x/r)*sq(r/s)+capArea((d-x)/s))/PI);
}
float illumination(vec3 point){
 if(shadowCount==0)return 1.;
 float visible=1.,secondary=1.;
 for(int i=0;i<4;i++){
  if(i>=shadowCount)break;
  bool companion=shadowStretch[i].w>0.;
  vec2 size=companion?shadowSource.zw:shadowSource.xy;
  vec3 ray=(companion?shadowPartner:shadowSun.xyz)-size.y*point;
  float width=size.x*inversesqrt(dot(ray,ray));
  vec3 offset=casters[i].xyz-point;
  vec3 stretch=shadowStretch[i].xyz;
  offset+=stretch*dot(stretch,offset);
  ray=normalize(ray+stretch*dot(stretch,ray));
  float z=dot(offset,ray);
  if(z>0.){
   float disk=transmitted(length(offset-z*ray),casters[i].w,max(1.e-7,z*width));
   if(companion)secondary=min(secondary,disk);
   else visible=min(visible,disk);
  }
 }
 return mix(visible,secondary,shadowSun.w);
}
float hash(vec2 p){vec3 p3=fract(vec3(p.xyx)*.1031);p3+=dot(p3,p3.yzx+33.33);return fract((p3.x+p3.y)*p3.z);}
vec2 uvmap(vec3 n){
 #ifdef NATIVE_EARTH
 float longitude=abs(n.x)<1.e-7?sign(n.z)*(.5*PI):atan(n.z,n.x);
 return vec2(longitude*.159154943+.5,.5+asin(clamp(n.y,-1.,1.))*.318309886);
 #else
 return vec2(atan(n.z,n.x)*.159154943+.5,.5+asin(clamp(n.y,-1.,1.))*.318309886);
 #endif
}
vec3 modelSpace(vec3 v){return vec3(dot(v,axisX),dot(v,axisY),dot(v,axisZ));}
vec2 coord(vec2 uv){return vec2(uv.x,clamp(uv.y,.001,.999));}
#ifdef NATIVE_EARTH
// Compute the texture footprint from the camera's pixel rays. Fragment quad
// derivatives are indeterminate when a neighbouring ray misses the planet.
vec3 projectedStep(vec3 step,vec3 rd,vec3 dir,vec3 normal,vec3 stretch){
 vec3 rayStep=(step-rd*dot(rd,step))*stretch;
 float facing=dot(normal,dir);
 float grazing=(facing<0.?-1.:1.)*max(.015,abs(facing));
 vec3 stepOnSphere=rayStep-dir*dot(normal,rayStep)/grazing;
 return stepOnSphere-normal*dot(normal,stepOnSphere);
}
vec2 uvStep(vec3 normal,vec3 step){
 float parallel=max(1.e-6,dot(normal.xz,normal.xz));
 vec2 span=vec2((normal.x*step.z-normal.z*step.x)*.159154943/parallel,
  step.y*.318309886/sqrt(parallel));
 uvec2 exponent=floatBitsToUint(span)&uvec2(0x7f800000u);
 if(any(equal(exponent,uvec2(0x7f800000u))))return vec2(0.);
 return clamp(span,vec2(-1.),vec2(1.));
}
mat2 earthFootprint(vec3 rd,vec3 point,float distance,vec3 stretch,out float km){
 float size=max(.001,length(point));
 vec3 normal=point/size,dir=rd*stretch;
 vec2 pixel=2.*uSize/max(vec2(1.),gpuViewportSize)/max(1.e-6,length(vRay));
 vec3 x=projectedStep(modelSpace(uRight)*pixel.x,rd,dir,normal,stretch)*(distance/size);
 vec3 y=projectedStep(modelSpace(uUp)*pixel.y,rd,dir,normal,stretch)*(distance/size);
 km=radius*.001*length(abs(x)+abs(y));
 return mat2(uvStep(normal,x),uvStep(normal,y));
}
vec2 uvFootprint(mat2 gradient){return abs(gradient[0])+abs(gradient[1]);}
vec3 earthNormal(vec3 p){return p*inversesqrt(max(1.e-10,dot(p,p)));}
float earthPow(float x,float y){
 // Specular powers can push the exponent below the normal float range.
 // Values this small make no contribution to Earth radiance.
 float exponent=y*log2(clamp(x,1.e-10,1.));
 return x>0.&&exponent>=-60.?exp2(max(-60.,exponent)):0.;
}
vec4 readEarthMap(sampler2D map,vec2 uv,mat2 gradient){
 // Project both screen axes into the map's texels and use the longer
 // step for trilinear filtering. Stay inside the resident mip chain even
 // when the ray grazes the limb or a plate is still loading.
 vec2 dimensions=vec2(textureSize(map,0));
 vec2 dx=gradient[0]*dimensions,dy=gradient[1]*dimensions;
 float major=max(dot(dx,dx),dot(dy,dy));
 float level=min(.5*log2(max(1.,major)),float(textureQueryLevels(map)-1));
 return textureLod(map,coord(uv),level);
}
#else
#define earthNormal normalize
#define earthPow pow
vec4 readMap(sampler2D map,vec2 uv){
 vec2 a=dFdx(uv),b=dFdy(uv);
 if(abs(a.x)>.5)a.x-=sign(a.x);
 if(abs(b.x)>.5)b.x-=sign(b.x);
 return textureGrad(map,coord(uv),a,b);
}
vec4 readEarthMap(sampler2D map,vec2 uv,mat2 gradient){return readMap(map,uv);}
#endif
float noisePixels(vec2 scale,mat2 gradient){
 #ifdef NATIVE_EARTH
 vec2 texels=uvFootprint(gradient)*scale;
 return max(texels.x,texels.y);
 #else
 return 0.;
 #endif
}
float noise(vec2 p,float pixels){
 #ifdef NATIVE_EARTH
 return textureLod(randomMap,p/256.,log2(max(1.,pixels))).x;
 #else
 return texture2D(randomMap,p/256.).x;
 #endif
}
float fbm(vec2 p,vec2 scale,mat2 gradient){
 mat2 r=mat2(1.63,-1.31,1.31,1.63);
 float pixels=noisePixels(scale,gradient);
 float n=.5*noise(p,pixels);
 p=r*p;pixels*=2.09;n+=.25*noise(p,pixels);
 p=r*p;pixels*=2.09;n+=.14*noise(p,pixels);
 p=r*p;pixels*=2.09;n+=.075*noise(p,pixels);
 return n+.035*noise(r*p,pixels*2.09);
}
#ifndef NATIVE_EARTH
float fbm(vec2 p){return fbm(p,vec2(0.),mat2(0.));}
#endif
float noise3(vec3 p){
 vec3 f=fract(p);vec3 i=floor(p);
 f=f*f*(3.-2.*f);
 vec2 a=i.xy+f.xy+vec2(37.,17.)*i.z;
 return mix(textureLod(randomMap,(a+.5)/256.,0.).x,textureLod(randomMap,(a+vec2(37.5,17.5))/256.,0.).x,f.z);
}
// WEATHER_FIELD
float cloudDetail(vec2 p,float scale,mat2 gradient){
 vec2 frequency=vec2(.0006,.0003),shape=vec2(1.,.52);
 #ifdef NATIVE_EARTH
 float lod=log2(max(1.,noisePixels(scale*frequency*256.,gradient)));
 vec2 warp=textureLod(randomMap,p*frequency,lod).gb;
 #else
 vec2 warp=texture2D(randomMap,p*frequency).gb;
 #endif
 return fbm(p*shape+4.*warp,scale*shape,gradient);
}
vec4 tile(vec2 uv,mat2 gradient,out float strength){
 if(tileWeight<=.001||tileBody!=body){strength=0.;return vec4(0.);}
 vec2 p=uv-tileOrigin;
 p.x=fract(p.x);
 p*=vec2(6.,3.);
 strength=tileWeight*(1.-smoothstep(.41,.498,max(abs(p.x-.5),abs(p.y-.5))));
 #ifdef NATIVE_EARTH
 gradient=mat2(gradient[0]*vec2(6.,3.),gradient[1]*vec2(6.,3.));
 #endif
 vec4 tex=readEarthMap(localTile,p,gradient);
 tex.a=sat((tex.a-.156863)*1.187);
 return tex;
}
float rawCloud(vec2 p,mat2 gradient){
 float w;
 vec4 detailMap=tile(p,gradient,w);
 return mix(readEarthMap(weather,p,gradient).r,detailMap.a,w);
}
float cloud(vec2 p,mat2 gradient){
 float alpha=rawCloud(p,gradient);
 if(!detail){
  float close=1.-smoothstep(270000.,1750000.,altitude);
  if(close<.005)return alpha;
  vec2 scale=vec2(7823.,3947.),q=p*scale;
  float pixels=noisePixels(scale,gradient);
  float cell=noise(q,pixels);
  float tuft=noise(q*4.3+cell*.71,pixels*4.3);
  float ripple=noise(q*13.9+tuft*1.6,pixels*13.9);
  return sat(alpha+(.49*cell+.35*tuft+.25*ripple-.53)*close*smoothstep(.0,.28,alpha));
 }
 float f=cloudDetail(p*26400.,26400.,gradient);
 float cumulus=cloudDetail(p*78200.+f*1.6,78200.,gradient);
 float cells=cloudDetail(p*8700.+f*1.4,8700.,gradient);
 float d=(f-.5)*.81+(cumulus-.52)*.69+(cells-.44)*.63;
 return sat(alpha+d*min(1.,.51+alpha*2.)*smoothstep(.004,.19,alpha)+.17*smoothstep(.64,.81,cumulus)*smoothstep(.4,.69,cells));
}
float layerDist(vec3 dir,float shell){
 float q=dot(eye,dir),a=dot(dir,dir);
 float k=c-shell*(2.+shell);
 #ifdef NATIVE_EARTH
 if(k>=0.&&q>=0.)return -1.;
 #endif
 float disc=q*q-a*k;
 if(disc<=0.)return -1.;
 float r=sqrt(disc);
 return k<0.?(-q+r)/a:k/(-q+r);
}
// Downscale the large-scale night-light intensity into streets and
// neighborhoods. Only the coarse mask is mapped data. The pattern at
// street scale is procedural and attenuates before it begins to alias.
float avenue(vec2 p,float width,vec2 footprint){
 #ifndef NATIVE_EARTH
 footprint=fwidth(p);
 #endif
 vec2 w=vec2(width)+min(vec2(.48),.65*footprint);
 vec2 lamp=(1.-smoothstep(vec2(0.),w,abs(fract(p)-.5)))*width/w;
 return max(lamp.x,lamp.y);
}
vec3 nightDistrict(vec2 uv,vec3 p,float distanceKm,vec3 radiance,mat2 gradient){
 vec2 xy=(uv-.5)*vec2(34280.,-20015.);
 vec2 local=uvmap(earthNormal(p*vec3(1.,1./flatten,1.)))-vec2(.83741667,.6735);
 local*=vec2(34280.,-20015.);
 bool river=dot(local,local)<1230.;
 if(river)xy=local;
 vec2 coarse=textureLod(randomMap,xy*.00121,0.).gb;
 vec2 zone=textureLod(randomMap,xy*.00564,0.).ra;
 vec2 q=xy+(.084+1.285*smoothstep(.6,7.,length(xy)))*(coarse-.5)+.22*(zone-.5);
 #ifdef NATIVE_EARTH
 vec2 pixel=uvFootprint(gradient)*vec2(34280.,20015.);
 #else
 vec2 pixel=vec2(0.);
 #endif
 float block=avenue(q/vec2(.112,.098),.039,pixel/vec2(.112,.098));
 float ring=avenue(q/vec2(.467,.49)+vec2(.143,.366),.026,pixel/vec2(.467,.49));
 float trunk=avenue(mat2(.94,.342,-.342,.94)*(q+.41*zone)/vec2(1.43,1.061),.017,
  (mat2(.94,.342,.342,.94)*pixel)/vec2(1.43,1.061));
 float bypass=avenue((q+.73*coarse+.65*zone)/vec2(3.35,2.4),.011,pixel/vec2(3.35,2.4));
 float spread=1.-smoothstep(97.,384.,distanceKm);
 float belt=textureLod(randomMap,xy*.00041,0.).x;
 float detail=textureLod(randomMap,xy*.046,log2(clamp(.03*distanceKm,1.,16.))).r;
 float housing=.075+.12*detail+.37*block+.58*ring+.73*trunk+.79*bypass;
 float busy=smoothstep(.22,.74,.36*zone.x+.51*coarse.y+.13*detail);
 float regional=.29+.58*coarse.x+.22*belt+.113*detail;
 float density=mix(regional,(.25+.83*busy)*housing,spread);
 if(river){
  float band=abs(q.y+.421+smoothstep(.89,2.22,length(xy))*2.35*(coarse.x-.5));
  density*=mix(.12,1.,smoothstep(.079,.176,band));
 }
 vec3 lights=mix(vec3(1.,.79,.66),vec3(.69,1.08,1.71),smoothstep(.66,.83,zone.y));
 return radiance*lights*density*(1.16+.86*spread);
}
vec3 earth(vec3 dir,vec3 p,vec3 n,vec2 uv,float dist,float mu){
 #ifdef NATIVE_EARTH
 float surfaceKm;
 mat2 surfaceGradient=earthFootprint(dir,p,dist,vec3(1.,flatten,1.),surfaceKm);
 #else
 mat2 surfaceGradient=mat2(0.);
 #endif
 mat2 cloudGradient=surfaceGradient;
 vec3 L=light;
 float daylight=smoothstep(-.105,.27,mu)*sunlit;
 float dusk=1.-smoothstep(-.17,.08,mu);
 vec3 land=readEarthMap(albedo,uv,surfaceGradient).rgb;
 float w;
 vec4 detailMap=tile(uv,surfaceGradient,w);
 land=mix(land,detailMap.rgb,w);
 vec2 mask=readEarthMap(ocean,uv,surfaceGradient).rg;
 float water=smoothstep(.26,.8,mask.r);
 float coast=smoothstep(.002,.059,land.b-land.g)*(1.-smoothstep(.11,.29,land.r));
 float transition=1.-smoothstep(.22,.5,abs(mask.r-.5));
 water=mix(water,coast,w*.41*transition);
 land=mix(land,vec3(.014,.028,.095),water*(1.-smoothstep(.05,.13,land.g))*.83);
 vec3 night=vec3(1.,.56,.205)*earthPow(mask.g,.85)*2.1*dusk;
 vec3 ambient=vec3(.008,.015,.029);
 vec3 base=land*vec3(1.04,1.1,1.14);
 vec3 deep=vec3(.011,.064,.148)+land*vec3(.47,.67,.73);
 deep+=vec3(.005,.023,.034)*(fbm(uv*vec2(460.,230.),vec2(460.,230.),surfaceGradient)-.5);
 base=mix(base,deep,water);
 float f=sat(1.+dot(n,dir));
 float distanceKm=max(0.,dist*radius*.001);
 float near=1.-smoothstep(80.,1600.,distanceKm);
 if(near>.005&&dusk>.001&&mask.g>.003){
  night=mix(night,nightDistrict(uv,p,distanceKm,night,surfaceGradient),near);
 }
 float blendWeather;
 vec2 age=weatherAge(weatherTime/(dayLength*1.14),blendWeather)*1.14;
 float cloudShadow=0.,cover=0.;
 vec3 cloudNormal=n;
 vec2 uvC=uv,uvB=uv;
 vec4 tropical=vec4(0.);
 float other=min(blendWeather,1.-blendWeather);
 float cloudT=layerDist(dir,.00097);
 if(altitude>6050.||cloudT>0.&&cloudT<dist){
  vec3 spot=eye+dir*max(0.,cloudT);
  cloudNormal=earthNormal(spot);
  #ifdef NATIVE_EARTH
  float footprintKm=surfaceKm;
  if(cloudT>0.)cloudGradient=earthFootprint(dir,spot,cloudT,vec3(1.),footprintKm);
  #endif
  vec2 pc=uvmap(cloudNormal);
  vec2 shadow=uvmap(earthNormal(p+L*.00106/max(mu,.14)));
  float timeA=blendWeather>.5?age.y:age.x;
  uvC=earthDrift(pc,timeA);
  vec2 shA=earthDrift(shadow,timeA);
  cover=cloud(uvC,cloudGradient);
  float shade=rawCloud(shA,cloudGradient);
  if(other>.001){
   float timeB=blendWeather>.5?age.x:age.y;
   uvB=earthDrift(pc,timeB);
   cover=mix(cover,cloud(uvB,cloudGradient),other);
   shade=mix(shade,rawCloud(earthDrift(shadow,timeB),cloudGradient),other);
  }
  // Parallax and a fast jet separate filamentary high cloud from the
  // denser deck. Carry its shadow across the ground with it.
  float highT=layerDist(dir,.00187);
  vec2 top=uvmap(earthNormal(eye+dir*max(0.,highT)));
  vec2 high=highDrift(top,timeA);
  float cirrus=rawCloud(high,cloudGradient);
  float thinShade=rawCloud(high+1.87*(shadow-pc),cloudGradient);
  if(other>.001){
   vec2 highB=highDrift(top,blendWeather>.5?age.x:age.y);
   cirrus=mix(cirrus,rawCloud(highB,cloudGradient),other);
   thinShade=mix(thinShade,rawCloud(highB+1.87*(shadow-pc),cloudGradient),other);
  }
  cover=sat(cover+.234*smoothstep(.16,.76,cirrus)*(1.-cover));
  #ifndef NATIVE_EARTH
  float footprintKm=radius*.001*length(fwidth(cloudNormal));
  #endif
  vec3 core=cycloneOffset(pc);
  if(dot(core.xy,core.xy)<1.36){
   tropical=cycloneCloud(core,footprintKm);
   cover=mix(cover,tropical.y,tropical.x);
   vec4 dark=cycloneCloud(cycloneOffset(shadow),footprintKm);
   shade=mix(shade,dark.y,dark.x);
  }
  #if defined(PERILUNE_NATIVE) && WORLD == 0
  // Preserve the photographed deck and move its fine cloud relief in both
  // the visible layer and the projected shadow. The faster tracer is cirrus.
  float weatherDetail=1.-smoothstep(27.,152.,footprintKm);
  vec3 advected=advectedWeather(pc)*weatherDetail;
  cover=advectedCloud(cover,advected.x+.21*advected.y);
  float veil=smoothstep(.14,.66,advected.z)*smoothstep(.03,.38,cirrus);
  cover+=.14*veil*(1.-cover);
  vec3 shadowField=advectedWeather(shadow)*weatherDetail;
  shade=advectedCloud(shade,shadowField.x+.17*shadowField.y);
  thinShade=advectedCloud(thinShade,shadowField.z);
  #endif
  cloudShadow=smoothstep(.03,.67,shade+.114*thinShade);
 }
 vec3 sunColor=mix(vec3(1.,.48,.21),vec3(1.,.99,1.),smoothstep(-.10,.26,mu));
 vec3 h=earthNormal(L-dir);
 float spec=earthPow(sat(dot(n,h)),104.)*.55+earthPow(sat(dot(n,h)),920.)*.50;
 if(detail&&near>.02){
   float chop=fbm(uv*vec2(92000.,46000.),vec2(92000.,46000.),surfaceGradient);
   spec*=.83+.33*chop;
   base*=1.+(chop-.50)*.24*near;
 }
 vec3 surface=(base*(.63+.59*sqrt(sat(mu)))+sunColor*vec3(1.,.89,.71)*spec*water*(.38+f))*daylight*(1.-.68*cloudShadow);
 surface=surface*sunColor+ambient*(1.-daylight)+base*.038+night;
 // Below the orbital deck only the projected shadow is visible. Avoid
 // sampling the high cloud atlas again for light that won't contribute.
 if(altitude>8500.){
  float cloudSun=dot(L,cloudNormal);
  vec2 ld=uvmap(earthNormal(cloudNormal+.0035*L))-uvmap(cloudNormal);
  float ahead=.64*rawCloud(uvC+ld*.4,cloudGradient)+.3*rawCloud(uvC+ld*1.34,cloudGradient);
  if(other>.001)ahead=mix(ahead,.64*rawCloud(uvB+ld*.4,cloudGradient)+.3*rawCloud(uvB+ld*1.34,cloudGradient),other);
  float shading=sat(.71+.94*cover-ahead);
  shading=mix(shading,tropical.z,tropical.x);
  vec3 clouds=mix(vec3(.029,.039,.066),sunColor*(.52+.70*shading)*(.69+.44*sqrt(sat(cloudSun))),sunlit*smoothstep(-.13,.22,cloudSun));
  clouds+=night*.18;
  float density=1.-exp(-3.85*earthPow(max(0.,cover),1.39));
  surface=mix(surface,clouds,density*smoothstep(8500.,27000.,altitude));
 }
 // Saturated blue molecular scattering along increasingly oblique lines of sight.
 float horizon=1.-sat(-dot(n,dir));
 float airMass=1./max(.045,1.-horizon);
 float skyAmount=1.-exp(-.108*airMass*min(1.,distanceKm/20.));
 vec3 scatter=mix(vec3(.156,.409,.81),vec3(.39,.73,1.04),smoothstep(.59,.98,horizon));
 float terminator=smoothstep(-.21,.19,mu)*sunlit;
 scatter=mix(vec3(.011,.026,.057),scatter,terminator);
 scatter+=vec3(.30,.051,.003)*(1.-smoothstep(0.,.16,abs(mu+.052)))*horizon;
 surface=mix(surface,scatter,skyAmount*smoothstep(27000.,98000.,altitude));
 surface+=vec3(.15,.26,.34)*earthPow(horizon,14.)*terminator*smoothstep(27000.,98000.,altitude);
 return surface;
}
#ifndef NATIVE_EARTH
vec3 gasRim(){
 if(mwStorm.z>0.)return sqrt(tint);
 if(giantType==1)return vec3(.919,.799,.632);
 if(giantType==2)return vec3(.603,.934,.957);
 if(giantType==3)return vec3(.372,.718,.992);
 if(giantType==4)return vec3(.551,.49,.63);
 if(giantType==9)return vec3(.354,.741,.876);
 if(giantType==10)return vec3(.315,.506,.985);
 if(giantType==11)return vec3(.984,.728,.451);
 if(giantType>4)return vec3(.799,.547,.432);
 return vec3(.92,.72,.554);
}
vec3 orbitClouds(vec2 uv,vec3 p,float mu,float dist){
 float mixer;
 vec2 age=giantAges(mixer);
 vec2 a=belt(uv,age.x),b=belt(uv,age.y);
 float foot=length(fwidth(normalize(p)));
 vec4 sheet=cloudSheet(a,foot);
 if(mixer>.001)sheet=mix(sheet,cloudSheet(b,foot),mixer);
 #if defined(PERILUNE_NATIVE) && (WORLD == 2 || WORLD == 3)
 float weatherDetail=(giantType==0&&mwStorm.z<=0. ? .68 : .84)*(1.-smoothstep(.007,.032,foot));
 vec3 advected=advectedWeather(uv)*weatherDetail;
 sheet+=vec4(.023*advected.y,.23*advected.x,.34*advected.y,.21*advected.z);
 #endif
 vec3 tex;
 if(giantType==0){
  // The mapped Red Spot is anchored in System III. Rotate the tracer
  // color, rather than interpolating coordinates through the quiet eye.
  bool mapped=textureSize(albedo,0).x>1;
  tex=mapped?mix(readMap(albedo,a).rgb,readMap(albedo,b).rgb,mixer):giantDeck(uv,sheet,mu);
  const vec2 center=vec2(.3697,.3848),scale=vec2(.033,.043);
  vec2 oval=stormOffset(uv,center,scale);
  float r=length(oval);
  float rim=smoothstep(.04,.66,r)*(1.-smoothstep(.82,1.22,r));
  vec2 tracer=turn(-weatherTime/dayLength*1.04719755)*oval;
  vec2 rotating=center+tracer*scale;
  vec3 spot=readMap(albedo,rotating).rgb;
  if(mapped)tex=mix(tex,spot,rim);
  float red=1.-smoothstep(.59,1.06,r+.09*sheet.z);
  tex=mix(tex,vec3(.864,.316,.134)*(1.+.18*sheet.y),red*(mapped?.29:1.));
  tex=redSpotCloud(tex,oval,foot);
  tex=vec3(1.025,.965,.907)*(tex-.5)*1.12+vec3(.517,.489,.452);
  tex*=1.+.136*sheet.y+.106*sheet.z;
 }else tex=giantDeck(uv,sheet,mu);
 #if defined(PERILUNE_NATIVE) && (WORLD == 2 || WORLD == 3)
 if(weatherDetail>.001){
  // A shallow relief term responds to the actual hemisphere light and
  // follows the same advected billows as the cloud-top reflectance.
  vec2 towardSun=uvmap(normalize(normalize(p)+.009*light));
  float sunward=advectedWeather(towardSun).x*weatherDetail;
  float relief=clamp(.24*(advected.x-sunward),-.095,.095)*smoothstep(-.12,.34,mu);
  tex*=1.+.26*advected.x+.09*advected.y+.14*advected.z+relief;
 }
 #endif
 // Smaller turbulent structures emerge on approach. Attenuate each
 // octave as soon as its projected width approaches the sample spacing.
 if(foot<.0026){
  float lat=mix((uv.y-.5)*PI,sheet.x,.109);
  float drift=giantType==3?-153.:giantType==2?-51.:giantType==4||giantType==10?1070.:77.;
  float lon=uv.x-fract(weatherTime*drift/(2.*PI*radius));
  vec3 parcel=vec3(parallelCircle(lon)*cos(lat),lat);
  vec2 detailCloud=turbulentPair(parcel*962.+vec3(sheet.yz,sheet.w)*1.72);
  float detailMask=1.-smoothstep(.00029,.0026,foot);
  float grain=detailCloud.x*.176;
  if(foot<.0004){
   vec2 spikes=turbulentPair(parcel*4380.+2.8*vec3(detailCloud,detailCloud.y));
   grain+=(spikes.y*.221+detailCloud.y*.121)*(1.-smoothstep(.00007,.0004,foot));
   if(foot<.00008){
    vec2 curls=turbulentPair(parcel*17400.+1.9*vec3(spikes,detailCloud.x));
    grain+=(.203*curls.r+.16*curls.g)*(1.-smoothstep(.00001,.00008,foot));
    if(detail&&foot<.000016){
     vec2 knots=turbulentPair(parcel*67400.+2.1*vec3(curls,spikes.x));
     grain+=(.174*knots.g+.103*knots.x)*(1.-smoothstep(.000004,.000016,foot));
    }
   }
  }
  tex*=1.+grain*detailMask*(1.+.55*(1.-smoothstep(.08,.47,dist)));
 }
 return max(vec3(.016),tex);
}
vec3 jupiter(vec3 dir,vec3 p,vec3 n,vec2 uv,float dist,float mu){
 vec3 tex=orbitClouds(uv,p,mu,dist);
 float sun=sunlit*smoothstep(-.128,.175,mu);
 float edge=pow(1.-sat(-dot(n,dir)),2.24);
 float exposureDay=.385+.702*sqrt(sat(mu));
 vec3 col=tex*mix(vec3(.058,.073,.117),vec3(1.026,1.012,1.)*exposureDay,sun);
 // Thermal continuum on hot giants remains visible beyond the terminator.
 if(mwStorm.z>0.){
  // Cold simulated giants can share a jet profile with a young hot
  // giant without sharing its visible thermal emission.
  col+=vec3(.19,.049,.021)*smoothstep(680.,1680.,mwStorm.w)*(1.12-.52*tex.r);
 }else if(giantType==4){
  col=tex*(.46+.46*sun);
  col+=vec3(.198,.057,.024)*sat(mu)*sun;
 }else if(giantType==10){
  col+=vec3(.109,.041,.083)*(1.-.73*sun);
 }else if(giantType>=5&&giantType<=8){
  col+=vec3(.184,.048,.013)*(.47+.23*float(giantType-5))*(1.17-.67*tex.r);
 }
 vec3 rim=gasRim();
 col=mix(col,rim*(.104+.827*sun),edge*.56);
 col+=rim*.24*pow(edge,4.)*sun;
 return col;
}
vec3 rock(vec3 dir,vec3 n,vec2 uv,float dist,float mu){
 vec3 a=readMap(albedo,uv).rgb;
 float near=1.-smoothstep(.2,1.6,dist);
 vec3 east=normalize(vec3(-n.z,0.,n.x)+.000001);
 vec3 north=normalize(vec3(-n.x*n.y,1.-n.y*n.y,-n.z*n.y));
 vec2 texel=vec2(.00024414,.00048828);
 vec2 grad;
 float localW;
 vec4 detailMap=tile(uv,mat2(0.),localW);
 if(body==1){
  vec2 slope=mix(readMap(heightTex,uv).rg,detailMap.rg,localW);
  grad=(slope-vec2(.502))*2.83;
  float albedoValue=mix(dot(a,vec3(.30,.57,.13)),detailMap.b,localW);
  a=vec3(albedoValue)*vec3(.96,.948,.93);
 }else{
  grad=vec2(readMap(albedo,uv+vec2(texel.x,0.)).g-a.g,readMap(albedo,uv+vec2(0.,texel.y)).g-a.g)*.78;
  a=mix(a,detailMap.rgb,localW);
  if(body==3||body==5||body==6)a=max(vec3(.015),(a-.32)*1.23+.32);
 }
 float rockNoise=fbm(uv*vec2(40200.,20100.));
 float terrain=fbm(uv*vec2(7150.,3575.)+rockNoise*.9);
 a*=1.+(terrain-.5)*(.17+near*.5)+(rockNoise-.5)*.31*near;
 vec3 materialN=normalize(n-east*grad.x-north*grad.y);
 if(body==1&&detail){
  float ejecta=fbm(uv*vec2(5450.,2725.));
  a*=.9+.20*ejecta;
 }
 float diff=dot(light,materialN);
 vec3 night=vec3(.072,.086,.124)+artificial*vec3(.10,.12,.17);
 float sun=smoothstep(-.06,.07,mu)*sunlit;
 float lunar=sat(1.68*max(0.,diff)/(max(0.,diff)-min(-.03,dot(dir,n))+.01));
 float term=mix(sqrt(sat(diff)),lunar,body==1?.43:.18);
 if(body==1)term*=1.-.52*smoothstep(.15,.55,length(grad));
 float fresnel=pow(1.-sat(-dot(dir,n)),3.);
 if(body==3){
  a=max(vec3(.015),a-.27)*1.23+min(a,vec3(.27))*.96;
  a=pow(a,vec3(.96))*vec3(1.21,1.19,1.04);
  a=mix(a,vec3(.77,.29,.12),.12*smoothstep(.025,.16,a.r-a.g));
 }
 if(body==4)a=mix(a*vec3(.90,1.05,1.18),a*vec3(1.13,.64,.41),(1.-smoothstep(.23,.56,a.g))*.81);
 if(body==5)a*=vec3(1.06,1.02,.98);
 if(body==6)a*=vec3(1.10,1.015,.945);
 vec3 col=a*(night+(1.14*sun*term)*vec3(1.04,1.,.96));
 #if WORLD == 1
 // Light from the transformed Jupiter enters independently of solar
 // eclipses. The extended disc softens the terminator on the inner moons.
 float facing=dot(n,dawnLight);
 float day=smoothstep(-.13,.14,facing)*sqrt(sat(dot(materialN,dawnLight)*.94+.06));
 col+=dawnColor*a*day;
 #endif
 if(body==3){
   float hot=(1.-smoothstep(.034,.18,a.g))*smoothstep(.49,.68,terrain+rockNoise*.16);
   col+=vec3(1.,.215,.026)*hot;
   col+=vec3(.29,.16,.05)*fresnel*sun*.6;
 }
 return col;
}
#endif
#if WORLD == 3
// EXOPLANET
#elif WORLD == 4
// FRONTIER
#endif
#if VOLUME == 1 && (WORLD == 2 || WORLD == 3)
// JOVIAN_VOLUME
#elif VOLUME == 1 && WORLD == 0
// TERRESTRIAL_VOLUME
#endif
#if RINGED == 1
// RING_FIELD
#endif
void main(){
 clipStars(normalize(vRay));
 vec3 rd=modelSpace(normalize(vRay));
 vec3 dir=rd*vec3(1.,flatten,1.);
 float q=dot(eye,dir),a=dot(dir,dir);
 vec3 angular=vec3(0.);
 float disc=q*q-a*c;
 if(c>1.){
   angular=(moment*vec3(vScreen,1.))/length(vRay);
   disc=a-dot(angular,angular);
 }
 bool hit=disc>=0.&&q<0.&&c>=0.;
 #if RINGED == 1
 vec4 rings=ringView(rd,dir,angular,hit,disc);
 #endif
 bool gas=body==0||body==2||body==7||WORLD==4;
 float stretch=max(.1,giantScale);
 float depth=body==0?8500.:26400.*stretch;
 float top=body==0?106000.:365000.*stretch;
 #if WORLD == 4
 top=airTop;
 #endif
 bool inside=gas&&altitude<top;
 if(!hit&&!gas)discard;
 float closest=sqrt(max(0.,q<0.?1.-disc/a:c+1.));
 float limbHeight=max(0.,(closest-1.)*radius);
 if(!hit&&limbHeight>top){
   #if RINGED == 1
   if(rings.a>0.){gl_FragColor=vec4(rings.rgb*exposure,rings.a);return;}
   #endif
   discard;
 }
 float dist=hit?c/(-q+sqrt(max(0.,disc))):max(0.,-q/a);
 vec3 p=(c>1.&&q<0.)?(cross(dir,angular)-sqrt(max(0.,disc))*dir)/a:eye+dist*dir;
 #if VOLUME == 1 && (WORLD == 2 || WORLD == 3)
 // Below one bar a downward ray no longer intersects the reference
 // ellipsoid in front of the observer. Its closest point to the planet
 // centre can be thousands of km away, even inside a storm cloud.
 if(c<0.)p=eye;
 #endif
 vec3 n=earthNormal(p*vec3(1.,flatten,1.));
 float mu=dot(n,light);
 vec3 shadowPoint=p;
 #if VOLUME == 1 && (WORLD == 2 || WORLD == 3)
 // Sample ring and moon shadows at the local column during immersion.
 shadowPoint=mix(eye,p,smoothstep(9000.,105000.,altitude/stretch));
 #endif
 shadowPoint.y/=flatten;
 sunlit=illumination(shadowPoint);
 #if RINGED == 1
 sunlit*=ringLight(shadowPoint);
 #endif
 vec2 uv=uvmap(earthNormal(p));
 vec3 col=vec3(0.);float alpha=1.;
 if(hit){
   #if WORLD == 3
   col=otherPlanet(rd,p,n,uv,dist,mu);
   #elif WORLD == 4
   col=frontierSurface(rd,p,n,uv,dist,mu);
   #elif defined(NATIVE_EARTH)
   col=earth(rd,p,n,uv,dist,mu);
   #else
   if(body==0)col=earth(rd,p,n,uv,dist,mu);
   else if(body==2)col=jupiter(rd,p,n,uv,dist,mu);
   else col=rock(rd,n,uv,dist,mu);
   #endif
 }else{
   #if WORLD == 4
   vec4 haze=frontierLimb(rd,mu,limbHeight);
   col=haze.rgb;alpha=haze.a;
   #else
   float gasDepth=limbHeight/depth;
   float sun=smoothstep(-.23,.14,mu)*sunlit;
   float grazing=1.-exp(-5.4*exp(-gasDepth*.83));
   vec3 blue=mix(vec3(.015,.088,.29),vec3(.31,.71,1.02),exp(-gasDepth*.34));
   blue+=vec3(.39,.28,.18)*exp(-gasDepth*.84);
   float twilight=1.-smoothstep(.035,.22,abs(mu+.086));
   blue+=vec3(.89,.19,.018)*twilight*exp(-gasDepth*.48);
   #ifdef NATIVE_EARTH
   col=blue*(.072+.92*sun);
   #else
   col=(body==2?gasRim()*(.43+.58*exp(-gasDepth*.82)):blue)*(.072+.92*sun);
   if(body==7)col=mix(vec3(.23,.72,.92),vec3(.99,.74,.34),exp(-gasDepth*.88))*(.2+.8*sun);
   #endif
   alpha=grazing*(.5+.5*sun);
   if(q>0.)alpha*=(1.-smoothstep(0.,top,altitude));
   #endif
 }
 #if VOLUME == 1
 if(inside){
   #if WORLD == 4
   col=frontierAir(rd,col,hit,dist,alpha);
   #else
   float t=body==0?1.-smoothstep(20000.,98000.,altitude):1.-smoothstep(28000.,170000.,altitude/stretch);
   if(!hit)alpha=mix(alpha,1.,t);
   #if WORLD == 2 || WORLD == 3
   if(t>.001||altitude<60000.)col=giantSky(rd,col,hit,dist);
   if(!hit&&altitude>0.){
    // Let stars fade in front of the brightening limb before the
    // volume switches resolution. Preserve the gas's own radiance.
    float day=sunlit*smoothstep(-.21,.18,dot(normalize(eye),light));
    float extinction=(.66+.31*day)*(1.-smoothstep(122000.,290000.,altitude/stretch));
    float veiled=mix(alpha,1.,extinction);
    col*=alpha/max(.00001,veiled);
    alpha=veiled;
   }
   #elif WORLD == 0
   #ifdef NATIVE_EARTH
   // A missing surface under a valid blue sky would look like a patch
   // of featureless haze. Keep the fault visible to the pre-meter scan.
   uvec3 bits=floatBitsToUint(col)&uvec3(0x7f800000u);
   bool missing=any(equal(bits,uvec3(0x7f800000u)))||all(lessThanEqual(col,vec3(2./255.)));
   if(hit&&c>0.&&missing)col=vec3(0.);
   else
   #endif
   if(t>.001||altitude<60000.)col=lowerAir(rd,col,hit,dist);
   if(skyTransmission>0.){
    float trans=skyTransmission*t;
    col/=1.-trans;
    alpha*=1.-trans;
   }
   #endif
   #endif
 }
 #endif
 #if RINGED == 1
 if(rings.a>0.){
   alpha=rings.a+(1.-rings.a)*alpha;
   col=mix(col,rings.rgb,rings.a/alpha);
 }
 #endif
 col*=exposure;
 col+=(hash(gl_FragCoord.xy)-.5)/256.;
 gl_FragColor=vec4(clamp(col,0.,1.),alpha);
}
