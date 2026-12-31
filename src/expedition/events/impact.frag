vec3 slag(vec3 n,float hot,float age){
 vec3 q=n;
 q.xz=turn(.39*age)*q.xz;
 float low=fog(q*4.2-15.);
 vec3 shear=vec3(low,fog(q*4.2+.67),fog(q*3.1-5.67))-.5;
 float m=fog(q*11.3+shear*2.7+.23*age);
 float f=fog(q*38.1-m*3.23);
 float grains=value3(q*151.);
 float seam=abs(m-.45-(low-.5)*.24);
 float crust=exp(-19.*seam);
 float vein=exp(-79.*abs(f+.22*m-.581));
 float light=dot(n,normalize(vec3(-.2,.72,.68)));
 vec3 mineral=mix(vec3(.21,.132,.102),vec3(.69,.505,.366),f*.52+low*.38);
 mineral*=.86+grains*.26;
 mineral*=.17+.85*pow(max(light,0.),.85);
 float lava=sat((.36+1.12*hot)*crust*(.24+f*1.15)+hot*sat(low*1.6-.13)+.18*vein*hot);
 vec3 melt=mix(vec3(.63,.064,.008),vec3(1.43,.57,.119),lava);
 vec3 c=mineral+lava*melt;
 c+=vec3(.89,.405,.071)*pow(sat(.12+lava),6.)*(.46+.47*grains);
 c+=vec3(.34,.14,.027)*pow(sat(1.-n.z),4.);
 return c;
}
vec3 worldHit(vec2 p,vec3 bg){
 p=turn(-.23+orbit.x*.32)*(p/mix(1.,1.72,other)+vec2(.13*other,.07*other));
 p.y+=orbit.y*.38;
 vec2 center=vec2(-.37,-.103);
 float R=.622;
 float dt=phase;
 float approach=max(-dt,0.);
 float speed=smoothstep(-.15,.0,dt);
 float after=sat(dt/.71);
 vec2 dir=vec2(.865,.5018);
 vec2 site=center+R*dir;
 vec2 front=site+(.26+.0)*dir+approach*vec2(4.66,1.8);
 float body=.26*(1.-smoothstep(.0,.159,dt));
 front+=min(dt,.159)*step(.0,dt)*vec2(-3.96,-1.7);
 vec2 p1=(p-center)/R;
 vec2 d=p-site;
 float r=length(d),a=atan(d.y,d.x+.00001);
 float age=smoothstep(.0,.34,dt);
 float flash=step(0.,dt)*exp(-9.7*max(0.,dt))*(1.-.78*quiet);
 float blast=smoothstep(0.,.09,dt)*(1.-.58*age);
 float z=length(p1);
 vec3 c=bg+vec3(.47,.072,.013)*exp(-.91*length(p-center))*max(.08,blast);
 if(z<1.){
  vec3 n=vec3(p1,sqrt(max(0.,1.-z*z)));
  vec3 impact=vec3(dir,0.);
  float distance=length(impact-n);
  float q=fog(n*19.4+dt*.3);
  float frontRadius=pow(max(0.,dt),.67)*2.73;
  float shock=exp(-20.*abs(distance-frontRadius+.085*q));
  float crust=smoothstep(-.04,.21,frontRadius-distance+.18*(q-.5));
  c=slag(n,.064+.32*age+crust*.41,dt);
  c+=vec3(1.33,.49,.038)*shock*step(.0,dt)*(1.-.92*after);
  c+=vec3(.85,.251,.022)*exp(-4.3*distance)*blast;
 }
 c+=vec3(1.01,.31,.043)*exp(-58.*abs(z-1.))*(.21+.53*age);
 if(body>.001&&(z>=1.||dt<=0.)){
  vec2 q=(p-front)/body;
  float x=length(q);
  if(x<1.){
   vec3 n=vec3(q,sqrt(max(0.,1.-x*x)));
   c=slag(n,.17+.39*speed,t+.63);
   c+=vec3(.91,.42,.13)*pow(sat(dot(-dir,q)),4.)*speed;
  }
  c+=vec3(.96,.28,.05)*exp(-51.*abs(x-1.))*.38;
 }
 if(dt>0.){
  // A downrange curtain swept up from the impact site. The expanding
  // leading shell is followed by ballistic plumes at lower velocity.
  float size=.072+1.67*sqrt(dt);
  vec2 q=d/size;
  vec2 stream=turn(-.77)*q;
  stream.y*=1.24;
  float plume=field(q*3.4+dt*1.2);
  float ag=atan(stream.y,stream.x+.0001);
  float mist=field(vec2(ag*5.1,length(q)*19.)+plume*3.74);
  vec2 curl=stream-vec2(.51,-.26);
  float edge=length(curl)+.18*(plume-.52)+.069*(mist-.45);
  float wall=exp(-18.*abs(.58-edge))+.56*exp(-5.*abs(.52-edge));
  float streak=field(vec2(ag*32.+plume*.41,length(q)*5.3))+grain(vec2(ag*157.,length(q)*8.))*.29;
  float sparks=pow(sat(streak-.04),5.);
  float jet=exp(-length(q)*1.6)*smoothstep(-.36,.63,cos(ag));
  float heat=(wall*pow(mist+.28,2.1)+sparks*jet*3.6+jet*.64);
  c+=mix(vec3(1.73,.253,.03),vec3(1.2,.82,.39),mist)*heat*blast*1.53;
  c+=vec3(1.,.51,.19)*exp(-5.*r)*(.67+flash);
  c+=glare(d,flash*3.6,vec3(1.2,.97,.81));
 }
 return c;
}
