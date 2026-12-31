varying vec2 coord;
uniform sampler2D deep;
uniform sampler2D hull;
uniform sampler2D meter;
uniform sampler2D pupil;
uniform vec2 pixel;
uniform float compensation;
uniform float spread;
uniform bool msaa;
uniform float grade;
uniform float thermalTime;

// Match the reference ACES fit used by the direct renderer. The PBR layer
// arrives premultiplied and linear. The astronomical shaders are calibrated
// in display RGB and retain values above one in the floating-point target.
vec3 film(vec3 x){
 const mat3 ip=mat3(
  vec3(.59719,.07600,.02840),vec3(.35458,.90834,.13383),vec3(.04823,.01566,.83777));
 const mat3 op=mat3(
  vec3(1.60475,-.10208,-.00327),vec3(-.53108,1.10813,-.07276),vec3(-.07367,-.00605,1.07602));
 x=ip*(x*1.73333333);
 vec3 a=x*(x+.0245786)-.000090537;
 vec3 b=x*(.983729*x+.432951)+.238081;
 return clamp(op*(a/b),0.,1.);
}
vec3 exposedSky(vec3 c,float ev){
 vec3 l=sRGBTransferEOTF(vec4(clamp(c,0.,1.),1.)).rgb;
 // Chromaticity-preserving shoulder for the already graded sky layer.
 float m=max(l.r,max(l.g,l.b));
 return l*ev/(1.+(ev-1.)*m);
}
float luma(vec4 x){
 return .6*x.a+min(1.5,dot(x.rgb,vec3(.23,.66,.11)));
}
vec4 foreground(vec2 uv){
 vec4 c=texture2D(hull,uv);
 if(msaa)return c;
 // Integrate high contrast silhouette edges along their local tangent.
 // Leave the star catalogue entirely out of this filter.
 vec2 a=pixel*vec2(.71,.71),b=pixel*vec2(.71,-.71);
 vec4 nw=texture2D(hull,uv-a),se=texture2D(hull,uv+a);
 vec4 sw=texture2D(hull,uv-b),ne=texture2D(hull,uv+b);
 vec4 l=vec4(luma(nw),luma(ne),luma(sw),luma(se));
 float high=max(max(l.x,l.y),max(l.z,l.w));
 float low=min(min(l.x,l.y),min(l.z,l.w));
 if(high-low<max(.09,high*.16))return c;
 vec2 dir=vec2(l.x+l.y-l.z-l.w,l.y+l.w-l.x-l.z);
 dir*=pixel*.88/(max(abs(dir.x),abs(dir.y))+.058);
 vec4 edge=.5*(texture2D(hull,uv+dir)+texture2D(hull,uv-dir));
 return mix(c,edge,.49);
}
vec3 bloom(float lod){return textureLod(meter,coord,lod).rgb;}
void main(){
 float ev=texture2D(pupil,vec2(.5)).r*compensation;
 vec2 uv=coord;
 if(grade==1.&&thermalTime>=0.){
  vec2 p=vec2(uv.x,1.-uv.y);
  float t=thermalTime;
  float plume=sin(p.x*86.+sin(49.*p.y+t)+t*1.52)*.49+sin(p.x*211.+79.*p.y+t*2.7)*.278;
  float zone=smoothstep(.15,.256,p.y)*(1.-smoothstep(.54,.91,p.y))*smoothstep(.16,.42,length((p-.5)*vec2(1.7,1.4)));
  uv+=pixel*vec2(plume,-.48*sin(p.x*99.+plume+p.y*91.+t*1.36))*zone;
 }
 vec4 object=foreground(uv);
 vec3 farField=texture2D(deep,uv).rgb;
 float alpha=clamp(object.a,0.,1.);
 vec3 pbr=film(clamp(object.rgb,0.,80.)*ev/max(.18,alpha));
 vec3 color=exposedSky(farField,ev)*(1.-alpha)+pbr*max(.18,alpha);
 // A compact halo and weak wide-angle scattering from high radiances.
 vec3 air=.035*bloom(.1)+.039*bloom(1.15)+.045*bloom(2.40)+.038*bloom(3.75)+.023*bloom(5.);
 color+=air*(ev*spread)/(1.+air*ev);
 if(grade>.5){
  float y=dot(color,vec3(.225,.689,.086));
  vec2 corner=(uv-.5)*vec2(1.25,1.02);
  if(grade==2.)color=vec3(clamp((dot(color,vec3(.34,.59,.07))-.046)*1.147+.026,.001,1.));
  else if(grade==1.)color=mix(vec3(y),color,vec3(.87,.86,.873))*vec3(1.065,1.002,.948)+vec3(.003,.004,.006);
  else if(grade==3.)color=mix(vec3(y),color,.876)*vec3(.91,.993,1.092);
  color=pow(max(color*(1.-.204*dot(corner,corner)),vec3(0.)),vec3(1.046))+vec3(.0024,.0028,.0032);
 }
 vec3 screen=sRGBTransferOETF(vec4(max(color,vec3(0.)),1.)).rgb;
 float dither=fract(52.982*.999*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))-.5;
 gl_FragColor=vec4(clamp(screen+dither/320.,0.,1.),1.);
}
