varying vec2 coord;
uniform vec3 eye,look,side,top;
uniform vec2 lens,frame;
uniform float time,degrees;
uniform sampler2D blue,cloudMap,sea,ice,rock;
// Each echo is a sphere with its own local normal, map and moving light.
// Write its optical depth so the tesseract edges can pass in front or behind.
const float PI=3.14159265359;
vec3 surface(float k,vec2 uv,float diffuse,float reflection,float edge){
 vec3 color=vec3(0.);
 float cloud=0.;
 if(k<.5){
  vec3 day=texture2D(blue,uv).rgb;
  cloud=texture2D(cloudMap,vec2(uv.x+.00067*time,uv.y)).r;
  float water=smoothstep(.01,.085,day.b-day.r);
  color=mix(day*vec3(.88,1.,1.02),vec3(.88,.96,1.),cloud*.87);
  color+=vec3(1.,.88,.69)*water*reflection*.64;
 }else if(k<1.5){
  vec3 p=texture2D(sea,uv).rgb;
  cloud=smoothstep(.24,.89,.76*p.r+.26*p.b);
  color=mix(vec3(.015,.115,.16),vec3(.64,.79,.78),cloud);
  color+=vec3(1.,.9,.72)*reflection*.63*(1.-cloud);
 }else if(k<2.5){
  vec3 p=texture2D(ice,uv).rgb;
  float height=smoothstep(.2,.8,p.g*.32+p.r*.68);
  color=mix(vec3(.173,.337,.446),vec3(.87,.968,1.),height);
  color+=.31*vec3(.9,.95,1.)*reflection;
 }else{
  vec3 p=texture2D(rock,uv).rgb;
  float erosion=smoothstep(.09,.85,p.g*.54+p.r*.46);
  color=mix(vec3(.23,.075,.05),vec3(.97,.62,.35),erosion);
  color=mix(color,vec3(.93,.68,.44),p.b*.38);
 }
 float sun=smoothstep(-.1,.24,diffuse);
 float day=.96*sqrt(max(.0,diffuse))+.24*sun;
 color*=.08+day;
 color+=vec3(.106,.212,.356)*edge*sun;
 return color;
}
void main(){
 vec2 uv=2.*(coord-.5)*lens;
 vec3 ray=normalize(look+side*uv.x+top*uv.y);
 float dist=-dot(eye,ray);
 float radius=.556;
 float drift=length(cross(eye,ray))/radius;
 if(dist<=0.||drift>1.61)discard;
 float height=sqrt(max(.0,1.-drift*drift));
 vec3 normal=normalize(eye+(dist-radius*height)*ray);
 vec3 light=normalize(-.89*side+.58*top+.14*look);
 float diffuse=dot(normal,light);
 float reflection=pow(max(0.,dot(reflect(ray,normal),light)),37.);
 float edge=pow(1.-height,3.);
 vec2 uvMap=vec2(atan(normal.z,normal.x)/(2.*PI)+.89+time*.0048,asin(clamp(normal.y,-1.,1.))/PI+.5);
 float axis=degrees/90.;
 float a=mod(floor(axis),4.);
 float b=mod(a+1.,4.);
 float t=smoothstep(.31,.69,fract(axis));
 vec3 c=mix(surface(a,uvMap,diffuse,reflection,edge),surface(b,uvMap,diffuse,reflection,edge),t);
 vec3 airA=a<.5?vec3(.118,.49,1.):a<1.5?vec3(.26,.65,.78):a<2.5?vec3(.65,.85,1.):vec3(1.,.46,.21);
 vec3 airB=b<.5?vec3(.118,.49,1.):b<1.5?vec3(.26,.65,.78):b<2.5?vec3(.65,.85,1.):vec3(1.,.46,.21);
 vec3 air=mix(airA,airB,t);
 float scatter=.06+.82*smoothstep(-.62,.92,diffuse);
 float scale=max(.00001,dist*lens.y*2./(radius*frame.y));
 float opaque=1.-smoothstep(1.-scale,1.+scale,drift);
 float rim=exp(-max(0.,drift-1.)*24.);
 float glow=exp(-max(0.,drift-1.)*6.);
 float alpha=max(opaque,(rim*.56+glow*.23)*scatter);
 c+=air*scatter*(.7*edge+.41*pow(1.-height,1.2));
 c=mix(air*(.57+.56*rim),c,opaque);
 gl_FragColor=vec4(c,alpha);
 float z=max(.04,(dist-radius*height)*dot(look,ray));
 gl_FragDepth=(114.-114.*.04/z)/(114.-.04);
}
