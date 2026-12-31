// Single scattering on a curved Earth in km. The sunward integral (including
// the Earth's shadow) is tabulated offline, the viewing path is integrated
// here. Ground texture and the rest of the sky are display-referred.
uniform sampler2D solarDepth;
uniform float launchWeather;
float skyTransmission=0.;
vec3 transparency(float h,float mu){
 vec2 uv=vec2(.5+.5*sign(mu)*sqrt(abs(mu)),sqrt(clamp(h/106.,0.,1.)));
 vec3 s=textureLod(solarDepth,(uv*vec2(383.,95.)+.5)/vec2(384.,96.),0.).rgb;
 return s*s;
}
vec3 skyRadiance(vec3 rd,vec3 n,vec3 underside,float h,float elev,float path,bool hit){
 const vec3 R=vec3(.005802,.013558,.0331);
 const vec3 O=vec3(.000650,.001881,.000085);
 const float M=.003996;
 float ca=clamp(dot(rd,light),-1.,1.);
 float sunH=dot(n,light);
 float day=smoothstep(-.125,.13,sunH)*sunlit;
 float phaseR=.0596831*(1.+ca*ca);
 float phaseM=.0286479/pow(max(.04,1.64-1.6*ca),1.5);
 float rv=6371.+h;
 float halfB=rv*elev;
 float stop=sqrt(max(0.,halfB*halfB+(106.-h)*(12848.+h)))-halfB;
 if(hit)stop=min(stop,path);
 // More samples near the dense end of the path. Midpoint integration and
 // per-band transmittance keep the near-horizon color stable at altitude.
 float bias=clamp(elev*8.,-1.,1.)*.92;
 int steps=detail?13:8;
 vec3 through=vec3(1.);
 vec3 sky=vec3(0.);
 float last=0.;
 for(int i=1;i<=13;i++){
  if(i>steps)break;
  float u=float(i)/float(steps);
  float limit=stop*u*(1.-bias*(1.-u));
  float t=.5*(last+limit);
  float ds=limit-last;
  last=limit;
  float r=sqrt(max(1.,rv*rv+t*(2.*halfB+t)));
  float alt=max(0.,r-6371.);
  float solar=clamp((rv*sunH+t*ca)/r,-1.,1.);
  float air=exp(-alt*.125),dust=exp(-alt/1.2);
  float ozone=max(0.,1.-abs(alt-25.)/15.);
  vec3 ray=R*air;
  vec3 ext=ray+.008396*dust+ozone*O;
  vec3 attenuation=exp(-.5*ds*ext);
  vec3 incoming=transparency(alt,solar)*sunlit;
  vec3 diffuse=vec3(.009,.013,.024)*day;
  vec3 lightScat=incoming*(phaseR*ray+M*phaseM*dust)+diffuse*(ray+M*dust);
  through*=attenuation;
  sky+=ds*through*lightScat;
  through*=attenuation;
 }
 sky*=vec3(12.6,13.8,15.2);
 if(!hit){
  // Transmit the catalogue and distant Moon along clear nocturnal rays.
  // Sky radiance remains in the foreground. Weather below can occlude it.
  skyTransmission=.82*through.g*(1.-smoothstep(-.19,-.045,sunH));
  float bend=bendAir(rv/6371.,halfB/6371.);
  vec3 incomingRay=normalize(rd-(n-elev*rd)*(bend/max(.01,sqrt(max(0.,1.-elev*elev)))));
  float disk=1.-smoothstep(.0041,.0051,length(incomingRay-light));
  sky+=vec3(1.,.925,.8)*sunlit*through*(disk*7.5+.25*earthPow(max(0.,ca),280.));
 }
 vec3 result=(1.-exp(-sky));
 if(hit)result+=underside*underside*through;
 float airglow=exp(-abs(elev)*6.)*(1.-day);
 result+=vec3(.00021,.00058,.0013)*(1.-through)+vec3(.00046,.00174,.0023)*airglow;
 return sqrt(max(vec3(0.),result));
}

