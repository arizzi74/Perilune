// False-color UV (Jupiter, Saturn, Uranus) and infrared (Neptune) emission.
// The emission curves are fixed in the body's magnetic frame.
varying vec3 vRay;
uniform vec3 axisX,axisY,axisZ;
uniform vec3 eye;
uniform float flatten,phase,shimmer,pixel;
uniform vec3 dipole,meridian,east;
uniform vec3 northFoot[4],southFoot[4];
uniform vec4 shell; // equatorial radius, peak height, thickness (km), colatitude (rad)
uniform int planet,steps;
uniform sampler2D flow,ringProfile;
uniform vec2 ringLimits;

float bell(float x){return exp(-x*x);}
float gauss2(vec2 x){return exp(-dot(x,x));}
mat2 turn(float t){
 float c=cos(t),s=sin(t);
 return mat2(c,s,-s,c);
}
vec3 jitter(vec2 uv){
 vec2 i=floor(uv),t=fract(uv);
 return textureLod(flow,(i+.5+t*t*(3.-2.*t))/256.,0.).rgb-.5;
}
vec2 magnet(vec3 p){
 return vec2(dot(p,meridian),dot(p,east));
}
// Each satellite gets two emission spots with a wake along the magnetic
// parallel. Io drives the brightest and longest train. Callisto is faint
// and normally hard to separate from the main oval.
vec3 spots(vec2 xy,float side,float blur){
 vec3 color=vec3(0.);
 for(int i=0;i<4;i++){
  vec3 spot=side>0.?northFoot[i]:southFoot[i];
  vec2 foot=magnet(spot);
  float r=length(foot);
  float arc=(xy.y*foot.x-xy.x*foot.y)/max(r,.01);
  float lat=length(xy)-r;
  if(dot(xy,foot)<0.||abs(lat)>.075)continue;
  float intensity=i==0?1.:i==1?.44:i==2?.61:.18;
  float width=(i==0?.009:i==1?.0055:.0064)+blur;
  float point=gauss2(vec2(arc*.65,lat)/width);
  float halo=gauss2(vec2(arc*.58,lat)/(width*3.1));
  float trail=exp(-abs(arc)*(i==0?7.:27.))*smoothstep(-.012,.013,arc);
  float path=lat-.004*sin(arc*52.+phase)*smoothstep(.0,.04,arc);
  float rib=bell(path/(.55*width))*(.8+.20*cos(arc*177.-phase));
  color+=intensity*(vec3(1.,.98,.88)*point*1.6+vec3(.17,.48,1.)*halo*.75+
        vec3(.33,.66,1.)*trail*(rib+bell(path/(width*1.6))*.3));
 }
 return color;
}
vec3 radiance(vec3 p,float dh,float blur){
 float m=dot(p,dipole);
 if(abs(m)<.778)return vec3(0.);
 float side=sign(m);
 vec2 uv=magnet(p);
 // Flux tubes spread gently as altitude increases. Work in a circular
 // coordinate patch to avoid any branch discontinuity at the meridian.
 vec2 xy=uv*inversesqrt(max(.9,1.+dh*shell.z/shell.x));
 float rho=length(xy);
 vec2 radial=xy/max(.001,rho);
 float angle=asin(clamp(rho,.0,1.));
 vec2 u=turn(.235*phase*side)*xy;
 vec3 n=jitter(11.*u+vec2(.65,side*3.5));
 vec3 eddies=jitter(46.*u+1.07*n.rg+vec2(-.33,.16)*phase);
 vec3 fine=jitter(154.*u+1.41*eddies.rg+vec2(.21,.56)*phase);
 float wrinkle=.009*eddies.x+.003*fine.y;
 float shade=.42+.41*n.z+.38*eddies.z+.29*fine.z;
 float flowRate=phase*side;
 float fold=dot(turn(.21*flowRate)*radial,vec2(.7,.64));
 float d=angle-shell.w-.033*n.y-wrinkle-.014*fold;
 // A broad and a narrow sector break the symmetry of the Jovian oval.
 // The irregular outline is illustrative. A high-order Juno field model
 // would also change the mapping of individual moon footprints.
 vec2 arcDir=turn(.78*side)*radial;
 float widening=bell((arcDir.y-.36)/.39)*smoothstep(.0,.56,arcDir.x);
 float kink=bell((arcDir.x+.35)/.31)*smoothstep(.25,.91,-arcDir.y);
 if(planet==0)d+=.039*widening-.028*kink+.019*arcDir.x*arcDir.y;
 float w=.0044+blur;
 float arc=bell(d/w)*(.0044/w);
 float layer=bell((d-.004)/.019);
 float diffuse=bell(d/.058);
 float second=d-.046-.03*n.r-.013*eddies.z;
 float outer=bell(second/(.0036+blur))*.004/(.004+blur);
 float rift=bell((d+.021+.019*n.g)/(.0024+blur))*.003/(.003+blur);
 // Above each hotRegion region are filaments with slightly differing phase.
 vec2 along=turn(.03*shimmer)*radial;
 float stripe=jitter(along*40.+eddies.xy*.5).g;
 float rays=.94+.30*stripe+.12*fine.x;
 float flutter=(.93+.07*sin(2.*shimmer+15.*n.g))*rays;
 float bright=pow(max(.04,shade),1.25)*flutter;
 float cap=1.-smoothstep(.08,shell.w,angle);
 vec3 color=vec3(0.);
 if(planet==0){
  float knots=pow(max(.0,.64+n.z),2.)*(.55+eddies.x);
  float intensity=.9+.45*arcDir.x+.88*kink;
  float whole=(.29+1.75*bright)*arc+.14*rift+outer*knots*.71;
  color=vec3(.35,.91,1.)*whole*intensity+vec3(.023,.44,1.)*layer*(bright+.24)*intensity+
    vec3(.065,.13,.92)*diffuse*(bright+.18);
  float loop=length(xy+vec2(.088,.037))-.143+.033*n.z+.012*eddies.r;
  float polarArc=bell(loop/.019)*(.21+.48*shade);
  color+=vec3(.07,.38,.99)*cap*(.17+polarArc+knots*.62)*(.53+fine.r*.42);
  color+=spots(xy,side,blur);
 }else if(planet==1){
  float dawn=dot(turn(-flowRate*.41)*radial,vec2(.84,-.54));
  float strength=.24+max(.0,.92+dawn)*(.69+bright*1.35);
  float twirl=bell((d+.045-.04*eddies.z)/(.005+blur))*(.35+.68*n.g);
  color=vec3(.99,.52,.84)*(arc+.36*rift+.33*twirl)*strength+
    vec3(.99,.087,.41)*layer*(bright+.17)*strength+
    vec3(.35,.063,.72)*diffuse*(.4+bright)*strength+
    vec3(.18,.087,.54)*cap*(.06+.13*shade);
 }else{
  // More localized enhancements on Uranus and lower-latitude H3+ emission
  // on Neptune. Avoid giving either ice giant a scaled Jovian oval.
  vec2 q=turn(.29*flowRate)*radial;
  vec2 center=planet==2?vec2(.74,-.673):vec2(.97,.243);
  float a=length(q-center),b=length(q+turn(.95)*center);
  float hotRegion=bell(a/(planet==2?.29:.57))+(planet==2?.81:.38)*bell(b/.43);
  float spotPower=hotRegion*(.19+bright*1.8);
  float band=bell(d/(planet==2?.025:.051));
  float thin=bell((d+.013)/(.008+blur));
  float glow=bell(d/.103)*(.22+.53*bright);
  if(planet==2){
   color=vec3(.35,.9,1.)*spotPower*(thin*.73+band*.96)+
    vec3(.26,.26,1.)*(glow*(spotPower+.065)+.57*layer*spotPower)+
    vec3(.43,.58,.97)*arc*.026;
  }else{
   color=vec3(.12,.95,.94)*spotPower*(band*.8+thin*.28)+
    vec3(.0,.48,.92)*(glow*(spotPower+.06)+.25*diffuse*spotPower)+
    vec3(.44,.77,.94)*band*.026;
  }
 }
 return color*mix(vec3(1.,.8,.93),vec3(.82,.94,1.),smoothstep(-1.,1.,dh));
}
void main(){
 vec3 rd=normalize(vec3(dot(vRay,axisX),dot(vRay,axisY)*flatten,dot(vRay,axisZ)));
 float b=-dot(eye,rd);
 float m=dot(cross(eye,rd),cross(eye,rd));
 float top=1.+(shell.y+2.7*shell.z)*flatten/shell.x;
 if(b<0.||m>=top*top)discard;
 float first=b-sqrt(max(.0,top*top-m));
 float last=m<1.?b-sqrt(1.-m):b+sqrt(max(.0,top*top-m));
 // The upper atmosphere is optically thin. Intersect nested ellipsoids
 // once per Gaussian quadrature layer and carry the path length factor.
 vec3 pole=dipole*vec3(1.,1./flatten,1.);
 float bound=max(abs(dot(eye+first*rd,pole)),abs(dot(eye+last*rd,pole)));
 if(bound*flatten<.764)discard;
 float ringT=1.,ringZ=1e6;
 if(eye.y*rd.y<0.){
  ringZ=-eye.y/rd.y;
  float r=length(eye.xz+ringZ*rd.xz);
  if(r>ringLimits.x&&r<ringLimits.y){
   float t=(r-ringLimits.x)/(ringLimits.y-ringLimits.x);
   float level=log2(max(1.,pixel*float(textureSize(ringProfile,0).x)));
   float opacity=textureLod(ringProfile,vec2(t,.5),level).r;
   ringT=pow(max(.001,1.-opacity),1./max(.045,abs(rd.y)));
  }
 }
 vec3 result=vec3(0.);
 float norm=0.;
 for(int i=0;i<5;i++){
  if(i>=steps)break;
  float dh=4.*((float(i)+.5)/float(steps)-.5);
  float wt=bell(dh);
  norm+=wt;
  float height=shell.y+dh*shell.z;
  // Convert the vertical distance above the local flattened surface.
  float y=(eye+first*rd).y;
  float s=1.+height/shell.x*inversesqrt(1.-(1.-1./(flatten*flatten))*min(y*y,1.));
  if(m>=s*s)continue;
  float root=sqrt(s*s-m);
  float gain=min(3.,.965*s/max(.08,root))*smoothstep(.0,.021,root);
  for(int j=0;j<2;j++){
   if(j==1&&m<1.)break;
   float t=b+(j==0?-root:root);
   vec3 p=normalize((eye+t*rd)*vec3(1.,1./flatten,1.));
   result+=radiance(p,dh,pixel*t*.42)*(gain*wt*(t>ringZ?ringT:1.));
  }
 }
 vec3 col=1.-exp(-result/max(.0001,norm));
 if(dot(col,col)<.000001)discard;
 gl_FragColor=vec4(col,1.);
}
