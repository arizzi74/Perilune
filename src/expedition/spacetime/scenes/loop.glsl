// A worldline returning through the same event. The ribbon's two parts
// cross in projection but stay separated in depth. Equal tick marks
// follow the parameter along the line, irrespective of the view angle.
vec3 knot(float a,float t){
 vec3 x=vec3(1.42*sin(a),.738*sin(2.*a),.86*cos(a));
 x.xy=rot(.29*sin(t*.4)+.04)*x.xy;
 x.xz=rot(.4*sin(t*.28-.62))*x.xz;
 x.yz=rot(.21*cos(t*.32))*x.yz;
 return x;
}
vec3 pathLight(vec3 d,vec3 a,vec3 b,float t,float u,float kick,float px){
 vec3 e=b-a;
 float x=dot(a,d),y=dot(e,d);
 float m=sat((x*y-dot(e,a))/max(.000001,dot(e,e)-y*y));
 vec3 pos=a+e*m;
 float z=dot(pos,d);
 if(z<.065)return vec3(0.);
 vec3 normal=cross(d,e);
 normal*=inversesqrt(max(.0000001,dot(normal,normal)));
 vec3 delta=pos-d*z;
 float width=.084+.052*abs(cos(u*2.7+.17*t));
 float transverse=dot(delta,normal);
 float r=length(delta);
 float aa=max(.0006,px*z*.65);
 float l=(u+kick*m)/TAU;
 float ridge=exp(-r*r/(width*width*1.14));
 float side=transverse/width;
 float align=exp(-max(0.,dot(delta,delta)-sq(transverse))/sq(width*.75));
 float interference=sin(side*67.+l*65.-2.17*t);
 float thread=1./(1.+sq((side-sin(2.*u+t*.76)*.56)*21.));
 float etch=pow(sat(.5+.5*cos(l*TAU*128.)),6.);
 float current=.5+.5*cos(l*TAU*3.-1.68*t);
 float hot=pow(current,19.);
 vec3 rose=vec3(.99,.231,.093);
 vec3 cyan=vec3(.08,.81,.94);
 vec3 hue=mix(rose,cyan,.5+.5*cos((u+kick*m)*2.-t*.32+.88*side));
 vec3 c=hue*(.004/(.019+r*r*5.)+.16*ridge);
 c+=hue*ridge*(.083*interference+.52*thread+.33*etch)*align;
 c+=mix(hue,vec3(.95,.88,.69),.55)*(.42+.8*hot)*exp(-r/(.006+aa))*(.016/(.012+aa));
 c+=hue*exp(-abs(r-width*.93)/(.004+aa))*.21*align;
 c+=hue*ridge*hot*.81;
 return c*smoothstep(.065,.25,z);
}
vec3 timePearl(vec3 d,vec3 a,float px,vec3 sun){
 float z=dot(a,d);
 if(z<.05)return vec3(0.);
 vec3 e=a-d*z;
 float r=length(e);
 float core=.054;
 float aa=px*z;
 float star=1.-smoothstep(core-aa,core+aa,r);
 float flare=exp(-abs(e.y)*94./(z+.1))*exp(-r*1.9);
 return (vec3(1.34,1.56,1.82)*star+sun*(1.3/(1.+r*r*132.)+.34*flare))*smoothstep(.05,.4,z);
}
vec3 journey(vec3 rd,vec2 p,float t,float u,float px){
 vec3 dir=rd;
 dir.xy=rot(t*.043)*dir.xy;
 vec3 sky=cosmos(dir).brg;
 float band=fbm3(dir*5.-3.2);
 float clouds=fbm3(dir*17.+band*7.);
 sky+=vec3(.44,.126,.05)*smoothstep(.43,.88,.6*band+.4*clouds)*.54;
 float nearBeat=exp(-sq((u-.72)*5.5));
 vec3 off=vec3(.42*nearBeat,.137,3.54-1.42*u-1.43*nearBeat);
 off.xy-=helm.xy*vec2(2.51,1.9)*helm.w;
 vec3 total=vec3(0.);
 int count=detail>.5?84:60;
 float da=TAU/float(count);
 vec3 a=knot(0.,t)+off;
 for(int i=0;i<84;i++){
  if(i>=count)break;
  float v=float(i)*da;
  vec3 b=off+knot(v+da,t);
  total+=pathLight(rd,a,b,t,v,da,px);
  a=b;
 }
 // Repeated sightings of one moving beacon, each with a different delay.
 for(int i=0;i<6;i++){
  float f=float(i);
  vec3 v=knot(.56*t-.34*f,t)+off;
  float power=exp(-.51*f);
  total+=timePearl(rd,v,px,vec3(.88,.7,.41))*power;
 }
 total*=detail>.5?.54:.68;
 return sky*.94+total/(1.+.26*total);
}
