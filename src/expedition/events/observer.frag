// Sky projection used by the local contact forecast. Distances are in
// projected radii, preserving grazing contacts against a very large disk.
uniform vec4 limb;
uniform vec4 disks;
uniform vec3 ink;
uniform vec3 frontInk;
uniform vec3 frontLight;
uniform vec3 moonLight;
uniform mat3 toBody;
uniform sampler2D face;
uniform float mapped;
uniform vec2 track[21];
uniform float smallSource;

vec3 photosphere(vec2 p,vec3 tone,float z){
 float surface=field(17.*p+15.*z)+grain(148.*p)*.34+grain(342.*p)*.14;
 float spot=smoothstep(.86,1.04,field(8.*p+16.)+.2*surface);
 vec3 light=mix(tone*tone,tone,smoothstep(.03,.91,z));
 return light*(.65+.49*pow(z,.66))*(.73+.43*surface-.4*spot);
}
vec3 rays(vec2 p,float r,vec3 tone){
 float d=max(0.,r-1.);
 vec2 n=p/max(r,.0001);
 float a=field(9.*n+2.)*.7+grain(n*233.)*.3;
 return tone*tone*(.25+.75*a)*(.51*exp(-d*1.9)+1.08*exp(-d*12.)+1.54*exp(-d*119.));
}
vec3 foreground(vec2 p,float z){
 if(disks.y>.5)return photosphere(p,frontInk,z);
 vec3 n=vec3(p,z);
 vec3 axis=toBody*n;
 float day=dot(frontLight,n);
 float edge=pow(1.-z,2.4);
 vec2 coord=vec2(.5+atan(axis.z,axis.x)*.15915494,.5+asin(clamp(axis.y,-1.,1.))*.31830989);
 vec3 albedo;
 if(mapped>.5){
  vec2 du=dFdx(coord),dv=dFdy(coord);
  du.x-=round(du.x);dv.x-=round(dv.x);
  albedo=textureGrad(face,coord,du,dv).rgb;
  if(mapped>1.5){
   float cloud=smoothstep(.46,.79,fog(axis*11.)+.18*fog(axis*31.));
   albedo=mix(albedo,vec3(.85,.92,1.),cloud*.87);
  }
 }else{
  float a=fog(axis*5.7);
  float b=fog(axis*17.+a*1.4);
  albedo=frontInk*(.28+1.02*a+.4*b);
 }
 vec3 haze=mix(frontInk,vec3(.19,.59,1.),.66);
 vec3 direct=vec3(1.,.98,.9)*pow(max(0.,day),.66);
 vec3 fill=vec3(.082,.117,.18)*(.52+.48*z);
 vec3 surface=albedo*(fill+direct)+vec3(.004,.008,.017);
 float scatter=.22+.78*smoothstep(-.21,.66,day);
 surface+=disks.z*haze*(edge*.51+.28*pow(1.-z,8.))*scatter;
 return surface;
}
vec3 observerScene(vec2 uv,vec3 sky){
 vec2 q=(uv+viewShift)/(.62*scale);
 vec2 dir=limb.xy;
 float edge=limb.z,A=max(limb.w,.0000001);
 float f=1./(1.+A),s=1.-f;
 vec2 offset=dir*(1.+A*edge)*f;
 vec2 bulb=-offset*f,body=offset*s;
 vec2 source=(q-bulb)/max(s,.0000001);
 vec2 screen=(q-body)/f;
 float dl=length(screen)-1.;
 if(other>.5){
  source=q;
  vec2 h=edge*dir-q;
  screen=-dir-A*h;
  // Rationalized distance through the foreground limb. The ordinary
  // subtraction loses precision when Earth's radius dwarfs the Moon.
  dl=(2.*dot(dir,h)+A*dot(h,h))/(length(screen)+1.);
 }
 float r=length(source),d=length(screen);
 float aa=max(.00001,.58*fwidth(r));
 float ab=max(.00001,.58*fwidth(dl));
 float visible=1.-smoothstep(1.-aa,1.+aa,r);
 float cover=1.-smoothstep(-ab,ab,dl);
 vec3 c=sky;
 if(disks.x>.5&&r<7.)c+=rays(source,r,ink)*(1.-disks.w);
 if(visible>0.){
  float z=sqrt(max(0.,1.-r*r));
  vec3 color=disks.x>.5?photosphere(source,ink,z):
   ink*(.19+pow(max(0.,dot(vec3(source,z),moonLight)),.66))*(.42+.9*field(source*9.));
  c=mix(c,color,visible);
 }
 if(disks.y>.5&&d<7.)c+=rays(screen,d,frontInk);
 if(cover>0.){
  float exposure=other>.5&&disks.y<.5?.24+.76*smoothstep(.02,.24,A):1.;
  c=mix(c,foreground(screen,sqrt(max(0.,1.-d*d)))*exposure,cover);
 }
 if(disks.z>.5){
  float alt=max(0.,d-1.);
  float strength=.28+.72*smoothstep(-.24,.32,dot(frontLight.xy,screen));
  float scatter=other>.5?.14+.86*smoothstep(.04,.31,A):1.;
  c+=(1.-cover)*(1.-visible)*strength*scatter*vec3(.17,.55,1.)*(.25*exp(-alt*24.)+.84*exp(-alt*176.));
 }
 if(other<.5){
  float px=max(length(dFdx(q)),length(dFdy(q)));
  float ds=1.e6;
  for(int i=1;i<21;++i){
   vec2 a=track[i-1],axis=track[i]-a;
   vec2 dd=q-a-axis*sat(dot(q-a,axis)/max(1.e-16,dot(axis,axis)));
   ds=min(ds,dot(dd,dd));
  }
  vec2 marker=q-mix(body,bulb,smallSource);
  float delta=length(marker);
  float dotRadius=max(3.2*px,mix(f,s,smallSource));
  float radius=dotRadius+7.*px;
  float focus=1.-smoothstep(.2*px,1.35*px,abs(delta-radius));
  focus*=smoothstep(.19,.48,abs(sin(4.*atan(marker.y,marker.x))));
  float path=(1.-smoothstep(.18*px,1.05*px,sqrt(ds)))*smoothstep(radius,1.25*radius,delta);
  vec3 color=vec3(.51,.91,1.);
  c=mix(c,color,.53*path);
  c=mix(c,color,.94*focus);
  if(disks.w<.99999&&smallSource>.5&&s<3.*px){
   c+=glare(marker/max(scale,.6),.82*(1.-disks.w),ink);
  }
 }
 return c;
}