// LAUNCH_SITE
vec3 lowerAir(vec3 rd,vec3 color,bool hit,float dist){
 vec3 n=normalize(eye*vec3(1.,1./flatten,1.));
 float v=clamp(dot(rd,n),-1.,1.);
 float day=smoothstep(-.12,.20,dot(n,light))*sunlit;
 float altitudeKm=max(0.,altitude*.001);
 float path=dist*radius*.001;
 float blend=1.-smoothstep(27.,98.,altitudeKm);
 if(blend<.002)return color;
 vec3 sky=skyRadiance(rd,n,color,altitudeKm,v,path,hit);
 if(launchWeather>.5)return mix(color,coastalAir(rd,n,sky,altitudeKm,v,path,hit),blend);
 float nearCloud=1.-smoothstep(9.,29.,altitudeKm);
 if(nearCloud<.002||v>=0.&&altitudeKm>14.)return mix(color,sky,blend);
 // Integrate a weather-dependent layer with small cumulus features and
 // self-shading. Coordinates are body-fixed to avoid sliding over the ground.
 vec3 base=n*(radius*.001+altitudeKm);
 float cloudMix;
 vec2 cloudAges=weatherAge(weatherTime/(dayLength*1.14),cloudMix)*1.14;
 vec2 cloudPos=uvmap(n);
 vec3 vortexHere=cycloneOffset(cloudPos);
 bool tropical=dot(vortexHere.xy,vortexHere.xy)<1.86;
 float ceiling=tropical?14.:10.;
 if(v>=0.&&altitudeKm>ceiling)return mix(color,sky,blend);
 float weatherHere=mix(textureLod(weather,earthDrift(cloudPos,cloudAges.x),0.).x,textureLod(weather,earthDrift(cloudPos,cloudAges.y),0.).x,cloudMix);
 float start=max(0.,v>.011?(.49-altitudeKm)/v:(altitudeKm-ceiling)/max(-v,.02));
 float stop=min(hit?path:145.,start+min(130.,ceiling/max(abs(v),.075)));
 if(v<-.035)stop=min(stop,(altitudeKm-.4)/-v+1.);
 if(v>.01)stop=min(stop,(ceiling-altitudeKm)/v);
 vec3 east=normalize(vec3(-n.z,.000001,n.x));
 vec3 north=normalize(cross(east,n));
 vec2 across=vec2(dot(east,rd),dot(north,rd))/cycloneKm;
 if(tropical&&dot(vortexHere.xy,vortexHere.xy)<.0016){
  // Step across the eyewall rather than spending most of the samples
  // in the clear column overhead or the opaque rainbands behind it.
  float a=dot(across,across),b=dot(across,vortexHere.xy);
  float c=dot(vortexHere.xy,vortexHere.xy)-.0009;
  float enter=(-b+sqrt(max(.0,b*b-a*c)))/max(.0000001,a);
  if(c<0.)start=max(start,enter);
  stop=min(stop,start+33.);
 }
 if(stop<start+.001)return mix(color,sky,blend);
 vec4 jitter=textureLod(rayOffsets,gl_FragCoord.xy/64.,0.)-.5;
 float alpha=0.;vec3 cloudcol=vec3(0.);
 int samples=detail?25:15;
 // Long slant paths reveal discrete layers if the same set of planes
 // intersects each cloud. Spend the extra taps on that narrow band.
 if(stop-start>47.)samples+=detail?5:3;
 float stepKm=(stop-start)/float(samples);
 vec4 tropicalField=vec4(0.);
 if(tropical){
  tropicalField=cycloneCloud(vortexHere,1.);
  weatherHere=mix(weatherHere,tropicalField.y,tropicalField.x);
 }
 #ifdef PERILUNE_NATIVE
 vec3 advected=advectedWeather(cloudPos);
 weatherHere=advectedCloud(weatherHere,advected.x+.24*advected.y);
 #endif
 vec3 wind=east*earthJet(asin(clamp(n.y,-1.,1.)))*.001;
 // The global cover above follows the orbital time-lapse. Carry nearby
 // droplets with the physical wind so they move continuously past the ship.
 float skyTime=simTime*.001;
 vec3 drift=wind*simTime;
 for(int i=0;i<30;i++){
   if(i>=samples||alpha>.987)break;
   // Concentrate the steps near the camera on a long horizon ray.
   float shift=fract(jitter[i&3]+float(i)*.618034)-.5;
   float phase=(float(i)+.5+mix(.28,.52,smoothstep(.64,3.8,stepKm))*shift)/float(samples);
   float weight=.72*smoothstep(14.,106.,stop-start)*(1.-smoothstep(2.,11.,altitudeKm));
   float t=start+(stop-start)*phase*(1.+weight*(phase-1.));
   float width=stepKm*(1.+weight*(2.*phase-1.));
   float h=altitudeKm+v*t+(.5/6371.)*t*t*(1.-v*v);
   if(h<.49||h>ceiling)continue;
   float wall=0.,eyeClear=1.;
   if(tropical){
    float r=length(vortexHere.xy+t*across);
    wall=exp(-sq((r-.071-h*.0017)/.046));
    eyeClear=smoothstep(.03,.065,r);
   }
   vec3 pp=(base+rd*t-drift)*.16;
   pp.y+=.19*sin(skyTime*1.4+pp.x*.42);
   float cell=noise3(pp*.44);
   float mass=noise3(pp*1.12+cell*.61);
   float bubble=noise3(pp*3.48+mass*1.9+vec3(skyTime*.5,skyTime*1.5,0.));
   vec3 cu=pp*.251+vec3(.047*mass,.024*bubble,.02*cell);
   vec2 plumes=textureLod(droplets,cu,clamp((width-.92)*.27,0.,1.75)).rg;
   float fibers=detail?textureLod(droplets,cu.zxy*4.+.061*bubble,clamp(t*.022,0.,3.)).g:plumes.g;
   float chaos=.398*cell+.21*mass+.098*bubble+.169*plumes.r+.085*plumes.g+.04*fibers;
   float top=2.1+6.*smoothstep(.29,.82,cell)+2.4*(mass-.48);
   top+=1.17*(plumes.r-.5)+.83*(plumes.g-.5);
   #ifdef PERILUNE_NATIVE
   float nativeWeight=1.-smoothstep(27.,116.,t);
   vec3 nativeCoord=1.48*cu+vec3(.37,.13,.61);
   float nativeMip=clamp(log2(max(1.,width*2.7)),0.,4.);
   vec4 billows=textureLod(nativeCloudVolume,nativeCoord,nativeMip);
   chaos+=nativeWeight*(.148*(billows.r-.5)-.123*(billows.g-.5)+.067*(billows.b-.5));
   top+=nativeWeight*(1.12*(billows.r-.5)+.39*(billows.b-.5));
   #endif
   float baseCloud=.96+(bubble-.45)*.38;
   if(tropical){
    top=mix(top,11.7+3.4*(bubble-.45)+4.*(cell-.5),wall);
    baseCloud-=.42*wall;
   }
   float layer=smoothstep(baseCloud,baseCloud+.72,h)*(1.-smoothstep(top-1.31,top+.58,h));
   float density=layer*eyeClear*sat((chaos-.558+.15*weatherHere+.18*wall)*7.1);
   if(density<.001)continue;
   float occluder=noise3(pp*.44+light*.174);
   float occludingMass=noise3(pp*1.12+cell*.61+light*.37);
   vec2 shadow=textureLod(droplets,cu+light*.063,0.).rg;
   #ifdef NATIVE_EARTH
   float relativeHeight=h/max(.49,top);
   #else
   float relativeHeight=h/top;
   #endif
   float shade=sat(.50+1.24*(cell-occluder)+1.05*(mass-occludingMass)+.22*(bubble-.5)+.49*(relativeHeight-.61)
    +.79*(plumes.r-shadow.r)+.23*(plumes.g-shadow.g)+.14*(fibers-.5));
   #ifdef PERILUNE_NATIVE
   if(nativeWeight>.008){
    vec4 sunward=textureLod(nativeCloudVolume,nativeCoord+.088*light,nativeMip+.21);
    float relief=.81*(billows.r-sunward.r)-.39*(billows.g-sunward.g);
    float bounced=.19*(.5-sunward.a)*billows.g;
    shade=sat(shade+nativeWeight*(relief+bounced-.17*(sunward.a-.5)+.09*(billows.b-.5)));
   }
   #endif
   vec3 paint=mix(vec3(.257,.326,.403),vec3(1.,.983,.95),shade);
   float curling=detail?fibers:plumes.g;
   float backlight=earthPow(sat(dot(light,rd)),9.);
   paint+=vec3(.166,.144,.123)*backlight*smoothstep(.56,.96,shade);
   paint*=.86+.262*curling;
   paint=mix(paint,vec3(.761,.839,.94),1.-exp(-t*.016));
   paint*=.052+.99*day;
   paint+=vec3(.09,.052,.022)*exp(-abs(dot(light,n))*6.)*shade;
   float opacity=(1.-alpha)*(1.-exp(-density*width*1.47));
   cloudcol+=opacity*paint;alpha+=opacity;
 }
 skyTransmission*=1.-alpha*nearCloud;
 sky=sky*(1.-alpha*nearCloud)+cloudcol*nearCloud;
 return mix(color,sky,blend);
}
