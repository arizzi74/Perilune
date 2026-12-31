// The integrator supplies the local pressure and temperature. Distances
// below are km divided by the ratio of this planet's scale height to that
// of Jupiter. Solar and thermal terms are display-referred approximations.
uniform float storm;
uniform float airTemperature;
uniform float windPhase;
uniform float airSweep;

// Polygonal channels, with each successive scale deflecting the leader by
// less. Their position only changes between events, never between frames.
float kink(float t,float seed){
 vec2 p=vec2(t*6.,seed);
 float v=textureLod(randomMap,p/256.,0.).r-.5;
 v+=.45*(textureLod(randomMap,(p*3.4+seed)/256.,0.).g-.5);
 v+=.19*(textureLod(randomMap,(p*12.+seed)/256.,0.).b-.5);
 return v;
}
float lineDistance(vec2 p,vec2 a,vec2 b){
 vec2 d=b-a;
 return length(p-a-d*sat(dot(p-a,d)/dot(d,d)));
}
float trunk(float t,float seed){return .31*kink(t,seed)+.16*(t-.5);}
float forkDistance(vec2 p,float seed){
 p.y=.5-p.y;
 // Project onto a segment instead of testing horizontal distance at a
 // single height. Even the steepest bends remain connected on mobile.
 float t=clamp(floor(p.y*96.),0.,95.)/96.;
 float u=t+1./96.;
 float closest=lineDistance(p,vec2(trunk(t,seed),t),vec2(trunk(u,seed),u));
 // Subordinate branches share the exact trunk position at their roots.
 for(int i=0;i<3;i++){
  float side=i==1?-1.:1.;
  float root=(17.+17.*float(i))/96.;
  float span=.245+.055*float(i);
  float q=clamp(floor((p.y-root)*32./span),0.,31.)/32.;
  float r=q+1./32.,key=seed+7.*float(i+1);
  float origin=trunk(root,seed);
  vec2 a=vec2(origin+side*q*(.278+.187*kink(q,key)),root+q*span);
  vec2 b=vec2(origin+side*r*(.278+.187*kink(r,key)),root+r*span);
  closest=min(closest,lineDistance(p,a,b)*(1.72+q*2.7)+q*q*.011);
 }
 return closest;
}
// One storm complex in each sector. Resolve the channel in an upright
// plane inside the cloud volume. The marcher separately integrates light
// from this discharge and attenuates the core through foreground cloud.
vec4 discharge(vec3 ray,float z,float bars,out float strikeDepth){
 float event=floor(time/4.5);
 float interval=2.*PI/5.;
 // Stagger the storm belts so the first active cell is within the narrow
 // portrait descent view. The aligned poles in the survey systems give
 // those descents a shared initial bearing, even across weather types.
 // Turning away still leaves the bolt fixed in the sky.
 bool aligned=axisY.y>.9999;
 float phase=giantType==1||giantType==2?.59:.467;
 if(aligned)phase=giantType==5?.146:.057;
 float az=atan(ray.y,ray.x+1.e-7)+mod(phase+.91*event,2.*PI);
 float sector=floor(az/interval+.5);
 vec3 seed=textureLod(randomMap,vec2(mod(sector,5.)*37.4,event*13.8+float(giantType)*37.9)/256.,0.).rgb;
 float angle=az-sector*interval+.19*(seed.x-.5);
 float weight=1.-smoothstep(.325,.498,abs(az/interval-sector));
 float lateral=sin(angle)*length(ray.xy);
 float radial=max(.01,cos(angle)*length(ray.xy));
 float depth=mix(8.,23.,seed.x);
 float lift=clamp(-z*.008-.104,-.54,.15)+.37*(seed.y-.5);
 strikeDepth=depth/radial;
 vec2 p=(vec2(lateral,ray.z)/radial-vec2(0.,lift))/(.51+.27*seed.z);
 p=turn(1.03*(seed.z-.5))*p;
 p.x*=seed.y>.5?1.:-1.;
 float glow=exp(-2.65*sq(p.x)-1.12*sq(p.y));
 float spark=0.;
 if(abs(p.x)<.65&&abs(p.y)<.64&&bars<115.){
  // Several survey worlds share a cloud profile. Use the local scale
  // height to give the flash independent branches on each one.
  float d=forkDistance(p,seed.y*253.4+(aligned?giantScale*37.:0.));
  float taper=1.-smoothstep(.26,.53,abs(p.y));
  // A core, an ionized sheath and a diffuse bloom. The sharp component
  // decays more quickly than the surrounding luminous vapor.
  spark=(2.06*exp(-d*492.)+.71*exp(-d*138.)+.21*exp(-d*29.))*taper*storm;
  spark*=1.-smoothstep(27.,115.,bars);
 }
 return vec4(spark,glow,depth,weight*mix(.61,1.,seed.z));
}
// Use the same highlight response for clear, tangent and cloudy paths.
// Switching tone curves at the top shell draws an artificial horizon.
vec3 columnResponse(vec3 color){
 float peak=max(color.r,max(color.g,color.b));
 return color/(1.+.82*max(0.,peak-.792));
}
vec3 giantSky(vec3 rd,vec3 distant,bool hit,float dist){
 float stretch=max(.1,giantScale);
 float altitudeKm=altitude*.001/stretch;
 float entry=1.-smoothstep(28.,170.,altitudeKm);
 if(entry<.002)return distant;
 vec3 n=normalize(eye*vec3(1.,1./flatten,1.));
 vec3 east=normalize(vec3(-n.z,.000001,n.x)),north=normalize(cross(east,n));
 vec3 ray=vec3(dot(rd,east),dot(rd,north),dot(rd,n));
 vec3 lamp=vec3(dot(light,east),dot(light,north),dot(light,n));
 float vy=clamp(ray.z,-1.,1.);
 float sunElevation=lamp.z;
 float day=smoothstep(-.19,.24,sunElevation)*sunlit;
 float forward=sat(dot(rd,light));
 #if WORLD == 3
  float companion=sat(dot(rd,secondLight));
  float secondDay=smoothstep(-.19,.24,dot(n,secondLight))*suns.y;
  day=clamp(day*suns.x+secondDay,0.,1.15);
 #endif
 float bars=pressure*.00001;
 float twilight=1.-sat(abs(sunElevation)*2.);
 float horizon=1.-abs(vy);
 float optical=exp(-max(0.,bars-.18)*.312);
 float deep=smoothstep(3.,28.,bars);
 float abyss=smoothstep(25.,245.,bars);
 float loft=smoothstep(3.,92.,altitudeKm);
 // The methane-rich planets absorb red light in their high haze. On hot
 // giants emission from deeper, hotter gas is visible through cloud gaps.
 vec3 upper=vec3(.132,.223,.384),haze=vec3(.796,.495,.28);
 vec3 highIce=vec3(.997,.895,.766),middle=vec3(.874,.496,.276),lower=vec3(.607,.573,.626);
 if(giantType==0){
  vec2 oval=stormOffset(uvmap(normalize(eye)),vec2(.3697,.3848),vec2(.033,.043));
  float spot=1.-smoothstep(.41,.89,length(oval));
  float stain=spot*(1.-smoothstep(.85,3.8,bars));
  highIce=mix(highIce,vec3(1.,.571,.343),stain);
  middle=mix(middle,vec3(.842,.348,.206),stain);
  haze=mix(haze,vec3(.862,.356,.173),stain);
 }
 if(giantType==1||giantType==11){
  haze=vec3(.85,.634,.365);
  upper=vec3(.227,.335,.411);
  highIce=vec3(1.,.959,.804);middle=vec3(.891,.684,.438);lower=vec3(.647,.572,.451);
  if(giantType==11){haze*=vec3(1.,.74,.53);middle*=vec3(1.,.8,.59);}
 }else if(giantType==2||giantType==3||giantType==10){
  haze=giantType==2?vec3(.31,.761,.834):giantType==3?vec3(.147,.401,.818):vec3(.082,.201,.671);
  upper=haze*vec3(.21,.41,.69);
  highIce=mix(haze,vec3(1.),.78);middle=mix(haze,vec3(.54,.656,.741),.29);lower=vec3(.36,.421,.591);
 }else if(giantType==9){
  upper=vec3(.039,.149,.27);haze=vec3(.188,.561,.646);
  highIce=vec3(.772,.957,.939);middle=vec3(.966,.661,.355);lower=vec3(.341,.49,.727);
 }else if(giantType>=4){
  upper=vec3(.205,.118,.218);haze=vec3(.735,.316,.145);
  highIce=vec3(.954,.721,.554);middle=vec3(.78,.371,.211);lower=vec3(.486,.226,.199);
  if(giantType==5){
   highIce=vec3(.882,.81,.738);middle=vec3(.56,.415,.346);haze=vec3(.527,.349,.295);
  }else if(giantType==6){
   highIce=vec3(1.,.823,.568);middle=vec3(.796,.449,.25);haze=vec3(.825,.432,.191);
  }else if(giantType==7){
   highIce*=vec3(.86,.81,1.33);haze*=vec3(.89,.82,1.55);
  }
 }
 if(mwStorm.z>0.){
  vec3 dye=sqrt(tint);
  haze=mix(haze,dye,.46);
  middle=mix(middle,dye,.51);
  highIce=mix(highIce,mix(dye,vec3(1.),.62),.44);
 }
 // Carry the orbital weather's chromaticity into the upper cloud.
 // Fade before the one-bar intersection collapses at the observer.
 float weatherBias=0.;
 if(hit&&altitudeKm>3.){
  float transfer=smoothstep(3.,39.,altitudeKm)*smoothstep(.02,.31,-vy)*sat(day);
  float value=dot(distant,vec3(.265,.618,.117));
  vec3 chroma=clamp(distant/max(.036,value),vec3(.39),vec3(1.53));
  highIce*=mix(vec3(1.),chroma,.62*transfer);
  middle*=mix(vec3(1.),chroma,.32*transfer);
  weatherBias=.063*transfer*(value-.51);
 }
 #ifdef PERILUNE_NATIVE
 vec3 advected=advectedWeather(uvmap(normalize(eye)));
 float cloudTop=1.-smoothstep(1.7,11.,bars);
 weatherBias+=.059*cloudTop*(advected.x+.28*advected.y);
 highIce*=1.+.078*cloudTop*advected.z;
 #endif
 // Approximate thermal color after camera adaptation. The hot giants'
 // extrapolated deep temperatures are particularly uncertain.
 float heat=smoothstep(690.,2080.,airTemperature);
 vec3 thermal=mix(vec3(.64,.103,.024),vec3(.84,.376,.159),smoothstep(1690.,3180.,airTemperature));
 thermal=mix(thermal,vec3(.839,.759,.649),smoothstep(2890.,6230.,airTemperature));
 thermal=mix(thermal,vec3(.546,.66,.874),smoothstep(6220.,15100.,airTemperature));
 vec3 emitted=heat*thermal;
 float illumination=(.106+.904*day)*(.136+.864*optical);
 vec3 low=mix(haze,middle*.73,smoothstep(.35,2.4,bars));
 vec3 sky=mix(mix(upper,low*.58,1.-loft),mix(low,highIce,loft),1.-smoothstep(-.21,.86,vy));
 sky+=pow(horizon,4.)*highIce*.22+pow(forward,17.)*highIce*.38;
 #if WORLD == 3
  sky+=vec3(.97,.68,.36)*(suns.x*pow(forward,280.)+suns.y*pow(companion,410.));
  sky+=vec3(1.,.28,.074)*pow(companion,26.)*secondDay*2.;
 #endif
 sky+=twilight*pow(horizon,2.)*vec3(.22,.063,.024);
 sky=sky*illumination;
 sky=mix(sky,vec3(.016,.022,.038)+.029*lower*day,deep);
 sky=sky*(1.-.55*abyss)+emitted;
 if(hit&&altitudeKm>7.){
  float farLayer=smoothstep(7.,102.,altitudeKm)*(1.-smoothstep(85.,560.,dist*radius*.001/stretch));
  farLayer*=smoothstep(.01,.17,-vy);
  sky=mix(sky,distant,farLayer*.76);
 }
 // Map the measured pressure onto a reference hydrogen adiabat. This
 // places the opacity maxima at roughly 0.6, 2 and 6 bar on Jupiter. The
 // exact condensation depths on distant giants are unconstrained.
 float equivalent=92.4*(1.-pow(max(.0001,bars),.285714));
 float z=mix(altitudeKm,equivalent,smoothstep(.04,.44,bars));
 float span=radius*.001/stretch;
 float start=0.;
 if(z>43.){
  // Intersect the top of the cloud shell, including planetary curvature.
  float fall=span*vy;
  float det=fall*fall-2.*span*(z-43.);
  if(vy>=0.||det<=0.)return mix(distant,columnResponse(sky),entry);
  start=2.*(z-43.)/(-vy+sqrt(det)/span);
  if(start>610.)return mix(distant,columnResponse(sky),entry);
 }
 // Carry the 3D pattern around the spin axis in physical flight time.
 // Rotation avoids a discontinuity at the longitude seam. Working in a
 // nearby copy of the periodic field keeps fractional texels precise.
 mat2 spin=turn(-windPhase);
 vec3 upwind=n;upwind.xz=spin*upwind.xz;
 vec3 cloudRay=rd+(.68*vy)*n;cloudRay.xz=spin*cloudRay.xz;
 vec3 skyLight=light+.68*sunElevation*n;skyLight.xz=spin*skyLight.xz;
 vec3 world=upwind*(span+1.68*altitudeKm);
 vec3 cloudOrigin=fract(world/131.);
 vec3 cellOrigin=mod(world*.017,256.);
 vec3 sunStep=skyLight*(5.6/131.);
 vec4 jitter=textureLod(rayOffsets,gl_FragCoord.xy/64.,0.)-.5;
 float limit=mix(74.,151.,loft)*(1.-.72*abyss);
 // Match the texture footprint to the air crossed in one displayed
 // frame. The volume spans 131 normalized km. A lower-resolution field
 // covers the initial frames while the 96-cell texture is in transit.
 float cellMip=log2(max(.001,airSweep)*float(textureSize(droplets,0).x)/131.);
 float mainMip=clamp(cellMip-.39,0.,2.2);
 float foamMip=clamp(cellMip+1.6,0.,2.6);
 float fineMip=clamp(cellMip+4.08,0.,4.);
 float lampCone=.49+.94*(1.-smoothstep(-.76,.49,vy));
 float vapor=giantType==4?smoothstep(1990.,2960.,airTemperature)*sat(day):0.;
 float strikeDepth=0.;
 vec4 bolt=vec4(0.);
 if(storm>.001)bolt=discharge(ray,z,bars,strikeDepth);
 float flash=storm*bolt.w;
 vec3 cold=mix(vec3(.445,.659,1.),gasRim(),.23);
 float depth=0.,obscured=0.;
 vec3 scattered=vec3(0.);
 float forwardScatter=pow(forward,11.);
 // Upper convection cells rise through several cloud decks. Their broad
 // sunlit shoulders stay coherent through the fine, fast-moving filaments
 // as the camera drops. Anchor them in the rotating atmosphere and let
 // them fade into the optically thick lower column.
 float crown=0.,wall=0.;
 float convection=smoothstep(.072,.44,bars)*(1.-smoothstep(3.2,9.,bars));
 if(convection>.001){
  vec3 viewLine=rd-.28*vy*n;viewLine.xz=spin*viewLine.xz;
  vec3 bank=fract(upwind*((span+.14*altitudeKm)/113.))+viewLine*.54;
  vec2 cap=textureLod(droplets,bank,.16).rg;
  vec2 rim=textureLod(droplets,bank+.061*skyLight,.37).rg;
  vec2 fold=textureLod(droplets,bank.yzx*3.+vec3(.11*cap.r,.07*cap.g,.21),.36).rg;
  crown=convection*(cap.r-.46);
  float relief=.78*(cap.r-rim.r)+.54*(cap.g-rim.g)+.54*(fold.r-.46)+.34*(fold.g-.45);
  wall=convection*relief*inversesqrt(1.+3.4*relief*relief);
 }
 int count=detail?32:17;
 for(int i=0;i<32;i++){
  if(i>=count||depth>.992)break;
  // Integrate optical depth front-to-back, with smaller, jittered steps
  // near the observer and early termination when visibility is exhausted.
  // Nearest filaments cover several pixels and need little jitter.
  // Jitter the sample location, keeping its integrated length fixed.
  float center=(float(i)+.5)/float(count);
  float spread=mix(.061,.368,smoothstep(.031,.71,center))*(1.-.32*abyss);
  float t=center+jitter[i&3]*spread/float(count);
  float stepKm=(.23+1.54*center)*limit/float(count);
  float len=start+t*(.23+.77*t)*limit;
  float h=z+vy*len+.5*len*len*(1.-vy*vy)/span;
  if(h>44.)continue;
  vec3 coord=cellOrigin+cloudRay*len*.017;
  float cells=noise3(coord);
  vec3 ridge=coord*2.+cells*.85+vec3(.07,.43,.69);
  float pockets=noise3(ridge);
  vec3 cu=cloudOrigin+cloudRay*(len/131.)+.051*vec3(pockets,cells,pockets-cells);
  vec2 lobes=textureLod(droplets,cu,mainMip).rg;
  float wisps=detail?noise3(coord*6.+vec3(pockets*.91+simTime*.0014)):lobes.g;
  float foam=detail?textureLod(droplets,cu.yzx*4.+vec3(.024*lobes.r,.001*simTime,0.),clamp(log2(1.+len*.006),foamMip,3.)).g:lobes.g;
  float mass=.30*cells+.175*pockets+.069*wisps+.257*lobes.r+.137*lobes.g+.062*foam+weatherBias+.081*crown;
  #ifdef PERILUNE_NATIVE
  // Body-fixed billows break up the cloud banks without moving their
  // pressure levels. Filter with the same motion footprint as the vapour.
  float nativeWeight=(1.-smoothstep(23.,139.,len))*(1.-.49*abyss);
  vec3 nativeCoord=cu*1.73+vec3(.31,.17,.43);
  float nativeMip=clamp(max(mainMip,log2(max(1.,stepKm*.69))),0.,4.);
  vec4 billows=textureLod(nativeCloudVolume,nativeCoord,nativeMip);
  float erosion=.20*(billows.r-.5)-.138*(billows.g-.5)+.043*(billows.b-.5);
  mass+=nativeWeight*erosion*(1.-.39*smoothstep(.57,.76,mass));
  #endif
  // Fine, turbulent cavities still cross the field of view while the
  // observer is completely immersed in an otherwise opaque plume.
  float scud=0.;
  if(len<18.){
   vec3 drift=vec3(.001*simTime,.08*lobes.r,.063*foam);
   vec2 grains=textureLod(droplets,cu.zxy*23.+drift,max(fineMip,.073*len)).rg-.5;
   scud=(grains.x+.45*grains.y)*(1.-smoothstep(8.,18.,len));
   mass+=scud*(.192+.097*deep);
  }
  float top=h-26.*(cells-.5)-10.*(pockets-.5)-8.*(lobes.r-.5)-2.*(lobes.g-.5)-14.*crown;
  #ifdef PERILUNE_NATIVE
  top-=nativeWeight*(5.2*(billows.r-.5)+1.4*(billows.b-.5));
  #endif
  float high=1.-smoothstep(3.,16.,abs(top-13.));
  float mid=1.-smoothstep(5.,18.,abs(top+20.));
  float lowCloud=1.-smoothstep(9.,31.,abs(top+61.));
  float waterDeck=0.;
  float cirrus=0.;
  float downdraft=1.-smoothstep(-117.,-62.,h);
  if(giantType==1){
   mid=1.-smoothstep(7.,23.,abs(top+29.));
   lowCloud=1.-smoothstep(14.,35.,abs(top+89.));
   downdraft=1.-smoothstep(-151.,-87.,h);
  }else if(giantType==2||giantType==3){
   // A high methane deck above more widely separated condensate layers.
   high=1.-smoothstep(5.,16.,abs(top-6.));
   if(giantType==3&&h>4.&&h<39.){
    // Thin methane ice streaks aloft, elongated around the rotation
    // axis. The upper flow slides laterally over the lower cloud banks.
    vec3 stream=cu+vec3(simTime*.0036,.003*foam,simTime*.0012);
    vec2 frost=textureLod(droplets,stream*vec3(1.,11.,1.),0.).rg;
    float ridge=h-21.-7.3*(pockets-.5)-4.*(cells-.5);
    cirrus=(1.-smoothstep(1.6,8.7,abs(ridge)))*smoothstep(.41,.72,.68*frost.x+.32*frost.y);
    high=max(high,cirrus);
    mass+=.137*cirrus;
   }
   mid=1.-smoothstep(15.,43.,abs(top+62.));
   lowCloud=1.-smoothstep(28.,71.,abs(top+176.));
   // A broad modeled water cloud between about 110 and 350 bar.
   // Only the nearby folds are visible in the hull's scattered light.
   waterDeck=1.-smoothstep(26.,76.,abs(top+327.));
   downdraft=1.-smoothstep(-292.,-182.,h);
  }else if(giantType==9){
   high=1.-smoothstep(3.,16.,abs(top-16.));
   mid=1.-smoothstep(6.,21.,abs(top+27.));
   lowCloud=1.-smoothstep(12.,38.,abs(top+79.));
  }
  if(giantType==10&&h>2.&&h<44.){
   // Wind-stretched mineral haze on the cobalt hot giant.
   vec3 drift=cu*vec3(1.,9.,1.)+vec3(.002*simTime,.037*foam,-.00089*simTime);
   float line=textureLod(droplets,drift,0.).r;
   float veil=smoothstep(.22,.75,line)*(1.-smoothstep(6.,19.,abs(top-23.)));
   high=max(high,.83*veil);
   mass+=.071*veil;
  }
  float tower=high+.88*mid+1.09*lowCloud;
  tower+=smoothstep(.48,.79,cells)*smoothstep(-98.,-63.,h)*(1.-smoothstep(-19.,19.,h))*.65;
  // Below the last discrete cloud base the optically thick column is
  // represented by irregular convective plumes, without a solid surface.
  tower=mix(tower,.69+.57*pockets,downdraft)+.74*waterDeck;
  float particle=sat((mass-.484)*8.5)*tower*(1.-.54*vapor);
  float fog=(.004+.013*smoothstep(-26.,36.,-h)+.019*downdraft+.111*abyss)*(1.-smoothstep(21.,43.,h));
  float tau=stepKm*(.249*particle+fog*(.27+mass));
  if(tau<.001)continue;
  float shade=noise3(coord+skyLight*.106);
  vec2 ahead=textureLod(droplets,cu+sunStep,mainMip).rg;
  float extinction=detail?textureLod(droplets,cu+sunStep*2.79,max(mainMip,1.)).r:ahead.r;
  float softShadow=exp(-max(0.,.77*ahead.r+.23*extinction-.27)*2.46*tower);
  float lit=sat(.49+1.25*(cells-shade)+.38*(wisps-.5)+.19*(foam-.5)+.71*scud
    +1.19*(lobes.r-ahead.r)+.41*(lobes.g-ahead.g)+.022*(h-top)+.85*wall);
  #ifdef PERILUNE_NATIVE
  if(nativeWeight>.008&&particle>.008){
   vec4 sunward=textureLod(nativeCloudVolume,nativeCoord+1.5*sunStep,nativeMip+.25);
   float relief=.81*(billows.r-sunward.r)-.42*(billows.g-sunward.g);
   softShadow*=1.-.42*nativeWeight*smoothstep(.49,.85,.68*sunward.r+.32*sunward.a);
   lit=sat(lit+nativeWeight*(relief+.24*(billows.b-.5)));
  }
  #endif
  vec3 particles=mix(highIce,middle,sat(mid));
  particles+=vec3(.141,.136,.096)*cirrus;
  particles=mix(particles,lower,sat(lowCloud+downdraft));
  particles=mix(particles,vec3(.445,.647,.765),.73*waterDeck);
  #if WORLD == 3
   float side=noise3(coord+secondLight*.18);
   particles+=vec3(1.,.31,.1)*secondDay*sat(2.9*(cells-side));
  #endif
  float scatter=.105+(.29+.70*lit+.224*forwardScatter)*softShadow+.23*lit+.082*smoothstep(.15,.80,cells);
  particles*=scatter*(1.+.47*scud)*mix(vec3(.601,.713,.84),vec3(1.),smoothstep(.08,.75,lit));
  particles+=highIce*.19*exp(-particle*3.4)*lit;
  if(detail&&particle>.02&&depth<.90){
   vec3 filament=cu*8.+vec3(.007*foam,.043*lobes.g,simTime*.00093);
   vec2 rim=textureLod(droplets,filament,max(foamMip,smoothstep(92.,244.,len)*1.95)).rg;
   particles*=1.+.62*(rim.r-.5)+.31*(rim.g-.5);
   tau*=.57+.86*rim.g;
  }
  float sunlightAtHeight=exp(-max(0.,6.-h)*.0196);
  float direct=(.092+.915*day)*sunlightAtHeight;
  // Eye adaptation preserves faint forms after direct light has gone.
  float scatteredLight=(.092+.147*day)*(1.-sunlightAtHeight)*(1.-.72*abyss);
  vec3 source=mix(haze*.67,particles,sat(particle*5.))*(direct+scatteredLight);
  source*=1.+.52*wall;
  float cavity=.93*scud+.55*(foam-.5)+.64*(lit-.5)-.38*sat(particle);
  source+=emitted*(.19+1.18*smoothstep(-.53,.274,cavity));
  // At night and below the sunlit decks the ship's lamps reveal a
  // little nearby structure. The rest of the sky stays dark.
  float localFill=max(deep,.48*(1.-day)*smoothstep(.04,.55,bars));
  float lampGlow=localFill*(1.-.835*heat)*lampCone*exp(-len*(.101+.071*abyss));
  source+=vec3(.136,.194,.277)*lampGlow
    *(.445+.942*lit+.87*scud)*(.68+.69*sat(particle))*(1.+.53*waterDeck);
  // Screen-space grain would be pinned to the camera. Use the same
  // advected, metre-scaled droplets for light leaking around a fold.
  float curl=smoothstep(-.28,.25,scud+.37*(lobes.g-.5)+.23*(foam-.5));
  source*=1.+(.53+deep*.45)*(curl-.5)*(1.-smoothstep(5.,18.,len));
  source=mix(source,sky,1.-exp(-len*.00268));
  if(flash>.001){
   float glow=bolt.y*exp(-sq((len-bolt.z)/(9.+bolt.z*.65)));
   source+=cold*flash*(.061+glow*1.08)*(.22+.89*lit+.31*mass+.46*scud);
  }
  float weight=(1.-depth)*(1.-exp(-tau));
  depth+=weight;scattered+=weight*source;
  if(len<strikeDepth)obscured=depth;
 }
 vec3 result=columnResponse(sky*(1.-depth)+scattered);
 if(flash>.001){
  float through=pow(max(0.,1.-obscured),.416);
  result+=flash*(vec3(.862,.926,1.)*bolt.x*through+cold*(.029+.153*bolt.y*through));
 }
 return mix(distant,mix(result,columnResponse(sky),smoothstep(351.,604.,start)),entry);
}
