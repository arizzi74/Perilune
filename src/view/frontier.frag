// The three companions of Gargantua. Each has its own material, relief and
// storm-tracer map. A wide, warm source represents the luminous disk.
uniform int frontierType;
uniform float airTop;
uniform float tidePhase;
uniform vec3 tideAxis;
uniform vec2 tideForm;
#define TIDAL (frontierType == 1)
#define GLACIAL (frontierType == 2)

vec3 mistColor(){
 return TIDAL?vec3(.54,.77,.94):GLACIAL?vec3(.77,.861,.925):vec3(.955,.765,.59);
}
vec3 skyColor(){
 return TIDAL?vec3(.094,.373,.647):GLACIAL?vec3(.212,.379,.549):vec3(.295,.47,.68);
}
float daylight(float mu){
 // A disk of appreciable angular size gives the inner planet long twilights.
 float r=TIDAL?.35:GLACIAL?.16:.11;
 return smoothstep(-r,r*.88,mu);
}
vec3 illuminant(float mu){
 return mix(vec3(1.,.51,.255),vec3(1.02,.98,.955),smoothstep(-.19,.25,mu));
}
vec4 frontierLimb(vec3 rd,float mu,float height){
 float depth=height/(TIDAL?7950.:GLACIAL?6780.:8850.);
 float day=daylight(mu+.065);
 float dusk=exp(-abs(mu+.076)*8.);
 float bloom=pow(sat(dot(rd,light)),3.);
 vec3 sky=mix(skyColor(),mistColor(),exp(-depth*.58));
 sky*=.046+.95*day;
 sky+=vec3(.94,.32,.066)*dusk*exp(-depth*.39);
 sky+=vec3(.76,.37,.18)*day*bloom*exp(-depth*.62);
 float optical=1.-exp(-5.4*exp(-depth*.96));
 return vec4(sky,optical*(.67+.33*day));
}

