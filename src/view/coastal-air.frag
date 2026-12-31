// In the ascent scenario the pilot has selected a fair-weather window.
// Follow individual shallow cumuli over the rotating coastal plain. All
// camera and sample positions use local east, south, height in kilometres.
uniform vec3 launchSite; // east, south and seconds since release
vec3 coastalAir(vec3 rd,vec3 up,vec3 sky,float h,float v,float path,bool hit){
 if(h>=23.)return sky;
 vec3 east=normalize(vec3(-up.z,1.e-7,up.x));
 vec3 south=cross(east,up);
 vec3 ray=vec3(dot(rd,east),dot(rd,south),v);
 vec3 sun=vec3(dot(light,east),dot(light,south),dot(light,up));
 float day=smoothstep(-.088,.14,sun.z)*sunlit;
 float dusk=1.-smoothstep(.045,.41,sun.z);
 float forward=pow(max(0.,dot(rd,light)),8.);
 vec3 low=vec3(.83,.88,.938)*day+vec3(.018,.026,.049);
 low*=mix(vec3(1.),vec3(1.35,.86,.625),dusk);
 float marine=exp(-19.*abs(v))*exp(-.235*h);
 // Coastal aerosols veil a band just above the waterline.
 sky=mix(sky,low,.54*marine);
 if(h>4.8&&v>=0.||h<1.01&&v<=0.)return sky;
 float a=max(0.,v>=0.?(1.-h)/max(.002,v+.004):(h-4.8)/max(.01,-v));
 float b=v>=0.?(4.8-h)/max(.002,v):(h-.96)/max(.001,-v);
 b=min(b,hit?path:90.);
 if(b<=a)return sky;
 float now=launchSite.z;
 vec2 wind=vec2(4.87,-1.23)*now*.001;
 float side=smoothstep(-.2,.7,dot(sun,ray));
 float trans=1.;
 vec3 lit=vec3(0.);
 float lengthKm=b-a;
 int steps=detail?28:18;
 if(lengthKm>16.)steps+=6;
 float stride=lengthKm/float(steps);
 vec4 jitter=textureLod(rayOffsets,gl_FragCoord.xy/64.,0.)-.5;
 float m=.54*smoothstep(7.,32.,lengthKm);
 for(int j=0;j<34;j++){
  if(j>=steps||trans<.012)break;
  // Integration planes are fine near the observer, with sub-pixel jitter
  // to soften the shallow diagonal rays that graze a cloud base.
  float fj=float(j);
  float q=(fj+.5+.49*jitter[j&3])/float(steps);
  float d=a+lengthKm*q*(1.+m*(q-1.));
  float z=h+d*v+d*d*(1.-v*v)*.00007848;
  if(z<1.01||z>4.8)continue;
  vec2 ground=launchSite.xy+ray.xy*d;
  vec2 xy=ground-wind-vec2(.24*z,.084*sin(z*1.6));
  vec3 p=vec3(xy,z)+vec3(3.21,6.51,-1.47);
  float area=noise3(vec3(p.xy*.108,.17));
  float mass=noise3(p*.383+vec3(.23*area,.46*area,-now*.001));
  vec3 uv=p*.116+mass*.039;
  vec2 loft=textureLod(droplets,uv,clamp(stride*.39-.27,0.,1.5)).rg;
  float cushion=.44*area+.32*mass+.24*loft.x;
  float base=1.36+.32*(mass-.5)+.19*(loft.g-.5);
  float lid=base+.23+3.01*smoothstep(.42,.78,cushion);
  float rise=smoothstep(base-.23,base+.24,z);
  float cap=1.-smoothstep(lid-.46,lid+.19,z);
  float runway=smoothstep(1.75,4.7,length(ground));
  float weight=rise*cap*runway;
  if(weight<.003||cushion<.354)continue;
  vec2 wisps=textureLod(droplets,p.yzx*.46+loft.x*.056+now*.00023,clamp(d*.042-.48,0.,2.8)).rg;
  float body=cushion+.129*(loft.y-.5)+dot(vec2(.119,.078),wisps-.5);
  float density=weight*smoothstep(.496,.649,body);
  if(density<.001)continue;
  float high=smoothstep(base,lid+.01,z);
  // Probe the sun-facing side at two scales. Broken edges are bright and
  // the lower central mass reflects the diffuse blue of the nearby sky.
  vec2 cover=textureLod(droplets,uv+sun*.048,.5).rg;
  float nearShade=sat(body*1.4+dot(cover-loft,vec2(.88,.16))-.34);
  float deep=noise3(p*.383+sun*.51+vec3(.23*area,.46*area,-now*.001));
  float shadow=sat(.46+nearShade*.81+(deep-mass)*1.31-.53*high-.18*rise);
  vec3 paint=mix(vec3(1.055,1.036,.993),vec3(.394,.488,.614),shadow);
  paint*=.86+.25*high+.085*wisps.y;
  paint+=vec3(.32,.259,.166)*forward*pow(1.-shadow,2.)+.047*side;
  paint*=mix(vec3(1.),vec3(1.28,.764,.567),dusk);
  paint=paint*day+vec3(.018,.025,.048)*(1.-day);
  float haze=1.-exp(-.021*d);
  paint=mix(paint,mix(low,sky,.42),haze);
  float width=stride*(1.+m*(2.*q-1.));
  float alpha=trans*(1.-exp(-density*width*2.15));
  lit+=paint*alpha;
  trans-=alpha;
 }
 float fade=1.-smoothstep(8.,23.,h);
 skyTransmission*=mix(1.,trans,fade);
 return mix(sky,lit+trans*sky,fade);
}
