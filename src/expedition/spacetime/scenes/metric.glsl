// An optical cut through a co-moving Alcubierre-like bubble. Contours
// stand for initially equally spaced wavefronts. Their longitudinal
// spacing changes on opposite sides of the hull.
float mGroove(float phase,float antialias){
 float folded=abs(fract(phase+.5)-.5);
 float w=.026+min(.48,antialias);
 return (1.-smoothstep(.0,w,folded))*.034/w;
}
vec3 mWall(vec3 ray,float t,float u,float px,float radius,float k,float speed){
 vec3 origin=vec3(.11*cos(.43*t),.068*sin(t*.74),.17*sin(u*TAU));
 origin.xy+=helm.xy*(.56*helm.w);
 // Use confocal ellipsoids, with the bow on the +Z side.
 vec3 d=ray*vec3(1.,1.,.75);
 float b=dot(d,origin);
 float len=(sqrt(max(.0,b*b-dot(d,d)*(dot(origin,origin)-radius*radius)))-b)/dot(d,d);
 vec3 at=(origin+len*d)/radius;
 float z=at.z;
 vec2 v=at.xy/max(length(at.xy),.00001);
 float sweep=atan(v.y,v.x+.0000001);
 float current=t*.53-k*3.4;
 float ripple=noise3(at*4.-vec3(t*.061,.71*k,.47*t));
 float fine=fbm2(v*7.+vec2(.3*t,12.*z-current)+(ripple-.5)*.8);
 float pressure=(.14+.12*sq(1.-z))*speed;
 float limit=.73-.09*speed+.017*sin(6.*sweep-t*.53)+.044*(ripple-.5);
 float delta=z-limit;
 float lane=(z+.28*z*z+.14*(fine-.5)*speed);
 float phase=lane*(12.+speed*6.)+current;
 float warp=mGroove(phase,px*14.);
 float rings=mGroove(phase*3.,px*42.)*.52;
 float strings=mGroove(16.*sweep/TAU+.11*sin(t*.21)+.36*(ripple-.5),px*4.);
 float density=exp(-abs(delta)*7.5)*(.37+.85*fine);
 float thread=exp(-abs(delta)*320.)*.69+exp(-abs(delta)*51.)*.4;
 vec3 tint=mix(vec3(.02,.94,.65),vec3(.12,.43,1.),sat(.58+at.x*.33+.31*sin(sweep*2.-current)));
 tint=mix(vec3(1.,.27,.055),tint,smoothstep(-.86,.42,z));
 float drips=pow(.5+.5*cos(sweep*48.+4.*fine+2.7*ripple),9.)*.65;
 float field=(.24+warp*.98+rings+strings*.6+drips)*density;
 field+=.27*strings*exp(-abs(delta)*3.1)+thread*.93;
 field+=.27*exp(-abs(z+.64)*3.)*(warp+rings+.32);
 vec3 c=tint*field*(.45+.92*pressure);
 return c+(vec3(.52,1.,.904)*thread)*(.36+.92*density);
}
vec3 journey(vec3 rd,vec2 p,float t,float u,float px){
 float speed=.22+.78*sq(sin(PI*u));
 vec3 d=rd;
 d.xy=rot(.17*sin(t*.28))*d.xy;
 d.yz=rot(.18+.21*sin(.44*t))*d.yz;
 d.xz=rot(.31*sin(.32*t))*d.xz;
 float face=d.z;
 float bend=exp(-sq((face-.67)*6.7));
 vec3 apparent=normalize(vec3(d.xy*(.98+speed*bend*.75),d.z-.36*speed));
 apparent.xy=rot(speed*.28*bend)*apparent.xy;
 vec3 bg=cosmos(apparent).gbr;
 vec3 aim=apparent;
 aim.xy=rot(-.72)*aim.xy;
 float dust=fbm3(aim*4.3+vec3(2.,-3.,5.));
 float stratus=fbm3(aim*27.+dust*3.1);
 float arc=exp(-abs(aim.y+.13+.22*(dust-.5))*6.1);
 bg+=vec3(.39,.75,.66)*arc*smoothstep(.33,.90,.63*dust+.37*stratus);
 float sun=length(aim-normalize(vec3(.44,.11,1.)-.18*helm.w*vec3(helm.xy,0.)));
 bg+=vec3(.74,1.,.88)*(.87*exp(-sun*4.1)+1.2*exp(-sun*19.)+1.6*exp(-sun*106.));
 float aa=pow(1.-abs(face),2.);
 bg*=.62-.14*aa;
 vec3 film=mWall(d,t,u,px,1.,.0,speed);
 film+=.46*mWall(d,t,u,px,1.61,.3,speed);
 film+=.26*mWall(d,t,u,px,2.1,.61,speed);
 // The shaded diagnostic plane provides a perspective reference. Near
 // the leading face, equal intervals meet an ever shorter grid spacing.
 vec3 wire=vec3(0.);
 for(int i=0;i<2;++i){
  float s=i==0?-1.:1.;
  float y=s*d.y;
  if(y<.01)continue;
  vec3 hit=d*(.92/y);
  hit.x+=helm.x*helm.w*.56;
  float nearLimb=exp(-.51*length(hit.xz));
  float longitudinal=hit.z+.58*tanh(1.38*(hit.z-.81))*speed;
  float width=min(.46,px*2./sq(y));
  float scale=1.+.29*tanh(.81*hit.z)*speed;
  float grid=mGroove(2.24*longitudinal+t*.95,width)+mGroove(hit.x*scale*1.67,width);
  wire+=mix(vec3(1.,.27,.14),vec3(.04,.77,.94),smoothstep(-2.,1.,hit.z))*grid*nearLimb*.36;
 }
 return bg+film+wire;
}