// Advect the storm field in longitude and latitude. Fade between overlapping
// parcel lifetimes so features never accumulate an arbitrary amount of shear.
vec2 windUV(vec2 uv,float age){
 float phi=PI*(uv.y-.5),lon=2.*PI*uv.x,t=weatherTime/dayLength;
 float belt=TIDAL?sin(phi*9.):GLACIAL?cos(13.*phi):cos(7.*phi);
 float speed=TIDAL?.152:GLACIAL?.084:.046;
 vec2 jet=vec2(speed*(.7*belt+.31*cos(phi*24.)),.023*cos(2.*lon+phi*2.+t));
 vec2 q=uv-jet*age;
 q.y+=.0016*cos(18.*phi+lon+t*1.7);
 q.x+=.0031*sin(6.*phi+2.*lon+t*.6);
 q=vortex(q,vec2(.159,.653),vec2(.05,.088),-age*3.1);
 q=vortex(q,vec2(.734,.356),vec2(.06,.099),age*2.7);
 return q;
}
float tracer(vec2 q){
 float a=readMap(albedo,q).b;
 float sharp=1.-smoothstep(.035,.48,length(fwidth(q*900.)));
 if(sharp>.001){
  vec2 field=q*vec2(4600.,2300.);
  float cell=fbm(field);
  float small=fbm(field*5.2+vec2(cell*3.1,-cell*2.3));
  a+=sharp*((cell-.5)*.49+(small-.5)*.27);
 }
 return sat(a);
}
float cover(vec2 uv,vec2 age,float blend){
 float a=tracer(windUV(uv,age.x));
 if(blend>.001)a=mix(a,tracer(windUV(uv,age.y)),blend);
 return smoothstep(TIDAL?.22:GLACIAL?.31:.46,TIDAL?.938:GLACIAL?.9:.985,a);
}
vec3 frontierSurface(vec3 dir,vec3 p,vec3 n,vec2 uv,float dist,float mu){
 float km=dist*radius*.001;
 float local=1.-smoothstep(80.,1600.,km);
 float day=daylight(mu);
 float grazing=1.-sat(-dot(n,dir));
 vec3 base=readMap(albedo,uv).rgb;
 vec3 east=normalize(vec3(-n.z,.000001,n.x)),north=normalize(cross(east,n));
 vec3 warm=illuminant(mu);
 vec3 stone;
 vec2 plane=uv*vec2(2.,1.);
 float medium=fbm(plane*3730.+base.g*.57);
 float micro=fbm(plane*31600.+vec2(1.,.54)*medium*2.6);
 float dust=(medium-.5)*.22+(micro-.5)*.26;
 vec2 texel=1./vec2(textureSize(albedo,0));
 float height=base.g+.095*dust;
 float pigment=base.r+dust;
 if(TIDAL){
  float green=smoothstep(.22,.91,pigment);
  stone=mix(vec3(.006,.053,.162),vec3(.015,.315,.413),green*.81);
  stone+=vec3(.024,.068,.054)*height;
  float foam=0.;
  // The travelling ridges use the same phase as the local water mesh.
  float phase=dot(n*radius,tideAxis)+tidePhase;
  float crest=.5+.5*cos(phase);
  float resolved=(1.-smoothstep(.24,1.66,fwidth(phase)))*(1.-smoothstep(42.,340.,km));
  vec3 gradient=tideAxis*tideForm.x*.5*tideForm.y*sin(phase)*pow(crest,tideForm.y-1.);
  vec3 choppy=(.019*(micro-.5)*east+.028*(medium-.5)*north);
  vec3 wave=normalize(n+resolved*(gradient-n*dot(n,gradient)+choppy));
  float glint=sat(dot(wave,normalize(light-dir)));
  float sheen=pow(glint,26.)*.37+pow(glint,268.)*.46+pow(glint,1320.)*.8;
  foam=pow(crest,tideForm.y*4.)*resolved*smoothstep(.21,.76,micro);
  stone=mix(stone,vec3(.54,.79,.87),foam*.49);
  stone*=.11+day*(.59+.47*sqrt(sat(dot(wave,light))));
  stone+=vec3(1.,.835,.61)*day*sheen*(.51+.91*grazing)*(.42+.64*height+.35*dust);
  stone+=skyColor()*(.029+.28*pow(grazing,4.))*(.1+.9*day);
 }else{
  // Resolve changing mountain shadows with a finite-difference normal on
  // the crustal map. Terrain detail near the surface uses the radar mesh.
  vec2 dx=vec2(texel.x,0.),dy=vec2(0.,texel.y);
  float sx=readMap(albedo,uv+dx).g-readMap(albedo,uv-dx).g;
  float sy=readMap(albedo,uv+dy).g-readMap(albedo,uv-dy).g;
  float ridge=length(vec2(sx,sy));
  vec3 normal=normalize(n-(east*sx+north*sy)*(GLACIAL?2.45:2.96));
  float direct=sat(dot(normal,light));
  if(GLACIAL){
   float ice=smoothstep(.108,.79,.58*pigment+.29*height+.14*medium);
   stone=mix(vec3(.019,.084,.144),vec3(.275,.472,.561),smoothstep(.032,.42,pigment));
   stone=mix(stone,vec3(.817,.891,.921),ice);
   stone=mix(stone,vec3(.14,.211,.277),.73*smoothstep(.17,.48,ridge));
   stone+=vec3(.12,.157,.18)*(micro-.46)*local;
   stone+=vec3(.15,.19,.25)*pow(sat(dot(normal,normalize(light-dir))),112.)*(1.-ice);
  }else{
   float shade=smoothstep(.12,.77,pigment);
   stone=mix(vec3(.185,.092,.073),vec3(.65,.296,.143),shade);
   stone=mix(stone,vec3(.927,.73,.507),smoothstep(.51,.89,pigment));
   stone=mix(stone,vec3(.339,.142,.082),.59*smoothstep(.18,.48,ridge));
   float strata=sin(height*99.+7.2*medium);
   stone*=.94+.08*strata+.19*micro;
   float salt=smoothstep(.66,.93,1.-height)*smoothstep(.53,.87,pigment);
   stone=mix(stone,vec3(.94,.874,.736),salt*.71);
  }
  float cavity=1.-.44*smoothstep(.117,.44,ridge);
  vec3 ambient=skyColor()*(.09+.23*day);
  stone*=cavity*(ambient+day*(.34+.87*sqrt(direct))*warm);
 }
 // Trace the cloud layer slightly above the surface for limb separation.
 // A second ray offset towards the disk casts soft shadows on the ground.
 float mixing;
 vec2 ages=weatherAge(weatherTime/dayLength,mixing);
 float shell=(GLACIAL?8600.:TIDAL?5900.:7100.)/radius;
 float tCloud=layerDist(dir,shell);
 vec3 cloudN=normalize(eye+dir*(tCloud>0.?tCloud:dist));
 vec2 uvC=uvmap(cloudN);
 float cloud=cover(uvC,ages,mixing);
 vec2 uvS=uvmap(normalize(p+light*(shell/max(.22,mu))));
 float shade=cover(uvS,ages,mixing);
 vec2 toward=uvmap(normalize(cloudN+light*.005));
 float slope=cloud-cover(toward,ages,mixing);
 float cloudDay=daylight(dot(light,cloudN)+.044);
 float high=readMap(albedo,uvC-vec2(weatherTime*1.42e-6,.035)).b;
 float cirrus=smoothstep(.42,.91,high)*smoothstep(.43,.72,medium);
 vec3 cloudColor;
 float density;
 if(GLACIAL){
  // Separate the moving bright fronts from the darker glacial basins.
  // The inclined disk illuminates the banks from above and one side.
  float face=sat(.54+1.14*slope+.33*cloud+.24*(micro-.5));
  cloudColor=mix(vec3(.28,.413,.567),vec3(.956,.966,.963),face);
  cloudColor*=.056+cloudDay*(.77+.31*sqrt(sat(mu)))*warm;
  density=smoothstep(.068,.83,cloud)*.957;
 }else{
  float shading=sat(.51+slope*.81+cloud*.29+.27*(medium-.5));
  vec3 cold=mix(vec3(.25,.36,.484),vec3(.996,.984,.973),shading);
  cloudColor=(TIDAL?cold:cold*vec3(1.07,.914,.78));
  cloudColor*=.056+cloudDay*(.73+.47*sqrt(sat(mu)))*warm;
  density=(1.-exp(-2.87*pow(cloud,1.46)))*(TIDAL?1.:.62);
 }
 float lofty=smoothstep(5300.,19100.,altitude);
 stone*=1.-.55*shade*lofty;
 stone=mix(stone,cloudColor,density*lofty);
 stone=mix(stone,vec3(.835,.89,.939)*(.057+.96*cloudDay),cirrus*(GLACIAL?.32:.23)*lofty);
 // Diffuse atmospheric radiance comes from the same warm extended disk.
 float optical=1.-exp(-(GLACIAL?.124:TIDAL?.115:.093)*min(1.,km/17.)/max(.052,1.-grazing));
 vec3 air=mix(skyColor(),mistColor(),smoothstep(.64,1.,grazing));
 air*=.065+.93*daylight(mu+.05);
 air+=vec3(.61,.248,.057)*exp(-9.*abs(mu+.09))*grazing;
 air+=vec3(.11,.18,.23)*pow(grazing,11.)*day*(GLACIAL?smoothstep(18000.,88000.,altitude):1.);
 return mix(stone,air,optical);
}
#if VOLUME == 1
// Mann's elevated ice banks. The cloud fields follow the rotating planet,
// with a slow zonal drift. All distances in this integral are in km.
vec2 shelfMap(vec3 foot){
 return vec2(foot.x+.44*foot.y,foot.z+.23*foot.y);
}
// Signed depth of the core. The underside follows the local vertical.
// Streaks hang beneath the main deck, extending below the inversion.
float iceField(vec3 p,float r,float weatherHere,out float mist){
 float z=length(p)-r;
 vec3 foot=p*(r/(r+z));
 vec2 q=shelfMap(foot);
 vec2 bank=textureLod(droplets,foot*.011,0.).rg;
 vec4 tier=textureLod(randomMap,(q*.195+bank.g*.57)/256.,0.);
 vec4 finger=textureLod(randomMap,(q*vec2(.83,.58)+tier.rg*.92)/256.,0.);
 float cloud=.34*bank.r+.21*bank.g+.32*tier.r+.13*tier.g+.12*(weatherHere-.5);
 vec2 shear=vec2(.51,-.36)*max(0.,z-4.6);
 vec4 shard=textureLod(randomMap,(q*vec2(2.83,1.65)+finger.rb*1.14+shear)/256.,0.);
 float neck=bank.g*.29+tier.a*.39+finger.r*.32;
 float pendant=.69*(1.-abs(2.*finger.b-1.))+.31*shard.g;
 float reach=sat(1.92*neck-.38);
 float upper=7.05+2.39*tier.b+.88*bank.g+1.06*finger.g+.58*shard.a;
 float lower=6.78-2.87*reach-1.31*pendant-.58*finger.g-.38*shard.b;
 float face=(cloud-.563)*13.+.46*(z-5.8)+.81*(finger.r-.5)+.47*(shard.a-.5);
 float depth=min(min(z-lower,upper-z),face);
 // Diffuse crystals surround the denser threshold. Narrow virga fall
 // through the inversion and thin strata pass between isolated banks.
 float edge=smoothstep(-1.43,.17,depth);
 float fine=smoothstep(-2.31,.0,depth)*(.22+.78*shard.r);
 float stratum=abs(z-6.2-(bank.g-.5)*2.87-(tier.b-.5)*1.33);
 float veil=(1.-smoothstep(.19,1.83,stratum))*(.31+.69*finger.a);
 float plumes=abs(z-4.37-(tier.g-.5)*1.13-(bank.g-.5)*.81);
 float thread=(1.-smoothstep(.03,.93,plumes))*smoothstep(.27,.83,finger.b);
 mist=.14*edge+.23*fine+.145*veil+.203*thread;
 return depth;
}
float iceDepth(vec3 p,float r,float weatherHere){
 float mist;
 return iceField(p,r,weatherHere,mist);
}
vec4 iceBanks(vec3 rd,float h,float r,float nearKm,float farKm,
              float weatherHere,float day,float dusk){
 mat2 drift=turn(-weatherTime*(.014/r));
 vec3 origin=normalize(eye)*(r+h),sun=light;
 origin.xz=drift*origin.xz;
 rd.xz=drift*rd.xz;
 sun.xz=drift*sun.xz;
 float cs=sat(dot(rd,sun));
 float glow=pow(cs,4.)*.36+pow(cs,20.)*.52;
 vec3 haze=mistColor()+vec3(.16,.104,.045)*glow;
 // Integrate thin mist with actual segment lengths, taking smaller steps
 // at the steep walls. Stop when the ray reaches the first dense bank.
 int steps=detail?29:19;
 float optical=0.,distanceKm=nearKm,last=nearKm,depth=-2.,hazeHere=0.,edge=0.;
 float fogScale=.391-.216*smoothstep(.78,.97,cs);
 for(int i=0;i<29;i++){
  if(i>=steps||distanceKm>=farKm)break;
  depth=iceField(origin+rd*distanceKm,r,weatherHere,edge);
  if(depth>0.)break;
  optical+=(edge+hazeHere)*.5*(distanceKm-last);
  hazeHere=edge;
  last=distanceKm;
  distanceKm+=max((detail?.206:.32)+distanceKm*.023,-depth*.51);
 }
 if(depth>0.&&distanceKm>last){
  // Refine the last interval for a stable, sub-step edge as the pilot
  // passes from one side of the layer to the other. Retain the full
  // length from the last mist sample for the final optical integral.
  float lo=last,t=distanceKm;
  for(int j=0;j<5;j++){
   float mid=.5*(lo+t);
   if(iceDepth(origin+rd*mid,r,weatherHere)>0.)t=mid;
   else lo=mid;
  }
  distanceKm=t;
  optical+=(edge+hazeHere)*.5*(distanceKm-last);
 }
 float transmission=exp(-optical*fogScale);
 vec3 crystal=vec3(.66,.764,.854)+vec3(.228,.177,.125)*glow;
 vec3 paint=crystal*(1.-transmission);
 float opacity=1.-transmission;
 if(depth>0.){
  // Sample towards the disk at two scales for light leaking around
  // ridges, then probe ahead to retain some transmission at thin edges.
  vec3 p=origin+rd*distanceKm;
  float z=length(p)-r;
  vec3 up=p/(r+z);
  vec2 q=shelfMap(up*r);
  float nearShade=iceDepth(p+sun*.38,r,weatherHere);
  float farShade=iceDepth(p+sun*2.15,r,weatherHere);
  float local=sat(.49-nearShade*1.12);
  float thickness=iceDepth(p+rd*.79,r,weatherHere);
  float frostDepth=smoothstep(-.39,.33,thickness);
  float penumbra=sat(.44-farShade*.33);
  float scatter=sat((z-2.45)*.106);
  vec2 frost=textureLod(droplets,p*.093,0.).rg;
  vec4 veil=textureLod(randomMap,(q*vec2(2.15,4.7)+vec2(.57,.023)*z+frost)/256.,0.);
  vec4 grain=textureLod(randomMap,(q*vec2(9.8,17.)+vec2(.39,.75)*z+veil.rg*1.41)/256.,.35);
  float fluting=1.-abs(veil.a*2.-1.);
  float fineScale=clamp(distanceKm*.07-.34,0.,2.);
  vec4 thread=textureLod(randomMap,(q*vec2(34.8,56.7)+vec2(3.2,.37)*z+1.17*grain.rb)/256.,fineScale);
  float vane=abs(thread.b*2.-1.);
  float rime=textureLod(droplets,p*.65+frost.r*.082,fineScale).g;
  float rim=frost.g*.42+veil.r*.23+grain.g*.12+fluting*.11+.12*rime;
  float diffuse=sat(.38*local+.43*penumbra+.28*scatter+.63*(rim-.46));
  vec3 col=mix(vec3(.056,.118,.185),vec3(.61,.745,.809),diffuse);
  col+=vec3(.353,.259,.196)*(diffuse*diffuse+glow*.42*penumbra);
  col+=vec3(.092,.116,.127)*(vane-.52)*(.31+.63*grain.r);
  col+=vec3(.37,.4,.452)*((frost.r-.5)*.49+(veil.r-.5)*.23+(grain.b-.5)*.18);
  col+=vec3(.18,.185,.193)*(rime-.5)/(1.+.45*distanceKm);
  col=mix(crystal,col,.671+.329*frostDepth);
  col=mix(col,haze,1.-exp(-distanceKm*.024));
  col=mix(crystal,col,smoothstep(.02,1.54,distanceKm));
  float weight=transmission*(.39+.607*frostDepth);
  paint+=col*weight;
  opacity+=weight;
 }
 paint*=.052+.99*day;
 paint+=dusk*vec3(.32,.147,.041)*opacity;
 return vec4(paint,opacity);
}
// Curved near-surface rays retain a view of the distant sky through a
// translucent atmosphere. Trace a separate body-fixed moving cloud deck.
vec3 frontierAir(vec3 rd,vec3 col,bool hit,float dist,inout float alpha){
 float r=radius*.001,h=max(.001,altitude*.001),stop=dist*r;
 vec3 n=normalize(eye);
 float vertical=dot(n,rd),sunEl=dot(n,light),ca=sat(dot(rd,light));
 float day=daylight(sunEl+.076),dusk=exp(-abs(sunEl+.052)*6.);
 float veil=exp(-h/(GLACIAL?6.75:TIDAL?8.:9.4));
 float horizon=exp(-abs(vertical)*5.5);
 float amount=1.-smoothstep(18.,39.,h);
 if(GLACIAL&&!hit){
  // The horizon is depressed below the local horizontal in flight.
  // Opaque air at the limb hides background stars. Shorter paths retain
  // a direct view of the disk through gaps in the ice.
  float elevation=max(0.,vertical+sqrt(2.*h/r));
  float horizonAir=exp(-4.3*elevation);
  vec3 high=mix(vec3(.069,.156,.262),vec3(.258,.432,.589),sqrt(veil));
  vec3 sky=mix(high,mistColor(),horizonAir);
  sky*=.056+.936*day;
  sky+=vec3(.91,.303,.064)*dusk*horizonAir*(.25+.75*ca);
  sky+=vec3(.393,.241,.124)*day*pow(ca,9.)*smoothstep(.0,.27,elevation);
  float glare=smoothstep(.803,.977,ca)*smoothstep(.14,.46,elevation);
  float optical=mix(.055+.926*day,.199,glare);
  optical=mix(optical,1.,horizonAir);
  col=mix(col,sky,amount);
  alpha=mix(alpha,optical,amount);
 }else if(!hit){
  float depth=min(12.,1./max(.05,vertical+.095));
  float haze=(1.-exp(-.51*depth*veil))*(.22+.78*day);
  float air=1.-exp(-.142*depth*veil);
  vec3 sky=mix(skyColor(),mistColor(),.12+.94*horizon);
  sky*=.066+.913*day;
  sky+=vec3(.9,.294,.041)*dusk*horizon*(.25+.75*ca);
  sky+=vec3(.512,.26,.106)*day*pow(ca,8.);
  float a=mix(haze,alpha,(1.-smoothstep(-.28,-.05,vertical)));
  float clearHole=smoothstep(TIDAL?.46:.899,TIDAL?.88:.991,ca);
  a+=(1.-a)*day*veil*(.921-.865*clearHole);
  clearHole*=.27;
  a=max(air,a*(1.-clearHole));
  col=mix(col,sky,amount*smoothstep(-.31,-.02,vertical));
  alpha=mix(alpha,a,amount);
 }else{
  float glow=1.-exp(-min(stop,260.)*veil*(GLACIAL?.027:.045));
  vec3 mist=mistColor()*(.06+.92*day);
  mist+=vec3(.43,.176,.04)*dusk*(.28+ca*.72);
  col=mix(col,mist,amount*glow*(.54+.33*horizon));
  if(GLACIAL)col=mix(col,mist,.69*amount*smoothstep(38.,123.,stop));
 }
 float influence=GLACIAL?1.-smoothstep(10.,17.8,h):1.-smoothstep(7.,21.,h);
 if(influence<.002)return col;
 float base=GLACIAL?2.12:TIDAL?.87:2.9;
 float top=GLACIAL?12.4:TIDAL?8.7:9.1;
 // Bound the integration by the two concentric cloud shells. At low sun
 // angles most of a tangent ray lies below the deck, in clear air.
 float lo=base-.31,along=(r+h)*vertical;
 float outer=along*along+(top-h)*(2.*r+top+h);
 if(outer<=0.||vertical>=0.&&h>top||hit&&h<lo)return col;
 float start=max(0.,-along-sqrt(outer));
 float end=min(hit?stop:146.,-along+sqrt(outer));
 float inner=along*along+(lo-h)*(2.*r+lo+h);
 if(inner>0.){
  if(h<lo)start=max(start,-along+sqrt(inner));
  else if(-along>sqrt(inner))end=min(end,-along-sqrt(inner));
 }
 end=min(end,start+116.);
 if(end<=start+.001)return col;
 float w;
 vec2 ages=weatherAge(weatherTime/dayLength,w);
 vec2 pc=uvmap(n);
 float weatherHere=mix(textureLod(albedo,windUV(pc,ages.x),0.).b,textureLod(albedo,windUV(pc,ages.y),0.).b,w);
 if(GLACIAL){
  vec4 bank=iceBanks(rd,h,r,start,end,weatherHere,day,dusk)*influence;
  float behind=alpha*(1.-bank.a);
  alpha=behind+bank.a;
  return (bank.rgb+col*behind)/max(.0001,alpha);
 }
 vec3 east=normalize(vec3(-n.z,.000001,n.x));
 vec3 wind=east*(TIDAL?.029:.009)*weatherTime;
 vec4 jitter=textureLod(rayOffsets,gl_FragCoord.xy/64.,0.)-.5;
 float fade=0.;
 vec3 lit=vec3(0.);
 int samples=detail?22:14;
 float stepKm=(end-start)/float(samples);
 float mip=clamp(log2(1.+stepKm*.36),0.,1.4);
 float massWeight=1.-.52*smoothstep(1.3,6.,stepKm);
 for(int i=0;i<22;i++){
  if(i>=samples||fade>.989)break;
  float t=(float(i)+.5+.34*jitter[i&3])/float(samples);
  float distanceKm=mix(start,end,t);
  float level=h+vertical*distanceKm+.5*distanceKm*distanceKm*(1.-vertical*vertical)/r;
  if(level<base-.31||level>top)continue;
  vec3 p=(n*(r+h)+rd*distanceKm-wind)*.144;
  vec2 shape=textureLod(droplets,p*.22,mip).rg;
  float lift=noise3(p*.49+shape.r*.32);
  float mass=mix(lift,noise3(p*1.48+lift*.62),massWeight);
  float fingers=textureLod(droplets,p*.97+mass*.31,mip+.32).g;
  float curve=.29*lift+.23*mass+.25*shape.r+.128*shape.g+.102*fingers;
  float strength=sat((curve-.556+.151*weatherHere)*6.8);
  float cloudTop=mix(base+1.12,top,sat(lift+.37*mass-.16));
  float edge=smoothstep(base-.28,base+.49,level)*(1.-smoothstep(cloudTop-1.11,cloudTop+.22,level));
  float density=strength*edge;
  if(density<.001)continue;
  float shade=noise3(p*.49+shape.r*.32+light*.21);
  float penumbra=textureLod(droplets,p*.22+light*.064,mip).r;
  float diffuse=sat(.44+(lift-shade)*1.26+(shape.r-penumbra)*1.11+.31*(fingers-.45)+.58*(level/max(1.,cloudTop)-.5));
  vec3 paint=mix(vec3(.183,.253,.34),vec3(1.,.987,.948),diffuse);
  paint*=TIDAL?vec3(.96,.986,1.):vec3(1.01,.886,.746);
  paint=mix(paint,mistColor(),1.-exp(-distanceKm*.015));
  paint*=.052+.99*day;
  paint+=dusk*vec3(.28,.11,.025)*diffuse;
  float coverage=(1.-fade)*(1.-exp(-density*stepKm*(TIDAL?1.1:.42)));
  fade+=coverage;
  lit+=paint*coverage;
 }
 // Composite premultiplied air and clouds, then hand Three a straight alpha.
 // Near the immense hot disk, some direct radiance still transmits
 // through the ocean world's thinner, forward-scattering overcast.
 if(TIDAL)influence*=1.-.33*smoothstep(.49,.98,ca)*day;
 float through=1.-fade*influence;
 float a=1.-(1.-alpha)*through;
 col=(col*alpha*through+lit*influence)/max(.0001,a);
 alpha=a;
 return col;
}
#endif

