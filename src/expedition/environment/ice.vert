attribute vec4 centerSize;
attribute float grain;
uniform float time;
uniform float pixels;
uniform vec3 pole;
uniform vec3 sun;
varying vec3 surface;
varying vec3 smoothN;
varying vec3 eye;
varying float seed;
varying float sunlight;
varying float power;
mat2 turn(float a){float c=cos(a),s=sin(a);return mat2(c,s,-s,c);}
void main(){
 float r=centerSize.w;
 vec3 p=centerSize.xyz;
 seed=grain;
 sunlight=clamp(.19+.64*fract(136.1*seed)+.27*sign(dot(sun,pole))*dot(p,pole)*.23,.12,1.);
 eye=normalize(cameraPosition-p);
 #ifdef ICE_MESH
  vec3 q=position;
  vec3 stretch=vec3(1.+.27*fract(seed*7.31),.62+.42*fract(seed*571.),.7+.39*fract(seed*52.01));
  float jag=.94+.094*sin(dot(q,vec3(11.9,18.42,-7.42))+seed*83.13)
                 +.069*sin(dot(q,vec3(4.,2.,-7.))+seed*61.18);
  surface=q;
  smoothN=normalize(q/stretch);
  q*=stretch*jag;
  mat2 pitch=turn(218.1*seed+.24*time*(fract(421.*seed)-.5));
  mat2 roll=turn(828.7*seed+.14*time*(fract(871.*seed)-.5));
  q.yz=pitch*q.yz;q.xy=roll*q.xy;
  smoothN.yz=pitch*smoothN.yz;smoothN.xy=roll*smoothN.xy;
  gl_Position=projectionMatrix*modelViewMatrix*vec4(p+r*q,1.);
  power=1.;
 #else
  vec4 view=modelViewMatrix*vec4(p,1.);
  gl_Position=projectionMatrix*view;
  float size=2.*pixels*r/max(.1,-view.z);
  power=smoothstep(.04,1.,size);
  gl_PointSize=clamp(size,1.,32.);
 #endif
}
