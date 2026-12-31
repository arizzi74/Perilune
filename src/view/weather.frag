// Body-fixed tracer transport. Overlapping parcel lifetimes keep a cloud
// photograph or a noise field from stretching without bound at jet edges.
uniform float weatherTime;
uniform float giantScale; // scale height at one bar, in units of 26.4 km
uniform vec4 mwStorm; // projected center, angular width and 1-bar temperature
#if WORLD == 3
const int giantType=9; // Kepler-16 b
#else
uniform int giantType; // See sim/giants.ts for the palette and jet indices
#endif
const float dayLength=86400.;
#if defined(PERILUNE_NATIVE) && (WORLD == 0 || WORLD == 2 || WORLD == 3)
uniform sampler2D nativeWeather;
vec3 advectedWeather(vec2 uv){
 vec4 field=textureLod(nativeWeather,vec2(fract(uv.x),clamp(uv.y,0.,1.)),0.);
 return (2.*field.xyz-1.)*field.a;
}
float advectedCloud(float density,float tracer){
 float edge=smoothstep(.018,.19,density)*(1.-smoothstep(.76,1.,density));
 return sat(density+.24*tracer*edge);
}
#endif
mat2 turn(float a){float c=cos(a),s=sin(a);return mat2(c,s,-s,c);}
vec2 stormOffset(vec2 uv,vec2 center,vec2 axes){
 vec2 p=uv-center;p.x-=round(p.x);
 return p/axes;
}
vec2 vortex(vec2 uv,vec2 origin,vec2 axes,float phase){
 vec2 p=stormOffset(uv,origin,axes);
 float r=length(p);
 vec2 core=turn(phase)*p;
 vec2 rim=turn(sin(phase)*.31+sin(phase*2.+r*7.)*.076)*p;
 vec2 diff=mix(rim,core,1.-smoothstep(.46,1.03,r));
 return uv+(diff-p)*axes*(1.-smoothstep(.24,1.15,r*r));
}
vec2 weatherAge(float t,out float w){
 float a=fract(t+.5)-.5;
 w=smoothstep(.15,.35,abs(a));
 return vec2(a,fract(t)-.5);
}
// Work on a cylindrical embedding for every longitude-dependent texture.
// The same parcel is sampled on both sides of the date line.
vec2 parallelCircle(float u){return vec2(cos(2.*PI*u),sin(2.*PI*u));}
float earthJet(float lat){
 float x=abs(lat);
 float west=-9.-5.*cos(lat*13.);
 float east=43.*exp(-sq((x-.72)*4.3));
 float polar=-12.*exp(-sq((x-1.34)*6.));
 return west+east+polar;
}
vec2 earthDrift(vec2 uv,float age){
 float phi=PI*(uv.y-.5);
 float t=weatherTime/dayLength;
 float cosLat=max(.22,cos(phi));
 float zonal=earthJet(phi);
 vec2 unit=parallelCircle(uv.x);
 vec2 eddy=textureLod(randomMap,unit*.024+vec2(phi*.093,t*.002),0.).gb-.5;
 float wave=sin(phi*16.+unit.y*4.+t*.81);
 vec2 wind=vec2((zonal+eddy.x*12.)*.002156/cosLat,(.57*wave+eddy.y)*.019);
 vec2 q=uv-wind*age;
 q+=vec2(.00067*cos(t*5.2+phi*14.),.0012*sin(t*4.6+unit.x*13.));
 q=vortex(q,vec2(.713,.676),vec2(.046,.068),-t*1.94);
 q=vortex(q,vec2(.294,.634),vec2(.031,.061),-t*2.83);
 q=vortex(q,vec2(.842,.331),vec2(.041,.065),t*2.22);
 return q;
}
// Trailing high cloud moves with a second, faster jet. Disturb only the
// cirrus field, leaving the photographic base and its shadow registered.
vec2 highDrift(vec2 uv,float age){
 float phi=PI*(uv.y-.5);
 vec2 unit=parallelCircle(uv.x);
 float wave=sin(21.*phi+3.3*unit.y+7.7*unit.x+weatherTime*.000035);
 float jet=earthJet(phi);
 float jump=clamp(jet*.16,-1.,1.)*7.+.55*jet;
 return uv-vec2((jet+jump)*.002156/max(.24,cos(phi)),.009*wave)*age+vec2(.0038*wave,.0015);
}
// Simulated tropical systems with a clear eye, raised eyewall, spiral
// rainbands and high outflow. Centres stay in their ocean basins.
// https://noaa.gov/jetstream/tropical/tropical-cyclone-introduction/tropical-cyclone-structure
const float cycloneKm=438.;
vec3 cycloneOffset(vec2 uv){
 vec2 origin;
 if(uv.x>.62&&uv.x<.717&&uv.y>.54&&uv.y<.63)origin=vec2(.6727778,.581667);
 else if(uv.x>.31&&uv.x<.391&&uv.y>.551&&uv.y<.66)origin=vec2(.348333,.6125);
 else if(uv.x>.834&&uv.x<.952&&uv.y>.532&&uv.y<.64)origin=vec2(.89111,.584);
 else if(uv.x>.68&&uv.x<.78&&uv.y>.361&&uv.y<.48)origin=vec2(.735833,.4125);
 else return vec3(9.);
 float t=weatherTime/dayLength;
 vec2 movement=vec2(-.0052*sin(.78*t),.0032*sin(1.58*t));
 vec2 scale=vec2(40075.*cos(PI*(origin.y-.5)),20015.)/cycloneKm;
 return vec3((uv-origin-movement)*scale,origin.y>.5?1.:-1.);
}
vec2 cycloneTexture(vec2 p,float mip){
 return textureLod(randomMap,(p+vec2(11.53,43.228))/256.,mip).rg-.5;
}
vec4 cycloneCloud(vec3 local,float footprintKm){
 vec2 u=vec2(local.x,local.y*local.z);
 float r=length(u);
 if(r>1.16)return vec4(0.);
 float t=weatherTime/dayLength;
 float theta=atan(u.y,u.x+.0000001);
 vec2 a=turn(-5.4*t+1.61*log(r+.056))*u;
 float mixing;
 vec2 age=weatherAge(t/.016,mixing)*.016;
 // Near the eye the rotation is faster. Blend short parcel lifetimes
 // so differential advection never winds the texels into a solid ring.
 float spin=73./(1.+r*r*69.);
 vec2 b=turn(-age.x*spin)*a,c=turn(-age.y*spin)*a;
 float mip=max(0.,log2(max(.001,footprintKm)*.027));
 vec2 outer=cycloneTexture(a*6.4,mip);
 vec2 squall=cycloneTexture(turn(-3.9*t)*u*9.,mip);
 vec2 tower=mix(cycloneTexture(17.*b+.91*outer,mip),cycloneTexture(17.*c+.91*outer,mip),mixing);
 vec2 lobe=mix(cycloneTexture(b*53.+tower*2.,mip),cycloneTexture(c*53.+tower*2.,mip),mixing);
 vec2 fine=cycloneTexture(142.*a+2.6*lobe+2.1*tower,mip+.07);
 float curl=0.;
 if(footprintKm<6.){
  vec2 cu=cycloneTexture(461.*a+1.79*lobe+1.35*fine,clamp(log2(max(.001,footprintKm)*.89),0.,3.));
  curl=(cu.x*.29+cu.y*.09)*(1.-smoothstep(.85,6.,footprintKm));
  if(footprintKm<1.6){
   vec2 detailOffset=1.63*cu+1.17*fine;
   float tuftMip=clamp(log2(max(.001,footprintKm)*1.72),0.,2.);
   vec2 tuft=mix(cycloneTexture(1216.*b+detailOffset,tuftMip),
    cycloneTexture(1216.*c+detailOffset,tuftMip),mixing);
   curl+=tuft.x*.16*(1.-smoothstep(.22,1.6,footprintKm));
  }
 }
 float billow=.54*outer.x+.42*tower.y+.29*lobe.x+.17*fine.x;
 float cell=.43*tower.x+.43*lobe.y+.28*fine.y;
 float stormRadius=r*(1.+.14*outer.y+.13*tower.x+.23*squall.x)+.014*lobe.x;
 float phase=theta-5.4*t+1.91*log(r+.054)+.69*outer.x+.25*tower.x;
 float bands=.52*sin(phase*3.+1.48)+.28*sin(phase*5.+r*7.)+.18*sin(phase*7.+.4);
 float spiral=bands*.154+billow*.63+squall.y*.16;
 float eyewall=exp(-sq((stormRadius-.084)/.047));
 float central=(1.-smoothstep(.15,.55,stormRadius))*.53;
 float density=.31+central+spiral+.39*eyewall+.39*curl;
 float cloud=smoothstep(.096,.73,density-.21*stormRadius);
 float eye=smoothstep(.036,.07,stormRadius+.21*min(.32,footprintKm/cycloneKm));
 float weight=1.-smoothstep(.34,1.16,stormRadius);
 float shade=.37+.47*cell+.29*billow+.075*eyewall+.11*spiral+curl+.21*squall.x;
 return vec4(weight,cloud*eye,sat(shade),eyewall*eye);
}
// Approximate cloud-top zonal velocities in m/s, relative to the body.
// The ice giants have westward equatorial jets. Exoplanet profiles are
// illustrative. Wind on those planets is not spatially resolved.
float giantWind(float lat){
 float a=abs(lat);
 if(giantType==0){
  float direct=98.*exp(-sq(a/.164))+48.*exp(-sq((a-.13)/.048));
  float west=-66.*exp(-sq((a-.31)/.048));
  float temperate=58.*sin(a*35.-1.4)+27.*sin(lat*63.+.5);
  return direct+west+temperate*smoothstep(.25,.55,a);
 }
 if(giantType==1)return 408.*exp(-sq(a/.31))+73.*cos(lat*26.)+34.*sin(lat*55.);
 if(giantType==2)return -79.+305.*smoothstep(.27,.97,a)+21.*sin(18.*a);
 if(giantType==3)return -386.+691.*smoothstep(.14,1.11,a)+81.*sin(14.*a);
 if(giantType==4)return 2850.*exp(-sq(a/.61))+361.*cos(11.*lat);
 if(giantType==10)return 2070.*exp(-sq(a/.68))+344.*cos(17.*lat);
 if(giantType==11)return 253.*exp(-sq(a/.31))+83.*sin(lat*26.)+51.*cos(lat*43.);
 if(giantType==9)return 92.*cos(lat*24.+.57)+57.*sin(lat*53.)+37.*cos(11.*lat);
 float k=float(giantType)-4.;
 return 248.*cos(lat*(9.+k)+k*.35)+87.*sin(lat*(24.+k*3.))+147.*exp(-sq(a/.26));
}
vec2 giantAges(out float w){
 // Limit shear to a small fraction of a turn over either life.
 float days=giantType==0?2.45:giantType==1?.94:giantType==2?.71:
   giantType==3?.48:giantType==4||giantType==10?.37:giantType==9?1.84:1.04;
 return weatherAge(weatherTime/(dayLength*days),w)*days;
}
vec2 belt(vec2 uv,float age){
 float f=weatherTime/dayLength;
 float lat=(uv.y-.5)*PI;
 float c=max(.29,cos(lat));
 float lon=2.*PI*uv.x;
 float u=giantWind(lat);
 // Retain a uniform current during parcel renewal. A latitude-dependent
 // residual produces the shear. Keep the Red Spot in the map's own frame.
 float current=giantType==1?77.:giantType==2?-51.:giantType==3?-153.:
   giantType==4||giantType==10?1070.:giantType==9?0.:giantType>4?72.:0.;
 float turns=dayLength/(2.*PI*radius);
 vec2 curl=textureLod(randomMap,parallelCircle(uv.x)*.016+vec2(lat*.10,f*.003),0.).rg-.5;
 vec2 vel=vec2((u/c-current+curl.x*16.)*turns,.0024*(curl.y+.36*sin(lon*8.+lat*38.-f*2.)));
 vec2 q=uv-vel*age-vec2(fract(current*f*turns),0.);
 if(giantType==0){
  vec2 a=stormOffset(uv,vec2(.3697,.3848),vec2(.034,.044));
  q=mix(q,uv,1.-smoothstep(.87,2.14,length(a)));
  q=vortex(q,vec2(.4545,.388),vec2(.018,.021),-f*1.82);
  q=vortex(q,vec2(.686,.307),vec2(.013,.020),-f*1.71);
 }
 if(giantType==9){
  q=vortex(q,vec2(.092,.592),vec2(.032,.036),-age*1.72);
  q=vortex(q,vec2(.191,.371),vec2(.056,.068),age*1.11);
  q=vortex(q,vec2(.974,.438),vec2(.012,.017),-age*1.4);
 }
 return q;
}
// Two independent smooth fields from the two channels of one noise lookup.
vec2 turbulentPair(vec3 p){
 vec3 i=floor(p),f=fract(p);
 f=f*f*(3.-2.*f);
 vec2 a=i.xy+f.xy+vec2(37.,17.)*i.z;
 return mix(textureLod(randomMap,(a+.5)/256.,0.).rg,textureLod(randomMap,(a+vec2(37.5,17.5))/256.,0.).rg,f.z)-.5;
}
// A material ring around the Red Spot makes one circuit in about six
// Earth days. Wind shear stretches the finer clouds along its elliptical
// streamlines, with smaller billows breaking over the outer rim.
vec3 redSpotCloud(vec3 mapped,vec2 oval,float pixel){
 float r=length(oval);
 if(r>1.38)return mapped;
 float days=weatherTime/dayLength;
 vec2 p=turn(-days*1.04719755)*oval;
 vec2 swell=turbulentPair(vec3(p*2.7,r*2.2));
 vec2 streamline=turn(1.38*r+.27*swell.y)*p;
 float h=mix(.15*swell.y,r+.14*swell.x+.062*swell.y,smoothstep(.04,.31,r));
 vec2 flow=turbulentPair(vec3(streamline*6.1,h*16.));
 float radial=h+.059*flow.y;
 vec2 roll=turbulentPair(vec3(streamline*18.+flow*1.31,radial*48.));
 radial+=.014*roll.x;
 float wake=smoothstep(.57,1.05,r);
 float cloud=flow.x*.39+roll.y*.29+swell.y*.61;
 float winds=.34*sin(radial*41.+flow.x*2.48)+.21*sin(radial*107.+roll.x*2.6);
 winds*=1.-smoothstep(.0008,.0037,pixel);
 vec2 filaments=turbulentPair(vec3(p*48.+roll*2.58,radial*211.));
 float outer=exp(-sq((radial-.83)/.11));
 float middle=exp(-sq((radial-.48)/.245));
 float white=smoothstep(.041,.61,filaments.y*.46+roll.x*.46+cloud*.67+.23*winds);
 vec3 rust=mix(vec3(.601,.182,.056),vec3(.989,.529,.204),sat(.42+.74*cloud+.17*winds));
 rust+=vec3(.031,.062,.043)*middle;
 vec3 windColor=mix(rust,vec3(.99,.859,.664),sat(.85*outer+.49*white+.21*wake));
 windColor*=.94+.16*winds+.39*cloud+.17*filaments.x;
 vec3 outflow=mix(mapped,windColor,.62*(1.-smoothstep(.59,1.23,r)));
 return mix(outflow,vec3(1.,.945,.851),sat(.19*outer*(.5+.69*white)+.26*white)*(1.-smoothstep(.81,1.29,r)));
}
// Return the displaced latitude, a billow field, fine filaments and a
// separate tracer for thin outrunning plumes. Filter below pixel scale.
vec4 cloudSheet(vec2 q,float footprint){
 float lat=(q.y-.5)*PI;
 vec3 p=vec3(parallelCircle(q.x)*cos(lat),lat);
 float k=float(giantType),t=weatherTime/dayLength;
 vec3 seed=vec3(k*17.16,k*2.49,.53*t);
 vec2 a=turbulentPair(p*vec3(5.,5.,14.)+seed);
 vec2 b=turbulentPair(p*vec3(12.,12.,31.)+seed.yzx+vec3(a,a.x)*1.38);
 vec2 d=turbulentPair(p*vec3(26.,26.,79.)+seed.zxy+vec3(a.y,b)*1.31+vec3(b,a.x)*.73);
 float fade=1.-smoothstep(.004,.019,footprint);
 vec2 e=turbulentPair(p*vec3(68.,68.,149.)+seed+vec3(d,b.x)*1.23+vec3(b,a.y)*1.13)*fade;
 float fine=.53*d.y+.47*e.x;
 if(detail&&footprint<.015){
  vec2 grain=turbulentPair(p*vec3(243.,243.,450.)+vec3(e,d.x)*1.76+vec3(b,d.y)*2.1);
  fine+=grain.y*.62*(1.-smoothstep(.0012,.006,footprint));
 }
 float roll=(a.y*.53+b.x*.31+d.x*.16+fine*.089);
 float amp=giantType==1?.025:giantType==2?.018:giantType==3?.047:giantType==4?.115:.054;
 float height=lat+roll*amp;
 float cloud=a.x*.51+b.y*.39+d.y*.24+fine*.25;
 float ice=a.y*.51+b.x*.49+d.x*.35+e.y*.43;
 return vec4(height,cloud,fine,ice);
}
float lane(float h,float mid,float width){return exp(-sq((h-mid)/width));}
// Small white clouds generated by rising air over a longer lived vortex.
// The high cloud and streaks in its wake move relative to the darker core.
float plume(vec2 p,float rolls){
 float x=p.x,y=p.y+.33*sin(2.61*x)+.49*rolls;
 float head=exp(-3.1*sq(x+.33)-2.3*sq(y+.04));
 float tail=exp(-.48*sq(x-.88)-7.4*sq(y));
 float plumeTop=head*(.67+1.06*rolls)+tail*(.47+1.43*rolls);
 return smoothstep(.069,1.15,plumeTop);
}
vec3 saturnClouds(vec2 uv,vec4 sheet,float bands){
 float height=sheet.x,a=abs(height);
 float t=weatherTime/dayLength;
 float equator=1.-smoothstep(.19,.42,a);
 float belt=lane(a,.28,.036)+.76*lane(a,.54,.092)+.46*lane(a,.79,.055)+.70*lane(a,1.08,.085);
 vec3 col=mix(vec3(.81,.683,.53),vec3(.959,.862,.688),equator);
 col-=vec3(.139,.15,.13)*belt;
 col+=vec3(.067,.065,.060)*bands+vec3(.12,.115,.119)*sheet.y+.063*sheet.z;
 col=mix(col,vec3(.47,.557,.572)+vec3(.08*bands+.106*sheet.y),.65*smoothstep(.88,1.52,a));
 float speed=dayLength/(2.*PI*radius);
 vec2 p=stormOffset(uv,vec2(.064+92.*t*speed,.686),vec2(.035,.015));
 float white=plume(p,sheet.w+sheet.z*.39);
 p=stormOffset(uv,vec2(.162+177.*t*speed,.344),vec2(.023,.009));
 white+=.91*plume(p,sheet.w);
 col=mix(col,vec3(1.,.959,.862),.71*sat(white));
 if(height>1.17){
  // A jet confined to the north, about 30,000 km across, surrounds
  // a much smaller polar cyclone. Use six planes, with soft undulations.
  float theta=2.*PI*uv.x;
  float sector=mod(theta+PI/6.,PI/3.)-PI/6.;
  float polar=.5*PI-height;
  float hex=polar*cos(sector)+.012*sheet.y+.007*sheet.w;
  vec3 dark=vec3(.341,.437,.462)+vec3(.166*sheet.y+.065*sheet.z+.052*bands);
  col=mix(dark,col,smoothstep(.189,.251,hex));
  col+=vec3(.102,.123,.114)*lane(hex,.171,.035);
  col+=vec3(.116,.113,.083)*lane(hex,.239,.008);
  col-=vec3(.09,.075,.061)*lane(hex,.219,.006);
  col+=vec3(.15,.128,.088)*lane(polar,.049,.016);
  col=mix(vec3(.136,.172,.181)+sheet.z*.14,col,smoothstep(.012,.036,polar));
 }
 return col;
}
vec3 methaneClouds(vec2 uv,vec4 sheet,float bands){
 float t=weatherTime/dayLength;
 float h=sheet.x,a=abs(h);
 bool pale=giantType==2;
 float current=(pale?-58.:-153.)*t*dayLength/(2.*PI*radius);
 float rows=sheet.y+sheet.z*.42;
 // Long, intermittent streaks of methane ice near jet boundaries.
 float streaks=lane(h,.584,.079)+.91*lane(h,-.73,.095)+.74*lane(h,.038,.045)+.78*lane(h,-.38,.043);
 float veil=smoothstep(.124,.53,sheet.w+.39*sheet.z)*streaks;
 if(pale){
  float cap=smoothstep(.61,.92,h);
  vec3 paint=mix(vec3(.482,.817,.848),vec3(.762,.894,.86),cap);
  paint+=vec3(.057,.053,.041)*(.51*bands+1.91*rows);
  paint+=vec3(.083,.070,.055)*lane(h,.772,.023);
  paint-=vec3(.043,.047,.03)*(lane(h,.666,.037)+lane(h,-.394,.116));
  float squall=plume(stormOffset(uv,vec2(.096+current,.681),vec2(.019,.007)),sheet.w);
  squall+=.87*plume(stormOffset(uv,vec2(.028+1.4*current,.431),vec2(.022,.006)),sheet.z);
  return mix(paint,vec3(.942,1.,1.),sat(.66*squall+.42*veil));
 }
 vec3 paint=mix(vec3(.115,.372,.675),vec3(.269,.606,.82),.46+.38*cos(h*7.3));
 paint+=vec3(.076,.086,.093)*(.70*bands+1.67*rows);
 paint-=vec3(.037,.045,.055)*(lane(h,-.44,.076)+lane(h,.298,.137));
 paint+=vec3(.11,.076,.064)*smoothstep(.87,1.45,a);
 // Great Dark Spot-like systems drift independently in longitude. Their
 // brighter companion clouds trail the vortex on its poleward side.
 vec2 p=stormOffset(uv,vec2(.055+current,.379+.002*sin(t*1.72)),vec2(.043,.041));
 vec2 q=stormOffset(uv,vec2(.183+current*.73,.648),vec2(.022,.029));
 p.y+=p.x*.15;
 float dark=min(length(p),length(q));
 float eddy=noise3(vec3(turn(t*1.38)*p*2.7,.35*t))-.5;
 float eye=1.-smoothstep(.54,1.19,dark+.21*rows+.21*eddy);
 paint=mix(paint,vec3(.052,.182,.399)+.044*eddy+.062*rows,eye*.89);
 float companion=plume((p-vec2(.24,-.934))*vec2(1.46,3.8),sheet.w+.31*sheet.z);
 companion+=.92*plume((p-vec2(-.576,.84))*vec2(2.17,5.),.83*sheet.z+.37*sheet.w);
 companion+=.56*plume((p-vec2(-.29,-1.18))*vec2(2.43,7.4),sheet.z-.22*sheet.w);
 companion+=.72*plume((q-vec2(0.,-.81))*vec2(1.54,4.),sheet.y);
 // Bright high-altitude methane trains split as air rises over the
 // vortex. Their filaments move with the faster upper wind and cast
 // displaced blue shadows on the lower, optically thicker deck.
 vec2 lee=p-vec2(.43+.061*sin(t*2.7),-.956);
 float band=lee.y+.161*sin(lee.x*3.1+t*.18)+.196*sheet.z;
 float tail=exp(-sq((lee.x-.93)/1.55));
 float cloud=lane(band,.022,.068)+.58*lane(band,-.129,.042)+.45*lane(band,.202,.036);
 cloud*=tail*smoothstep(-.28,.20,sheet.w+.43*sheet.z);
 float shadow=tail*lane(band,.121,.121);
 vec2 high=stormOffset(uv,vec2(.411+1.57*current,.294),vec2(.05,.01));
 float thread=plume(high,sheet.w+.14*sheet.z);
 thread+=.42*plume((high-vec2(1.95,.28))*vec2(.61,1.64),sheet.z);
 paint*=1.-.206*shadow-.124*veil;
 return mix(paint,vec3(.914,.983,1.),sat(.89*companion+.66*veil+.74*cloud+.89*thread));
}
vec3 youngClouds(vec4 sheet,float bands,float mu){
 float k=float(giantType)-4.;
 float pattern=.48+sheet.y*.63+.15*sheet.z+.32*bands+.172*sin(sheet.x*(12.+k)+k);
 float bright=smoothstep(.033,.939,pattern);
 // Interpretive visible palettes for the HR 8799 companions. Cooler,
 // patchier clouds on b give way to a thicker silicate haze farther in.
 vec3 dark=vec3(.133,.118,.165),high=vec3(.652,.571,.499);
 if(giantType==6){dark=vec3(.27,.12,.128);high=vec3(.891,.67,.469);}
 if(giantType==7){dark=vec3(.183,.138,.25);high=vec3(.785,.531,.512);}
 if(giantType==8){dark=vec3(.307,.106,.086);high=vec3(.979,.703,.422);}
 vec3 dust=mix(dark,high,bright);
 dust+=vec3(.24,.191,.179)*smoothstep(.60,1.12,pattern+sheet.w*.36);
 if(giantType==4){
  // WASP-12 b has a dark, absorbing day side. The red continuum is
  // emission from hot gas, with brighter jets exposed through the haze.
  float day=smoothstep(-.23,.93,mu);
  float heat=.28+.63*day+.39*sheet.y+.12*bands;
  dust=mix(vec3(.073,.043,.059),vec3(.67,.206,.068),sat(heat));
  dust+=vec3(.19,.254,.146)*smoothstep(.72,1.24,heat+sheet.w*.16);
  dust=mix(dust,vec3(.15,.124,.166)+.18*bright,.54*(1.-day));
 }
 return dust;
}
// Generated worlds have their own paired vortices. The anticyclone
// and its smaller neighbor turn in opposite directions and travel
// together on the simulated jet. Keep both continuous across longitude.
vec3 surveyDeck(vec2 uv,vec4 sheet,float bands){
 bool ice=giantType==3;
 vec3 dye=sqrt(tint);
 float lat=sheet.x;
 float seed=fract(mwStorm.z*411.61);
 float pattern=.47+.39*bands+.65*sheet.y+.21*sheet.z+.134*sin(lat*(14.+seed*8.)+seed*27.);
 vec3 deep=ice?mix(vec3(.036,.124,.382),dye*vec3(.11,.40,.73),seed):
   mix(vec3(.152,.078,.119),dye*vec3(.47,.37,.31),seed);
 vec3 high=mix(dye,vec3(1.),ice?.21:.35);
 vec3 paint=mix(deep,high,smoothstep(-.19,1.08,pattern));
 paint+=vec3(.12,.133,.168)*smoothstep(.72,1.16,pattern+.35*sheet.w);
 float hemisphere=sign(mwStorm.y-.5);
 vec2 axes=mwStorm.z*vec2(1.,1.16+.42*seed);
 vec2 p=stormOffset(uv,mwStorm.xy,axes);
 p.y*=hemisphere;
 float timeDays=weatherTime/dayLength;
 if(abs(p.x)<4.4&&abs(p.y)<3.7){
  float phase=timeDays*(1.13+seed*.78);
  vec2 q=(p-vec2(1.37,.79))*vec2(1.75,1.89);
  vec2 curl=turbulentPair(vec3(p*2.35,.27*timeDays));
  float r=length(p+.11*curl);
  float s=length(q-.19*curl);
  vec2 flow=turn(phase+.98*r)*p;
  vec2 eddy=turn(-phase*1.57-1.42*s)*q;
  vec2 channels=turbulentPair(vec3(flow*5.2,.43*timeDays)+vec3(1.3*curl,seed));
  float rolls=channels.x+.42*turbulentPair(vec3(flow*16.3,1.7*channels.y)).y;
  float haze=.61+.21*sheet.w+.53*rolls;
  vec3 core=ice?deep*.61:mix(deep*.73,vec3(.758,.241,.093),.48+.38*seed);
  vec3 eye=mix(core,high,.23+.24*rolls+.12*sin(18.*r+rolls*3.4));
  float crown=lane(r,.91+.045*rolls,.164)+.54*lane(r,1.23+.052*sheet.w,.094);
  paint=mix(paint,eye,1.-smoothstep(.69,1.1,r+.079*rolls));
  vec3 bright=mix(high,vec3(1.),.73);
  paint=mix(paint,bright,sat(crown*haze+.21*lane(r,.43,.09)));
  float spin=turbulentPair(vec3(eddy*5.4,.39*timeDays)).x;
  paint=mix(paint,deep,.81*(1.-smoothstep(.54,1.06,s+.16*spin)));
  paint=mix(paint,bright,sat((.78+.72*spin)*lane(s,.91+.09*spin,.23)));
  float tail=exp(-sq((p.x-1.52)*.64))*lane(p.y,-.92+.19*curl.y+.14*p.x,.13);
  paint=mix(paint,bright,tail*sat(.63+sheet.w));
 }
 return paint;
}
vec3 giantDeck(vec2 uv,vec4 sheet,float mu){
 float h=sheet.x;
 float rows=sin(h*23.)*.31+sin(h*43.+.7)*.221+sin(h*98.)*.16+sin(h*166.+.9)*.091;
 rows+=.37*(textureLod(randomMap,vec2(.18,h*.26),0.).b-.5);
 rows+=.18*(textureLod(randomMap,vec2(.72,h*.75),0.).g-.5);
 if(mwStorm.z>0.)return surveyDeck(uv,sheet,rows);
 if(giantType==1)return saturnClouds(uv,sheet,rows);
 if(giantType==2||giantType==3)return methaneClouds(uv,sheet,rows);
 if(giantType==10){
  // HD 189733 b. Cobalt light scattered by a very hot haze. The detailed
  // distributions of silicate grains and zonal winds are illustrative.
  float band=.43+.19*cos(h*7.9)+.32*rows+.61*sheet.y;
  vec3 clouds=mix(vec3(.021,.071,.227),vec3(.124,.393,.818),smoothstep(.06,.68,band));
  float jet=lane(h,.21,.066)+lane(h,-.38,.13)+lane(h,.68,.16);
  return mix(clouds,vec3(.615,.793,.942),smoothstep(.52,1.08,band+.42*sheet.w)*(.28+.62*jet));
 }
 if(giantType==11){
  float band=.57+.47*rows+.49*sheet.y+.19*sheet.z+.093*cos(h*16.);
  vec3 gold=mix(vec3(.423,.211,.165),vec3(.924,.686,.412),smoothstep(.052,.798,band));
  return mix(gold,vec3(1.,.952,.778),smoothstep(.58,.98,band+.26*sheet.w)*.793);
 }
 if(giantType==9){
  float f=.484+rows*.41+.43*sheet.y+.11*sheet.z;
  vec3 ice=mix(vec3(.036,.16,.216),vec3(.213,.51,.575),smoothstep(.04,.53,f));
  ice=mix(ice,vec3(.935,.927,.818),smoothstep(.36,.86,f));
  float brass=smoothstep(.39,.85,sin(h*13.+.53*sheet.w))*smoothstep(.06,.68,abs(h));
  return mix(ice,vec3(.978,.577,.301)*(.43+.61*f),.62*brass);
 }
 if(giantType==0){
  // Map loading fallback. Keep the two ochre equatorial belts separate.
  float a=abs(h);
  float b=lane(a,.22,.077)+.69*lane(a,.49,.088)+.49*lane(a,.81,.053);
  return mix(vec3(.906,.849,.761),vec3(.668,.354,.192),.73*b)
    +vec3(.14*rows+.24*sheet.y+.11*sheet.z);
 }
 return youngClouds(sheet,rows,mu);
}
