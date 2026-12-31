// The same sixteen 4D points define all thirty-two edges. The first
// projection is from W onto XYZ, then we observe that 3D image in space.
vec3 hProject(vec4 v,float eyeW){
 return v.xyz*(2.85/max(.68,eyeW-v.w));
}
// Closest approach to a bounded 3-space segment, measured perpendicular
// to the viewing ray. Integrate the narrow core across a pixel footprint.
vec3 hGirder(vec3 ray,vec3 a,vec3 b,vec3 tint,float px,float clock){
 vec3 e=b-a;
 float x=dot(a,ray),y=dot(e,ray);
 float along=sat((x*y-dot(e,a))/max(.000001,dot(e,e)-y*y));
 vec3 pos=a+e*along;
 float z=dot(pos,ray);
 if(z<.065)return vec3(0.);
 float d=length(pos-ray*z);
 float aa=max(.0006,px*z*.65);
 float fall=1./(1.+d*d*203.);
 float bevel=1.-smoothstep(.007-aa,.011+aa,d);
 float core=exp(-d/(.002+aa*.65))*.003/(.003+aa*.35);
 float light=sin(along*6.283-clock*1.6+length(a)*2.);
 float signal=1./(1.+190.*sq(1.-light));
 float etch=step(.49,fract(along*44.))*(1.-smoothstep(.004,.018,aa));
 vec3 radiance=tint*(.175*fall+.31*exp(-d*62.)+.17*bevel*(1.+etch));
 radiance+=mix(tint,vec3(1.),.66)*core*(1.8+signal*.68);
 return (radiance+tint*fall*fall*signal*.7)*smoothstep(.07,.31,z);
}
vec3 hJoint(vec3 d,vec3 a,float px,vec3 tint){
 float z=dot(a,d);
 if(z<.08)return vec3(0.);
 vec3 e=a-d*z;
 float l=length(e);
 float r=.032;
 float core=1.-smoothstep(r-z*px,r+z*px,l);
 float haze=.46/(1.+131.*l*l);
 float spark=exp(-abs(e.y)*145.-l*4.)+.4*exp(-abs(e.x)*194.-l*7.);
 return (core*vec3(1.33,1.42,1.52)+tint*(haze+spark*.53))*smoothstep(.08,.38,z);
}
vec3 hGlass(vec3 d,vec3 a,vec3 b,vec3 c,vec3 e,vec3 hue){
 vec3 u=b-a,v=c-a;
 vec3 n=cross(u,v);
 float nd=dot(d,n);
 if(abs(nd)<.00001)return vec3(0.);
 float z=dot(a,n)/nd;
 if(z<.05)return vec3(0.);
 vec3 s=d*z;
 float score=dot(n,cross(u,s-a));
 if(score<0.||dot(n,cross(e-b,s-b))<0.||dot(n,cross(c-e,s-e))<0.||dot(n,cross(a-c,s-c))<0.)return vec3(0.);
 float facing=abs(nd)*inversesqrt(max(.0000001,dot(n,n)));
 vec3 reflected=reflect(d,n*inversesqrt(max(.0000001,dot(n,n))));
 float shine=pow(max(0.,dot(reflected,normalize(vec3(.25,.55,-.7)))),15.);
 vec3 interference=.47+.47*cos(vec3(.3,1.6,3.8)+facing*12.+.8*length(s));
 float edge=pow(sat(1.-facing),3.);
 return (interference*.42+hue)*(.008+.11*edge+.12*shine)*smoothstep(.05,.4,z);
}
vec3 journey(vec3 rd,vec2 p,float t,float u,float px){
 vec3 dir=rd;
 dir.xz=rot(.028*t)*dir.xz;
 float mist=fbm3(dir*2.9+vec3(8.,3.,1.4+.091*t));
 float dust=fbm3(dir*9.+mist*3.1+4.);
 vec3 sky=cosmos(dir)*.94;
 sky+=vec3(.21,.081,.38)*pow(sat(1.22*mist*dust),1.81);
 sky+=vec3(.24,.42,.51)*pow(sat(1.71*mist*dust),4.)*.52;
 // Rotate in two independent planes. In 4D neither is a rotation
 // around an axis. The near and far cells trade places during transit.
 vec4 i=vec4(1,0,0,0),j=vec4(0,1,0,0),k=vec4(0,0,1,0),l=vec4(0,0,0,1);
 mat2 a=rot(1.22+t*.23),b=rot(.46+t*.131),c=rot(-.26+t*.053),g=rot(.87+t*.153),h=rot(-.58+t*.062);
 i.xw=a*i.xw;l.xw=a*l.xw;j.yz=b*j.yz;k.yz=b*k.yz;
 i.xy=c*i.xy;j.xy=c*j.xy;k.xy=c*k.xy;l.xy=c*l.xy;
 i.zw=g*i.zw;j.zw=g*j.zw;k.zw=g*k.zw;l.zw=g*l.zw;
 i.xz=h*i.xz;j.xz=h*j.xz;k.xz=h*k.xz;l.xz=h*l.xz;
 float fourth=helm.w>.5?clamp(helm.z,-1.,1.):0.;
 float eyeW=3.78+1.10*fourth;
 if(fourth!=0.){
  // Steering the projection in YW changes the relative sizes of the cells.
  mat2 tilt=rot(.46*fourth);
  i.yw=tilt*i.yw;j.yw=tilt*j.yw;k.yw=tilt*k.yw;l.yw=tilt*l.yw;
 }
 vec3 off=vec3(.17*sin(t*.51),.21+.12*cos(t*.46),mix(5.15,.12,smoothstep(.04,.89,u)));
 off.xy-=helm.xy*(2.67*helm.w);
 vec3 corners[16];
 vec3 gold=vec3(1.04,.49,.156),ice=vec3(.21,.72,1.02),violet=vec3(.66,.32,1.12);
 for(int m=0;m<16;m++){
  vec4 q=i*float((m&1)*2-1)+j*float((m&2)-1)+k*float(((m>>1)&2)-1)+l*float(((m>>2)&2)-1);
  corners[m]=off+hProject(q,eyeW);
 }
 vec3 glow=vec3(0.);
 for(int m=0;m<16;m++){
  vec3 start=corners[m];
  vec3 tint=m>=8?gold:ice;
  glow+=hJoint(rd,start,px,tint);
  if((m&1)==0)glow+=hGirder(rd,start,corners[m+1],tint,px,t);
  if((m&2)==0)glow+=hGirder(rd,start,corners[m+2],tint,px,t);
  if((m&4)==0)glow+=hGirder(rd,start,corners[m+4],tint,px,t);
  if(m<8)glow+=hGirder(rd,start,corners[m+8],violet,px,t);
  if((m&3)==0)glow+=hGlass(rd,start,corners[m+1],corners[m+2],corners[m+3],tint);
  if((m&5)==0)glow+=hGlass(rd,start,corners[m+1],corners[m+4],corners[m+5],tint);
  if((m&6)==0)glow+=hGlass(rd,start,corners[m+2],corners[m+4],corners[m+6],tint);
 }
 // An earlier projection hangs beyond the moving eight cells.
 if(u>.61){
  float w=smoothstep(.61,.96,u);
  vec3 far=off+vec3(.3,.4,5.6);
  for(int m=0;m<16;m++){
   vec3 start=corners[m]-off+far;
   if((m&1)==0)glow+=w*.51*hGirder(rd,start,corners[m+1]-off+far,ice,px,t);
   if((m&2)==0)glow+=w*.51*hGirder(rd,start,corners[m+2]-off+far,ice,px,t);
   if((m&4)==0)glow+=w*.51*hGirder(rd,start,corners[m+4]-off+far,violet,px,t);
   if(m<8)glow+=w*.51*hGirder(rd,start,corners[m+8]-off+far,gold,px,t);
  }
 }
 return sky+glow*.84/(1.+.32*glow);
}
