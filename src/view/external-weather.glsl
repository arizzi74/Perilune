uniform vec3 externalWeather;

float orbitalWeatherMix(){
 // Rejoin the same terrain and low-level cloud model used by the
 // descent view through a broad altitude range.
 return smoothstep(98000.,226000.,altitude);
}
float orbitalNoise(vec3 p,float footprint){
 vec3 cell=floor(p),f=fract(p);
 f=f*f*(3.-2.*f);
 vec2 uv=cell.xy+f.xy+vec2(37.,17.)*cell.z;
 float mip=clamp(log2(max(1.,footprint)),0.,7.);
 float a=textureLod(randomMap,(uv+.5)/256.,mip).r;
 float b=textureLod(randomMap,(uv+vec2(37.5,17.5))/256.,mip).r;
 return mix(a,b,f.z);
}
float orbitalFootprint(vec3 n,vec3 ray,float distance,float pixel){
 return clamp(pixel*max(.038,distance)/max(.055,abs(dot(n,ray))),.000007,.105);
}
vec2 orbitalCloudStructure(vec3 p,float footprint){
 vec3 seed=vec3(3.21,6.17,10.48)*geology.x;
 float water=externalWeather.y,desert=externalWeather.z;
 float basin=cloudField(p);
 float humidity=.021*water-.026*desert+coastParams.w*.62;
 float support=1.-smoothstep(.037,.156,abs(basin+humidity-.514));
 vec3 wind=spinY(p,.044*(basin-.5));
 float tuft=orbitalNoise(turn*wind*176.+seed,footprint*176.);
 float strands=orbitalNoise(wind*vec3(273.,467.,295.)+tuft*1.8+seed*.57,footprint*467.);
 float breakage=.116*(tuft-.50)+.096*(strands-.50);
 if(detail&&footprint<.0027){
  float filament=orbitalNoise(p*961.+2.4*strands+seed*.39,footprint*961.);
  breakage+=.077*(filament-.50)*(1.-smoothstep(.00133,.0027,footprint));
 }
 float density=basin+humidity+breakage*(.48+.70*support);
 return vec2(smoothstep(.474,.631,density),density);
}
float orbitalCloudShadow(vec3 n,float footprint){
 float mu=dot(n,light);
 if(mu<.08)return 0.;
 float base=6300./max(1.,radius);
 vec3 deck=normalize(n+light*(base/max(.15,mu)));
 vec3 p=tradewinds(deck,externalWeather.x);
 float humidity=.021*externalWeather.y-.026*externalWeather.z+coastParams.w*.62;
 float amount=cloudField(p)+humidity;
 return smoothstep(.482,.630,amount)*smoothstep(.08,.30,mu)*(1.-.52*smoothstep(.004,.016,footprint));
}
vec4 orbitalClouds(vec3 point,float mu,float sun,float thickness,float footprint){
 float blend=orbitalWeatherMix();
 if(blend<.001)return clouds(point,mu,sun,thickness);
 vec3 n=normalize(point);
 float wind=externalWeather.x;
 vec3 flow=tradewinds(n,wind);
 vec2 pile=orbitalCloudStructure(flow,footprint);
 vec3 seed=vec3(7.14,3.98,1.27)*geology.x;
 vec3 upper=tradewinds(n,wind*1.77+8.);
 float vapor=orbitalNoise(turn*upper*19.+seed,footprint*19.);
 vec3 wisp=spinY(upper,.086*(vapor-.5));
 float wisps=orbitalNoise(wisp*vec3(44.,169.,56.)+vapor*2.7+seed,footprint*169.);
 float filaments=orbitalNoise(turn*wisp*vec3(133.,369.,142.)+wisps*1.3+seed,footprint*369.);
 float iceCloud=smoothstep(.526,.702,.35*vapor+.48*wisps+.17*filaments);
 iceCloud*=.29+.23*externalWeather.z;
 float day=smoothstep(-.123,.128,mu);
 vec3 tangentLight=light-n*mu;
 float offset=max(.0014,footprint*.57);
 float relief=orbitalNoise((flow+tangentLight*offset)*143.+seed*.43,footprint*143.);
 float shadow=smoothstep(.44,.77,pile.y)*(.74+.26*mu);
 float glow=.43+.53*shadow+.36*(.5-relief)*(1.-sq(mu));
 vec3 low=mix(vec3(.60,.662,.745),vec3(.997,.975,.936),clamp(glow,.22,1.));
 vec3 high=mix(vec3(.74,.816,.93),vec3(.986,.975,1.),.29+.48*filaments);
 float opacity=(1.-(1.-.91*pile.x)*(1.-iceCloud))*(1.-.16*smoothstep(.011,.045,footprint));
 vec3 albedo=mix(low,high,iceCloud/max(.001,opacity));
 vec3 radiance=albedo*(.035+sun*day*(.235+.78*sqrt(sat(mu))));
 radiance+=vec3(.297,.121,.064)*sun*(1.-smoothstep(.019,.184,abs(mu)))*(.33+.67*pile.x);
 vec4 orbital=vec4(radiance,opacity*thickness);
 if(blend>.999)return orbital;
 return mix(clouds(point,mu,sun,thickness),orbital,blend);
}
vec3 orbitalSurface(vec3 ray,vec3 p,vec3 n,vec2 uv,float distance,float mu,float sunlight,float pixel){
 vec3 surface=windsAndHaze(ray,p,n,uv,distance,mu,sunlight);
 float blend=orbitalWeatherMix();
 if(blend<.001||mu<=0.)return surface;
 float footprint=orbitalFootprint(n,ray,distance,pixel);
 vec3 ground=normalize(p);
 float shadow=orbitalCloudShadow(ground,footprint);
 vec2 shore=coastline(ground);
 float liquid=(1.-smoothstep(-.002,.003,shore.x))*(1.-smoothstep(-.036,.016,shore.y));
 // Water inherits the surveyed coastline and ice boundaries. Below a
 // pixel, sea state changes the specular lobe instead of drawing waves.
 if(liquid>.001){
  float facing=max(.035,-dot(n,ray));
  float transmission=exp(-.121/facing*sat(distance*radius/((scaleH()/facing)+.1)));
  vec3 bisector=normalize(light-ray);
  float normalFacing=max(.008,dot(n,bisector));
  float slope=max(0.,1./sq(normalFacing)-1.);
  float seaState=orbitalNoise(ground*59.7+geology.x,footprint*59.7);
  float variance=.009+.00070*externalWeather.x+.007*seaState;
  float fresnel=.020+.980*pow(1.-sat(dot(-ray,bisector)),5.);
  float reflection=1.-exp(-.38*fresnel*exp(-slope/variance)/variance);
  float oldGlint=pow(normalFacing,175.);
  vec3 specular=vec3(1.,.873,.665)*reflection;
  vec3 former=vec3(.79,.65,.41)*oldGlint;
  float shoal=smoothstep(-.042,-.004,shore.x);
  vec3 water=vec3(.011,.026,.034)*shoal*(.61+.39*seaState)*sqrt(mu)
   + (specular-former)*smoothstep(0.,.079,mu);
  surface+=blend*liquid*sunlight*transmission*water;
 }
 float shade=shadow*blend*sunlight*(.173+.108*liquid);
 return max(vec3(0.),surface*(1.-shade)+vec3(.003,.006,.010)*shade);
}
