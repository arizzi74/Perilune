varying vec3 vRay;
varying vec2 vScreen;
uniform sampler2D randomMap;
uniform vec3 eye;
uniform vec3 toSun;
uniform vec4 conditions;
uniform vec4 front;
uniform vec4 cameraClip;
uniform vec2 transport;
const mat3 flow=mat3(.00,.8,.60,-.8,.36,-.48,-.60,-.48,.64);

float noise3(vec3 p){
 vec3 f=fract(p),cell=floor(p);
 f=f*f*(3.-2.*f);
 vec2 a=cell.xy+f.xy+vec2(37.,17.)*cell.z;
 return mix(textureLod(randomMap,(a+.5)/256.,0.).x,textureLod(randomMap,(a+vec2(37.5,17.5))/256.,0.).x,f.z);
}
// Randomly displaced, nested fracture paths. A fork shares a parent
// segment and then tapers into the surrounding fine dust.
float channel(float y,float seed){
 vec3 p=vec3(y*.002,seed,.89);
 return (noise3(p)-.5)*336.+(noise3(p*2.7)-.5)*154.+(noise3(p*7.9)-.5)*64.+(noise3(p*22.)-.5)*23.;
}
float arc(vec3 p){
 float y=p.y;
 float x=p.x-transport.y-conditions.x;
 float trunk=x-channel(y,11.8);
 float h=clamp(y/2310.,0.,1.);
 float fork=trunk+(1.-smoothstep(1004.,1860.,y))*(.36*(1860.-y)+.59*channel(y,14.2));
 float split=trunk-(1.-smoothstep(516.,980.,y))*(.49*(980.-y)+.37*channel(y,71.8));
 float filament=exp(-abs(trunk)*.071)+.39*exp(-abs(fork)*.131)+.24*exp(-abs(split)*.09);
 return (.91*exp(-abs(trunk)*.00146)+.94*filament)*(.43+.62*h);
}
float plume(vec3 p){
 float t=transport.x;
 // Rise over the nose and turn back into the shadow of the shelf.
 float h=max(0.,p.y*.00032);
 vec3 q=p*.00128+vec3(t*.013,-t*.073,t*.027);
 float billow=noise3(q+3.1*vec3(0.,h*(h-.52),h*h));
 q=flow*(q*2.08+billow*.51);
 float folds=noise3(q-vec3(.18,.92,.16)*t*.091);
 q=flow*(q*2.23+folds*.64);
 float fracture=noise3(q+vec3(.36,.1,-.28)*t*.21);
 float grit=.5;
 if(cameraClip.w>.5)grit=.73*noise3(2.84*flow*q)+.27*noise3(6.91*q+2.7*fracture);
 return billow*.448+.267*folds+.177*fracture+.108*grit;
}
float dust(vec3 p,float detail){
 float h=max(0.,p.y/front.w);
 float roll=1.-abs(h-.45)*1.8;
 float head=180.+310.*roll-1170.*h*h+(detail-.54)*1950.;
 float tail=-front.z+910.*h+495.*(detail-.5);
 float roof=smoothstep(.04,.31,.397+detail*1.13-h);
 float top=1.-smoothstep(.75,1.10,h);
 float base=1.-smoothstep(-230.,105.,p.z-head);
 float back=smoothstep(tail-475.,tail+80.,p.z);
 float knots=smoothstep(.285,.73,detail);
 float body=base*back*roof*top*smoothstep(-175.,90.,p.y);
 float skirt=(1.-smoothstep(41.,516.,p.y))*smoothstep(-front.z,50.,p.z)*(1.-smoothstep(250.,990.,p.z));
 return body*(.23+knots*1.4)+skirt*knots*.43;
}
vec2 interval(float at,float rate,float a,float b){
 float inv=1./(rate<0.?min(-.0001,rate):max(.0001,rate));
 vec2 t=(vec2(a,b)-at)*inv;
 return vec2(min(t.x,t.y),max(t.x,t.y));
}
void main(){
 vec3 rd=normalize(vRay);
 vec3 start=vec3(eye.x,eye.y,eye.z-front.x-eye.x*front.y);
 vec3 march=vec3(rd.x,rd.y,rd.z-rd.x*front.y);
 vec2 z=interval(start.z,march.z,-front.z-545.,1120.);
 vec2 y=interval(start.y,march.y,-120.,front.w*1.12);
 float enter=max(max(z.x,y.x),8.);
 float leave=min(min(z.y,y.y),20500.);
 if(leave<=enter)discard;
 float steps=mix(13.,31.,cameraClip.w);
 // Keep stratified samples fixed to the screen. A paused photo does
 // not crawl, and the same camera pose resolves to the same image.
 float grain=fract(52.982*.999*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
 float spacing=min((leave-enter)/steps,328.);
 float t=enter+(.35+grain*.30)*spacing;
 float transmission=1.;
 // Use a continuous depth for opaque geometry. Basing it on the first
 // marching sample gives the ridges stripes when a dust bank passes over.
 float first=clamp(z.x+min(980.,.31*(z.y-z.x)),enter,leave);
 vec3 radiance=vec3(0.);
 float forward=pow(max(0.,dot(rd,toSun)),8.);
 vec3 day=vec3(1.,.693,.327)*(.66+forward*.47);
 vec3 raySun=vec3(toSun.x,toSun.y,toSun.z-front.y*toSun.x);
 for(int i=0;i<31;i++){
  if(float(i)>=steps||t>leave||transmission<.014)break;
  vec3 p=start+march*t;
  float turbulence=plume(p);
  float thick=dust(p,turbulence);
  if(thick>.004){
   float h=clamp(p.y/front.w,0.,1.);
   vec3 q=p+raySun*271.;
   float shade=dust(q,noise3(q*.0013+vec3(transport.x*.013,-transport.x*.073,transport.x*.027)));
   float sun=exp(-shade*2.16);
   float scallop=smoothstep(.18,.92,turbulence);
   float shelf=smoothstep(-1270.,250.,p.z);
   vec3 smoked=mix(vec3(.056,.013,.004),vec3(.39,.115,.024),clamp(.079+shelf*.29+scallop*.52+h*.29,.0,1.));
   vec3 light=smoked*(.41+.84*sun+.32*scallop)+day*(.027+.48*sun)*(.27+.89*h+.21*scallop);
   if(conditions.y>.009)light+=conditions.y*arc(p)*vec3(1.5,.87,.58);
   float extinction=1.-exp(-.0056*thick*spacing);
   radiance+=transmission*light*extinction;
   transmission*=1.-extinction;
  }
  t+=spacing;
 }
 float alpha=1.-transmission;
 if(alpha<.009)discard;
 float weight=conditions.w*(1.-smoothstep(13200.,20200.,first));
 vec3 col=radiance/max(.007,alpha);
 float aerial=(1.-exp(-first*.000057))*.66;
 col=mix(col,vec3(.93,.73,.47),aerial);
 // Visibility at the observer also drives scene fog. As the eye enters
 // the front, the two converge on the same diffuse amber radiance.
 if(conditions.z>.001){
  // A low, fast layer sheds streamers ahead of the denser core.
  vec3 advect=vec3(-12.,2.,67.)*transport.x;
  vec3 whorl=(eye+rd*77.-advect)*vec3(.016,.038,.007);
  float nearCloud=plume(whorl*638.);
  float shear=noise3(whorl*vec3(1.72,5.6,1.91)+nearCloud*1.82);
  vec3 dustLight=mix(vec3(.194,.055,.012),vec3(.673,.265,.073),smoothstep(.20,.84,nearCloud*.62+shear*.38));
  col=mix(col,dustLight*(1.+conditions.y*.86),conditions.z*.74);
 }
 float along=max(cameraClip.x,first/max(.01,length(vRay)));
 float distance=max(along,conditions.z*cameraClip.z);
 gl_FragDepth=(cameraClip.y-cameraClip.y*cameraClip.x/distance)/(cameraClip.y-cameraClip.x);
 gl_FragColor=vec4(col,alpha*weight);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
}
