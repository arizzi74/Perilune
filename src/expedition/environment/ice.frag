uniform vec3 sun;
uniform float lit;
uniform sampler2D randomMap;
varying vec3 surface;
varying vec3 smoothN;
varying vec3 eye;
varying float seed;
varying float sunlight;
varying float power;
float crystal(vec2 p){
 vec2 a=floor(p),d=fract(p);
 return textureLod(randomMap,(a+d*d*(3.-2.*d)+.5)/256.,0.).r;
}
void main(){
 vec3 n;
 float albedo=.95;
 #ifdef ICE_MESH
  vec3 actual=normalize(cross(dFdx(surface),dFdy(surface)));
  vec2 uv=surface.xy+surface.z*vec2(.71,.34)+vec2(seed*48.,seed*13.);
  vec2 uv2=surface.zy+surface.x*vec2(-.37,.68)+vec2(seed*17.,seed*45.);
  float a=crystal(uv*8.7)+.54*crystal(uv2*17.9)+.34*crystal(uv*37.)+.17*crystal(uv2*127.);
  albedo=.57+a*.39;
  n=normalize(smoothN);
  vec3 chunks=normalize(cross(dFdx(n),dFdy(n)));
  n=normalize(n*.61+chunks*.39+actual*(a-.97)*.26);
 #else
  vec2 p=gl_PointCoord*2.-1.;
  float d=dot(p,p);
  if(d>.84+.13*sin(seed*511.+p.y*4.+p.x*3.4))discard;
  vec3 local=vec3(p.x,-p.y,sqrt(max(0.,1.-d)));
  n=normalize(local*mat3(viewMatrix));
 #endif
 float lambert=max(0.,dot(n,sun));
 float rim=pow(1.-clamp(dot(n,eye),0.,1.),3.);
 float glint=pow(max(0.,dot(reflect(-sun,n),eye)),31.);
 vec3 tint=mix(vec3(.69,.80,.97),vec3(1.09,.979,.81),fract(seed*681.));
 float irradiance=.24+.76*sunlight;
 vec3 light=vec3(.11,.144,.186)*(.43+.57*lit)+lit*irradiance*(.139+1.15*lambert)*vec3(1.,.98,.93);
 vec3 c=tint*albedo*(.75+.28*fract(seed*59.))*light;
 c+=lit*(.07*rim+.58*glint)*vec3(.77,.91,1.);
 c+=vec3(.013,.014,.017);
 gl_FragColor=vec4(c*power,1.);
}
