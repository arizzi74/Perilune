vec3 spinShell(vec3 n,float pitch,float yaw){
 n.yz=turn(pitch)*n.yz;
 n.xz=turn(yaw)*n.xz;
 return n;
}
vec3 shell(vec2 p,float age,float pitch,float yaw,bool merger){
 float rad=length(p);
 if(rad>1.47)return vec3(0.);
 vec3 col=vec3(0.);
 float r=rad+.001;
 vec3 origin=spinShell(vec3(p,0.),pitch,yaw);
 vec3 ray=spinShell(vec3(0.,0.,1.),pitch,yaw);
 // Corrugated, translucent 3D shells. Each sheet retains its gas knots
 // during expansion. Optical depth increases toward a grazing ray.
 for(int i=0;i<8;i++){
  float f=float(i)/7.;
  float size=.195+.99*pow(f,.72);
  if(r>size)continue;
  float z=sqrt(max(0.,size*size-r*r));
  vec3 n=(origin+ray*z*(mod(float(i),2.)*2.-1.))/size;
  vec3 q=n*vec3(1.,.94,1.)+f*.032;
  q.xz=turn(age*.18+.26*n.y)*q.xz;
  float folds=fog(q*3.1+f*1.35);
  float pile=fog(q*8.6+folds*3.6+37.8);
  vec3 streaks=q*(13.+9.*folds)+vec3(pile*4.9,folds*1.8,pile*3.7);
  float grit=fog(streaks+f);
  float den=.2*folds+.41*pile+.39*grit;
  float edge=smoothstep(.35,.68,den);
  float shock=exp(-19.*abs(den-.58-.053*sin(q.y*13.+folds*5.)));
  float thread=exp(-81.*abs(grit-.84+.53*pile));
  float ridge=exp(-20.*abs(pile-.41+.11*(folds-.5)));
  float alpha=max(.045,.65*edge*edge+.41*shock+.54*thread+.24*ridge);
  float region=.72*folds+.28*pile;
  vec3 hot=mix(vec3(.073,.151,.37),vec3(.146,.72,.95),smoothstep(.21,.57,region));
  vec3 warm=mix(vec3(.42,.083,.045),vec3(1.37,.68,.28),smoothstep(.27,.75,pile));
  vec3 tint=mix(hot,warm,smoothstep(.37,.69,region+.29*(f-.4)));
  if(merger){
   float polar=abs(n.y);
   float red=smoothstep(.14,.66,.82-polar);
   tint=mix(vec3(.21,.55,1.52),vec3(1.42,.34,.125),red);
   alpha*=.63+.67*abs(n.y);
  }
  float glow=(.52+.48*sat(f))*smoothstep(0.,.39,1.-r/size);
  float expel=1.-smoothstep(.72,1.17,size-.46*(pile-.5)-.38*(folds-.5));
  float visibility=.46+.64*smoothstep(.36,.88,den);
  col+=tint*alpha*visibility*(.2+.67*glow)*expel;
 }
 return col;
}
vec3 collapse(vec2 p,vec3 bg){
 p/=mix(1.,1.61,other);
 float age=sat(phase/.814);
 float r=length(p);
 float fade=1.-smoothstep(-.012,.077,phase);
 float pulse=exp(-abs(phase)*17.)*(1.-quiet*.84);
 float ang=atan(p.y,p.x+.00001);
 vec3 c=bg+vec3(.124,.021,.017)*exp(-r*1.49);
 if(fade>.0){
  float R=.41*(1.-.72*smoothstep(-.011,.086,phase));
  if(r<R){
   vec3 normal=vec3(p/R,sqrt(max(0.,1.-r*r/(R*R))));
   normal=spinShell(normal,.17+orbit.y,orbit.x+t*.64);
   float f=fog(normal*5.3+t);
   float white=fog(normal*21.6+f*4.2+t*1.6)+.25*value3(normal*151.);
   vec3 star=mix(vec3(.49,.04,.012),vec3(1.39,.65,.227),sat(.96*white+.49*f-.3));
   c=mix(c,star*(.68+.46*sqrt(max(0.,1.-r/R))),fade);
  }
  float volume=field(vec2(ang*13.,r*8.-t*2.));
  c+=vec3(1.32,.37,.09)*exp(-12.*abs(r-R))*fade*(.2+1.6*volume*volume);
 }
 if(phase>.0){
  float R=.29+.88*pow(age,.57);
  vec2 q=p/R;
  vec3 neb=shell(q,age,orbit.y+.23,orbit.x+.32,false);
  float band=field(vec2(ang*7.+.4,length(q)*23.-phase));
  float shock=exp(-28.*abs(length(q)-.92-.1*band));
  c+=neb*(.69+.3*sat(age*4.))*smoothstep(0.,.18,age);
  c+=vec3(.25,.55,1.31)*shock*(.05+.19*band*band)*smoothstep(0.,.42,age);
  c+=glare(p,.72,vec3(.64,.83,1.));
  c+=vec3(.185,.24,.47)*exp(-r*3.);
 }
 c+=glare(p,pulse*3.5,vec3(.85,.96,1.12));
 c+=vec3(.84,.9,1.)*pulse*exp(-r*(2.5+17.*max(0.,phase)));
 return c;
}
vec3 merger(vec2 p,vec3 bg){
 float tilt=clamp(.17+orbit.y+1.19*other,-1.47,1.47);
 vec2 sky=turn(.28+orbit.x*.42)*p;
 float age=phase;
 float fade=1.-smoothstep(.0,.017,age);
 float angle=6.28318*(4.22-4.22*pow(sat(-age/.42),.625));
 float d=.45*pow(sat(-age/.42),.25);
 float rad=length(sky),phi=atan(sky.y,sky.x+.00001);
 vec3 c=bg;
 if(age<.017){
  float curl=angle*2.-rad*15.-phi*2.;
  float ripples=pow(sat(.47+.53*cos(curl)),16.)*exp(-rad*1.9);
  c+=vec3(.19,.28,.61)*ripples*fade*.34;
  for(int j=0;j<2;j++){
   float w=angle+float(j)*3.141593+orbit.x;
   vec2 xy=d*vec2(cos(w),sin(w)*sin(tilt));
   float r=length(sky-xy);
   vec3 hue=j==0?vec3(.35,.59,1.05):vec3(.83,.57,1.04);
   vec2 q=(sky-xy)/.083;
   float ring=abs(r-.087);
   float f=field(q*2.+t*7.7);
   c+=fade*(hue*exp(-28.*ring)*(.22+f)+glare(sky-xy,1.1,hue));
   c+=vec3(1.04,1.03,1.24)*(1.-smoothstep(.067,.084,r))*fade;
   float arc=atan(q.y,q.x+.000001);
   c+=hue*.12*exp(-4.4*r)*pow(sat(.5+.5*cos(r*69.+sin(arc*4.)-t*33.)),6.);
  }
 }
 if(age>0.){
  float k=age/.58;
  float R=.17+pow(k,.64)*1.01;
  vec2 q=sky/R;
  vec3 eject=shell(q,k,tilt,orbit.x,true);
  c+=eject*smoothstep(0.,.085,k)*(.97-.19*k);
  float x=abs(sky.x),y=abs(sky.y);
  float h=cos(tilt);
  float noise=field(vec2(sky.x*17.,sky.y*5.-sign(sky.y)*k*11.));
  float width=.021+(.072+.073*k)*y/(.26+h);
  float beam=exp(-1.61*x*x/(width*width))*(.2+noise*1.33)*exp(-1.97*y/(.16+h));
  float jet=beam*(.9+.3*noise)*(1.-smoothstep(.15,1.,k));
  c+=vec3(.37,.68,1.53)*jet*2.1;
  c+=glare(sky,.64,vec3(.77,.85,1.43));
  c+=vec3(.34,.45,1.03)*exp(-rad*3.6)*(.9+.21*noise);
 }
 float pulse=exp(-abs(age)*24.)*(1.-quiet*.87);
 return c+glare(p,pulse*2.9,vec3(.92,.84,1.12))+vec3(.66,.79,.99)*pulse*exp(-rad*1.8);
}
