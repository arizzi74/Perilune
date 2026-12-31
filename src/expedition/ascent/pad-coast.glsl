// Wind over the Gulf, calcareous sand, shell ridges and tidal flats.
// The shoreline is drawn in the pad's east/south tangent plane. All
// channels and islands are invented and stationary in that frame.
uniform sampler2D yardNoise;
uniform vec3 yardEye,yardHaze,yardSun;
uniform float yardNight,yardTime;
varying vec3 land;

const mat2 sweep=mat2(.813,.582,-.582,.813);
float saturate1(float x){return clamp(x,0.,1.);}
vec2 field(vec2 q){
 vec2 s=fract(q);
 s=s*s*(3.-2.*s);
 return texture2D(yardNoise,(floor(q)+s+.5)/256.).rg-.5;
}
vec2 basin(vec2 p){
 vec2 v=field(p);
 p=sweep*p*2.091;
 v+=.531*field(p+v*.78);
 p=sweep*p*2.13;
 v+=.282*field(p-v*.93);
 v+=.14*field(sweep*p*2.41);
 return v;
}

vec3 wash(vec2 p,float beach,float water,vec3 look,float air,float pixel,float across,float day){
 float t=yardTime;
 float exposed=smoothstep(.15,.83,water);
 float shallow=smoothstep(-6.,168.,beach);
 vec2 drift=vec2(1.46*t,-.26*t);
 vec2 driftLine=field((p+drift)*vec2(.026,.015));
 vec2 swell=field((p+drift)*vec2(.082,.038));
 vec2 normal=swell*.119+field(sweep*(p+drift)*.281)*.114;
 float spacing=beach+2.55*swell.y+2.23*normal.y;
 // Resolve individual breakers only while the crest spacing exceeds
 // several screen pixels. Distant surf approaches an average whitecap.
 float resolved=1.-smoothstep(1.31,5.,max(.234*pixel,across));
 float phase=spacing*.446+t*1.09+3.64*driftLine.y;
 float trains=sin(phase)+.39*sin(phase*1.79+.96*swell.x);
 float breaker=1.-smoothstep(15.,102.,spacing);
 normal.x+=.09*cos(phase)*exposed*breaker*resolved;
 normal+=field((p+drift*.36)*vec2(1.05,2.4))*.155;
 #if COAST_DETAIL == 1
  normal+=field(sweep*(p-drift*.4)*3.2)*.107;
 #endif
 normal*=.32+.94*exposed;
 vec3 n=normalize(vec3(normal.x,1.,normal.y));
 vec3 h=normalize(look+yardSun+vec3(.001));
 float sun=max(0.,dot(n,h));
 float reflectivity=pow(1.-saturate1(dot(look,n)),3.);
 float spark=pow(sun,230.)+.61*pow(sun,37.);
 vec3 shallowColor=vec3(.068,.306,.284);
 vec3 blue=mix(shallowColor,vec3(.018,.138,.187),shallow);
 blue=mix(blue,vec3(.013,.082,.127),smoothstep(102.,3440.,beach));
 vec3 creek=mix(vec3(.122,.219,.182),vec3(.048,.139,.149),smoothstep(-.046,.164,air));
 vec3 body=mix(creek,blue,exposed)*(1.+.154*swell.y+.075*swell.x+.182*driftLine.x);
 vec3 glow=mix(vec3(1.,.51,.19),vec3(1.,.933,.814),smoothstep(.04,.44,yardSun.y));
 body*=.067+.95*day;
 body=mix(body,yardHaze*(.415+.224*day),.026+.731*reflectivity);
 body+=glow*spark*(.81+1.91/(1.+pixel*.38))*smoothstep(-.025,.16,yardSun.y);
 float shore=exposed*breaker*(1.-smoothstep(10.,48.,pixel));
 float surge=.612*trains+swell.x+.49*swell.y+.71*normal.x+.24*driftLine.x;
 float foam=shore*mix(.124,.65*smoothstep(.49,.893,surge),resolved);
 foam+=.69*(1.-smoothstep(.1,5.75+pixel*.24,abs(spacing+1.79*sin(.63*t+swell.x))))/(1.+pixel*.074);
 return mix(body,vec3(.881,.916,.85)*(.032+.91*day),saturate1(foam));
}

