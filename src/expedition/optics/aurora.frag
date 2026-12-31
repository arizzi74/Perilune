varying vec3 vRay;
uniform vec3 axisX,axisY,axisZ;
uniform vec3 eye,light,magnetic;
uniform float flatten,phase,altitude;
uniform sampler2D flow;
uniform int samples;
const float R=6378.137;
const float low=1.+83./R;
const float high=1.+337./R;
float sq(float t){return t*t;}
float bell(float t){return exp(-t*t);}
vec4 turbulence(vec2 p){
 vec2 t=floor(p),u=fract(p);
 return textureLod(flow,(t+u*u*(3.-2.*u)+.5)/256.,0.);
}
// The magnetic footpoint varies with altitude along a dipole field line.
// Integrate the emission over the visible arc, clipping it at solid Earth.
vec3 curtains(vec3 p,float h,vec3 e1,vec3 e2){
 float r=length(p);
 vec3 unit=p/r;
 float latitude=dot(unit,magnetic);
 float night=1.-smoothstep(-.31,-.015,dot(unit,light));
 if(abs(latitude)<.844||night<.003)return vec3(0.);
 vec2 polar=vec2(dot(unit,e1),dot(unit,e2))/sqrt(r);
 float rad=length(polar);
 vec2 angle=polar/max(rad,.0001);
 vec2 wave=vec2(sin(phase*6.),cos(phase*6.));
 float side=sign(latitude);
 float base=.361+.017*dot(angle,vec2(.76,.64))+.012*side+.0035*cos(phase*12.);
 float across=rad-base;
 if(abs(across)>.124)return vec3(0.);
 vec2 ring=angle*11.+side*33.;
 vec4 broad=turbulence(ring*.326+wave*.79);
 vec2 vortex=(broad.yz-.5)*2.;
 vec4 arc=turbulence(ring*.897+wave*1.1+vortex);
 vec2 warp=ring*2.88+vortex*1.95+(arc.xy-.5)*1.3+wave*1.6;
 vec4 fold=turbulence(warp);
 vec4 fold2=turbulence(4.35*warp+fold.zw*2.+vortex+wave);
 float ribbon=across+.064*(broad.x-.5)+.028*(arc.z-.5)+.012*(fold.x-.5)+.0023*(fold2.x-.5);
 float broadGlow=bell(ribbon*29.);
 float fine=bell(ribbon*193.);
 float narrow=bell((ribbon+.011+.014*(arc.y-.5))*322.);
 float farArc=ribbon-.046+.037*(arc.y-.5)+.024*(fold.z-.5);
 float bands=1.45*fine*.74+.70*narrow+bell(farArc*156.)*(.09+.63*broad.w)+
             .27*bell((ribbon-.019-.024*(arc.w-.5))*122.);
 float raylets=.62+.82*fold2.g+.42*turbulence(19.*warp+wave*4.4).z;
 float intensity=(.064*broadGlow+bands*(.22+.68*arc.x+fold.w*.39)*raylets)*
    (.47+.84*broad.y)*(.74+.26*sin(phase*4.+broad.x*8.));
 // The lower edge is sharp. Higher oxygen emission is taller and diffuse.
 float floorKm=94.+12.*fold2.b+7.*arc.y;
 float z=h-floorKm;
 float green=smoothstep(-6.,11.,z)*exp(-max(0.,z-8.)*(.017+.017*arc.y));
 float red=bell((h-227.-46.*arc.x)/68.);
 float nitrogen=bell((z+.9)/8.6);
 vec3 emissive=vec3(.102,1.08,.51)*green+vec3(.412,.072,.185)*red*.46+
   vec3(.56,.099,.46)*nitrogen*.68+vec3(.128,.134,.57)*bell((z-41.)/41.)*.176;
 return night*intensity*emissive*(1.-smoothstep(291.,337.,h));
}
void main(){
 vec3 rd=normalize(vec3(dot(vRay,axisX),dot(vRay,axisY)*flatten,dot(vRay,axisZ)));
 float b=dot(eye,rd);
 float c=dot(eye,eye);
 float m=c-b*b;
 float top=high*high-m;
 if(top<=0.)discard;
 float root=sqrt(top);
 float first=max(0.,-b-root),last=-b+root;
 if(m<1.&&b<0.)last=min(last,-b-sqrt(1.-m));
 if(last<=first)discard;
 float inner=sqrt(max(0.,low*low-m));
 float exitA=clamp(-b-inner,first,last),enterB=clamp(-b+inner,first,last);
 float lengthA=exitA-first;
 float span=lengthA+last-enterB;
 if(span<=.00001)discard;
 vec3 p=eye+rd*(first+span*.45);
 if(dot(p,light)>.42&&dot(eye+rd*last,light)>.31)discard;
 vec3 sum=vec3(0.);
 // A separate thin airglow shell keeps the limb continuous at lower latitudes.
 if(m>1.&&b<0.&&b+first<0.){
  float tangentKm=(sqrt(m)-1.)*R;
  float dark=1.-smoothstep(-.27,.0,dot(eye-rd*b,light));
  sum+=dark*(vec3(.018,.069,.056)*bell((tangentKm-91.)/11.)+
             vec3(.063,.022,.012)*bell((tangentKm-96.)/6.)+
             vec3(.022,.007,.012)*bell((tangentKm-201.)/53.));
 }
 float atFirst=dot(eye+rd*first,magnetic);
 float atLast=dot(eye+rd*last,magnetic);
 if(max(abs(atFirst),abs(atLast))>.84){
  vec3 east=normalize(cross(magnetic,vec3(1.,0.,0.)));
  vec3 south=cross(east,magnetic);
  vec3 color=vec3(0.);
  // Keep the near branch independent of the far branch as the ray rises
  // over the limb. Only the far branch crosses dense intervening air.
  for(int branch=0;branch<2;branch++){
   bool outbound=branch==1;
   float innerEnd=outbound?enterB:exitA;
   float path=outbound?last-enterB:lengthA;
   if(path<=.000001)continue;
   float attenuation=outbound&&b<0.?smoothstep(1.,1.014,m):1.;
   if(attenuation<=.0001)continue;
   float z=clamp(1.-path*1.76,.08,.56);
   int count=outbound&&b<0.?max(6,samples/2):samples;
   float k=1./float(count);
   vec3 part=vec3(0.);
   float start=0.;
   for(int j=0;j<28;j++){
    if(j>=count)break;
    float u=float(j+1)*k;
    float stop=u*(1.-z+z*u);
    float t=.5*(start+stop)*path;
    vec3 loc=eye+rd*(innerEnd+(outbound?t:-t));
    part+=curtains(loc,(length(loc)-1.)*R,east,south)*min(93.,(stop-start)*path*R);
    start=stop;
   }
   color+=attenuation*part;
  }
  float filterByHeight=mix(.82,1.,smoothstep(0.,9500.,altitude));
  sum+=filterByHeight*(1.-exp(-color*.0066));
 }
 gl_FragColor=vec4(sum,1.);
}
