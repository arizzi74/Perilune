attribute vec4 source;
attribute vec4 course;
attribute vec4 life;
uniform vec3 axisX;
uniform vec3 axisY;
uniform vec3 axisZ;
uniform vec3 eye;
uniform vec3 light;
uniform float flatten;
uniform float progress;
uniform float novaAge;
uniform float opacityScale;
uniform float shadowPass;

centroid varying vec3 vLocal;
centroid varying vec3 vFromEye;
flat varying vec3 vSun;
centroid varying vec3 vObserver;
flat varying vec3 vNadir;
flat varying vec4 vState;

void main(){
 float birth=life.x,arrival=life.y,height=life.z,seed=life.w;
 float t=clamp((progress-birth)/(arrival-birth),0.,1.);
 bool colony=source.w<0.;
 // At ignition the settled slabs lift away from the mantle in a shock wave.
 float shock=novaAge-(2.2+.67*seed);
 float flare=smoothstep(0.,.21,shock)*(1.-smoothstep(.72,1.9,shock));
 bool eject=flare>.001;
 if((progress<birth||progress>=arrival)&&!eject){
  gl_Position=vec4(0.,0.,2.,1.);return;
 }
 vec3 squash=vec3(1.,flatten,1.);
 vec3 n,pathDir;
 float r,yaw,roll;
 float growth=birth<.001?1.:smoothstep(0.,.074,t);
 float fade=1.-smoothstep(.74,1.,t);
 if(colony){
  // Doubling colony descending in a widening spiral. All coordinates here
  // are in Jupiter's rotating frame, independent of cockpit and camera.
  vec3 start=normalize(vec3(-.943,.315,-.108));
  vec3 east=normalize(cross(start,vec3(0.,1.,0.)));
  vec3 north=cross(east,start);
  float clock=clamp(progress/.36,0.,1.);
  vec2 parent=vec2(source.z,course.x);
  float split=birth<.001?1.:smoothstep(0.,.048,progress-birth);
  vec2 xy=mix(parent,source.xy,split);
  float turn=clock*(1.3+2.7*clock);
  xy=mat2(cos(turn),sin(turn),-sin(turn),cos(turn))*xy;
  float drop=smoothstep(0.,1.,clock);
  r=3.065-2.045*drop+(.058+.08*seed)*sin(3.141593*t);
  float spread=mix(.56,.91,sin(3.141593*clock));
  float x=-.174+.48*sin(clock*3.6)+spread*xy.x;
  float y=.079+.195*clock+spread*xy.y;
  n=normalize(start*r+east*x+north*y);
  pathDir=normalize(cross(n,vec3(0.,1.,0.)));
  yaw=.94-.81*sin(clock*3.9)+(seed-.5)*clock*2.7;
  roll=-.29+clock*.86+(seed-.5)*clock*3.6;
  height*=1.-.86*drop;
 }else{
  // Small phase offsets across one inclined stream give it a leading edge,
  // a trailing braid and radial depth when seen edge-on.
  float angle=source.w*t;
  n=source.xyz*cos(angle)+course.xyz*sin(angle);
  pathDir=course.xyz*cos(angle)-source.xyz*sin(angle);
  r=1.008+course.w*pow(max(0.,1.-t),.78)+.084*sin(3.141593*t);
  yaw=.31+sin(7.*t+seed*3.)*.86;
  roll=1.+seed*1.14+.41*cos(t*4.5);
 }
 if(eject){
  float distanceOut=shock*shock*(.29+seed*.38);
  r=1.008+distanceOut;
  height=(.005+.012*seed)*flare;
  growth=fade=1.;
  yaw+=shock*2.6;
 }
 height*=growth*fade;
 if(height<.00012){gl_Position=vec4(0.,0.,2.,1.);return;}
 vec3 center=n*r;
 vec3 offset=center-eye;
 vec3 closest=eye+offset*clamp(-dot(eye,offset)/max(.000001,dot(offset,offset)),0.,1.);
 if(shadowPass<.5&&length(closest)<.998-.58*height){gl_Position=vec4(0.,0.,2.,1.);return;}
 // axisZ is north cross axisX in the ephemeris. Build the matching handed
 // frame here so all six outward faces retain their front winding.
 vec3 front=normalize(n*squash);
 vec3 east=normalize(pathDir/squash);
 vec3 top=normalize(cross(east,front));
 vec3 side=east*cos(roll)+top*sin(roll);
 top=top*cos(roll)-east*sin(roll);
 vec3 blade=side*cos(yaw)-front*sin(yaw);
 front=front*cos(yaw)+side*sin(yaw);
 float pitch=colony?.173+.38*sin(t*4.2):.28*sin(t*4.7+seed*3.);
 vec3 tip=top*cos(pitch)-front*sin(pitch);
 front=front*cos(pitch)+top*sin(pitch);
 top=tip;
 mat3 basis=mat3(blade,top,front);
 mat3 inverseBasis=transpose(basis);
 vec3 p=position*vec3(.212,.5,.047)*height;
 vec3 delta=offset/squash+basis*p;
 float shadowOpacity=1.;
 if(shadowPass>.5){
  // Intersect sunlight through each centre with the cloud spheroid. The
  // small prism is then projected onto that point's local tangent plane.
  vec3 sun=normalize(light*squash);
  vec3 base=center-sun*dot(center,sun);
  float d2=1.-dot(base,base);
  if(d2<.014||dot(center,sun)<=0.){gl_Position=vec4(0.,0.,2.,1.);return;}
  vec3 hit=base+sun*sqrt(d2);
  float visible=dot(hit,normalize(eye-hit));
  if(visible<=.02){gl_Position=vec4(0.,0.,2.,1.);return;}
  vec3 corner=squash*(basis*p);
  vec3 point=hit+(corner-sun*dot(corner,hit)/sqrt(d2));
  delta=(point-eye)/squash;
  shadowOpacity=smoothstep(.02,.23,visible)*smoothstep(.014,.22,d2);
 }
 vec3 world=axisX*delta.x+axisY*delta.y+axisZ*delta.z;
 vec4 clip=projectionMatrix*viewMatrix*vec4(world,0.);
 // The distant planetary pass has its own depth interval. This keeps
 // overlapping slabs well separated even at the limb.
 clip.z=.6*clip.w-.053*max(.025,length(eye)-1.4);
 gl_Position=clip;
 vLocal=position;
 vFromEye=delta*squash;
 vSun=inverseBasis*light;
 vObserver=inverseBasis*(-delta);
 vNadir=inverseBasis*normalize(-center/squash);
 float sunAltitude=dot(normalize(n*squash),light);
 float horizon=-sqrt(max(0.,1.-1./(r*r)));
 float lit=smoothstep(horizon-.025,horizon+.027,sunAltitude);
 vState=vec4(lit,seed,opacityScale*shadowOpacity*min(1.,height*380.),flare);
}