void main(){
 vec2 p=land.xz;
 float r=length(p);
 if(r>24100.)discard;
 vec3 delta=yardEye-land;
 float d=length(delta);
 vec3 look=delta/max(1.,d);
 float pixel=min(400.,max(.011,max(length(dFdx(p)),length(dFdy(p)))));
 float day=smoothstep(-.08,.21,yardSun.y);
 // A long shallow beach east of the pad. Longer swells form parallel
 // lines of breakers around the banks while inland pools stay calmer.
 vec2 warp=basin(p*.00072+vec2(16.32,28.35));
 vec2 shoal=basin(sweep*p*.00463+warp*.9);
 float shore=p.x-535.-.053*p.y-32.*sin(p.y*.002)-14.*shoal.x;
 float across=fwidth(shore);
 float surf=smoothstep(-.86*across-2.,across*.86+1.,shore);
 vec3 color=vec3(0.);
 float wet=0.;
 if(surf<.999){
  vec2 q=abs(p+vec2(20.,7.));
  float edge=max(max(q.x-146.,q.y-122.),(q.x+q.y-239.)*.7071);
  vec2 channel=basin(p*vec2(.00154,.00261)+warp*.87+vec2(29.3,17.4));
  vec2 fine=field(p*.092+shoal*1.62);
  float m=channel.x-.43*channel.y+.179*shoal.y+.072*shoal.x+.041*fine.x;
  float estuary=p.y+980.+.113*p.x+1190.*warp.y+319.*shoal.x;
  float creek=.159*(1.-smoothstep(25.,156.,abs(estuary)))-.061;
  float island=1.-smoothstep(-361.,-138.,shore);
  float marsh=m+.44*warp.x+creek;
  float inland=smoothstep(25.,97.,edge)*island;
  // Keep the access causeway dry. White shell fragments collect at its
  // edges, and in the pale band around the salt pools.
  float way=abs(p.y-(31.-(p.x+148.)*.085+19.*smoothstep(600.,1350.,-p.x)*sin(p.x*.0018)));
  float bay=max(abs(p.x+2740.)-530.,abs(p.y-540.)-345.);
  float track=p.x<-139.?way:1.e5;
  inland*=smoothstep(9.,31.,track)*smoothstep(23.,184.,bay);
  float blur=min(.114,.004+.0021*pixel);
  wet=smoothstep(.03-blur,.056+blur,marsh)*inland;
  float mud=1.-smoothstep(.014,.153,abs(marsh-.034));
  float tussocks=field(p*.405+fine).y;
  float grain=texture2D(yardNoise,p*.0079).b-.5;
  vec2 ridge=field(p*vec2(.054,.012)+shoal.y);
  float meadow=.422+shoal.y*.38+.356*fine.x+.24*tussocks+.16*grain+.178*channel.x+.14*ridge.x;
  float reeds=smoothstep(.32,.68,meadow);
  vec3 sand=mix(vec3(.224,.183,.124),vec3(.53,.45,.32),.58+.42*fine.y+.29*shoal.x+.173*grain);
  vec3 grass=mix(vec3(.046,.073,.035),vec3(.217,.224,.098),reeds);
  grass*=.95+.68*grain+.46*tussocks+.34*fine.x+.217*shoal.x;
  color=mix(grass,sand,smoothstep(.56,.83,meadow+.237*channel.y));
  color=mix(color,sand*.894,mud*.95*inland);
  color=mix(color,vec3(.195,.17,.12),mud*.68*smoothstep(-.04,.04,marsh)*inland);
  color=mix(color,sand,.68*(1.-smoothstep(2.,31.,edge+12.*tussocks+9.*fine.y)));
  color=mix(color,sand,smoothstep(-102.,-42.,shore+34.*shoal.y+22.*fine.x+27.*ridge.x));
  color=mix(color,sand*.645,1.-smoothstep(-4.,23.,-shore));
  float trim=1.-smoothstep(2.,8.+pixel*.31,min(edge,bay)+3.*fine.y+2.31*tussocks);
  color=mix(color,vec3(.157,.149,.124)*(.83+.53*grain+.32*ridge.x),trim);
  float rut=abs(edge-9.1+.36*ridge.x);
  color*=1.-.24*(1.-smoothstep(.93,2.1+pixel*.23,rut))/(1.+.18*pixel);
  if(track<18.+pixel){
   float shoulder=1.-smoothstep(7.,11.+pixel,track);
   float road=1.-smoothstep(5.43-.45*pixel,5.86+.44*pixel,track);
   color=mix(color,sand*.86,shoulder);
   color=mix(color,vec3(.091,.086,.084)*(.92+.26*fine.x),road);
   float strip=min(abs(track-5.01),track);
   color=mix(color,vec3(.59,.53,.36),(1.-smoothstep(.025,.18+pixel,strip))/(1.+pixel*3.1));
  }
  color*=.02+day*(.37+.95*max(0.,yardSun.y));
  // The retreated industrial lights form a quiet counterpoint to the
  // tower lamps at night, without lighting the tidal flats.
  float pane=field(p*.169).x;
  float points=max(0.,pane-.329)*3.4;
  float development=1.-smoothstep(-79.,73.,bay);
  float town=smoothstep(4190.,7760.,-p.y)*smoothstep(.04,.36,shoal.y);
  color+=yardNight*points*vec3(.95,.497,.176)*max(development,town);
 }
 if(max(wet,surf)>.001){
  vec3 water=wash(p,shore,surf,look,.13+warp.x,pixel,across,day);
  color=mix(color,water,max(wet,surf));
 }
 float haze=1.-exp(-max(0.,d-113.)*.000126);
 color=mix(color,yardHaze,min(.996,haze));
 float edge=1.-smoothstep(13100.,24100.,r);
 edge*=1.-smoothstep(2400.,7900.,yardEye.y);
 gl_FragColor=vec4(color,edge);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
}
