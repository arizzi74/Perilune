// Display-referred colour as in the other astronomical passes. Keep
// bright knots above 1 so the HDR film can resolve their optical halos.
varying vec2 uv0;
uniform sampler2D grain;
uniform sampler2D departure;
uniform sampler2D destination;
uniform vec4 look;
uniform vec4 helm;
uniform vec4 attitude;
uniform float phase;
uniform float detail;
uniform float aspect;
uniform float shortSide;
const float PI=3.14159265359;
const float TAU=6.28318530718;
float sat(float x){return clamp(x,0.,1.);}
float sq(float x){return x*x;}
mat2 rot(float a){float c=cos(a),s=sin(a);return mat2(c,s,-s,c);}
float hash31(vec3 p){
 p=fract(p*vec3(.1031,.1030,.0973));
 p+=dot(p,p.yzx+33.33);
 return fract((p.x+p.y)*p.z);
}
float hash21(vec2 p){return hash31(vec3(p,17.1));}
float noise2(vec2 p){return textureLod(grain,(p+.5)/256.,0.).r;}
float noise3(vec3 p){
 vec3 i=floor(p),f=fract(p);
 f=f*f*(3.-2.*f);
 vec2 q=i.xy+f.xy+i.z*vec2(37.,113.);
 return mix(noise2(q),noise2(q+vec2(37.,113.)),f.z);
}
float fbm2(vec2 x){
 mat2 m=mat2(1.63,1.22,-1.22,1.63);
 float f=.53333*noise2(x);
 x=m*x; f+=.26667*noise2(x);
 x=m*x; f+=.13333*noise2(x);
 return f+.06667*noise2(m*x);
}
float fbm3(vec3 p){
 float f=.53333*noise3(p);
 p=p.zxy*2.03+12.6;f+=.26667*noise3(p);
 p=p.yzx*2.04+4.9; f+=.13333*noise3(p);
 return f+.06667*noise3(p.zxy*2.07+3.1);
}
// Tessellate directions rather than screen positions. Rotation and a
// change of field of view must preserve the identity of every star.
vec3 stLayer(vec3 ray,float scale,float density,float size){
 vec3 local=ray*scale;
 vec3 tile=floor(local);
 float seed=hash31(tile);
 if(seed>density)return vec3(0.);
 vec3 pos=.21+.58*fract(vec3(43.83,71.34,29.52)*(seed+.741));
 vec3 delta=fract(local)-pos;
 float d2=dot(delta,delta);
 float footprint=clamp(scale/max(100.,shortSide*look.z),.001,.25);
 float rad=.041+size*.065*sq(seed/density);
 float blur=rad*rad+footprint*footprint*.57;
 float light=exp(-d2/blur)*rad*rad/blur;
 float pin=exp(-d2/(blur*.106))*.62;
 vec3 hue=mix(vec3(.58,.75,1.),vec3(1.,.75,.48),smoothstep(.42,.93,fract(574.51*seed)));
 return (light+pin)*hue*(.64+1.35*sq(seed/density))*(1.-smoothstep(.19,.28,max(abs(delta.z),max(abs(delta.x),abs(delta.y)))));
}
vec3 dustStars(vec3 dir){
 vec3 k=dir;
 k.xy=rot(.36)*k.xy;
 vec3 c=stLayer(k,43.,.24,1.32);
 k.yz=rot(.71)*k.yz; c+=.84*stLayer(k,123.,.43,1.22);
 if(detail>.5)c+=.76*stLayer(k.yzx,233.,.48,1.12);
 return c;
}
vec3 cosmos(vec3 dir){
 vec3 q=dir;
 q.xy=rot(.41)*q.xy;
 float mist=fbm3(q*3.4+51.);
 float swath=exp(-abs(q.y-.29*mist+.24)*4.7);
 float filigree=fbm3(q*14.+mist*3.3+5.25);
 float arm=smoothstep(.15,.83,filigree)*swath;
 float gaps=smoothstep(.22,.82,fbm3(q*74.+4.4*filigree+mist*6.));
 float grains=textureLod(grain,(q.xz+q.y*vec2(.5,.2))*3.72,0.).b;
 vec3 hue=mix(vec3(.074,.21,.33),vec3(.33,.128,.26),smoothstep(.25,.68,mist));
 vec3 c=vec3(.004,.008,.024)+hue*(arm*(.19+gaps*.59)+.085*mist);
 c+=vec3(.32,.276,.31)*arm*arm*(.5+.7*grains)*sq(gaps);
 return c+(.48+.6*arm)*dustStars(dir);
}
vec2 stUV(vec2 p){
 #ifdef PERILUNE_NATIVE
 return vec2(p.x,1.-p.y);
 #else
 return p;
 #endif
}
vec2 skyWindow(vec3 dir){
 vec2 shape=vec2(aspect,1.)/min(1.,aspect);
 return dir.xy*.54/max(.0001,dir.z)/shape+.5;
}
// During a real jump insert the two live cameras in their forward
// cones. Before handing over the coordinate chart release the old view.
vec3 homeSky(vec3 dir){
 vec3 c=cosmos(dir);
 if(look.w>.5||dir.z<.02||phase>=.535)return c;
 vec2 p=skyWindow(dir);
 float a=1.-smoothstep(.34,.50,max(abs(p.x-.5),abs(p.y-.5)));
 return mix(c,textureLod(departure,stUV(clamp(p,0.,1.)),0.).rgb,a*(1.-smoothstep(.39,.535,phase)));
}
vec3 farSky(vec3 dir){
 vec3 d=dir.zxy;
 d.xy=rot(1.04)*d.xy;
 vec3 c=cosmos(d).bgr*vec3(1.04,1.23,1.36);
 if(look.w>.5||dir.z<.02)return c;
 vec2 p=skyWindow(dir);
 float a=1.-smoothstep(.34,.50,max(abs(p.x-.5),abs(p.y-.5)));
 return mix(c,textureLod(destination,stUV(clamp(p,0.,1.)),0.).rgb,a);
}
