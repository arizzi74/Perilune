varying vec2 uvScreen;
uniform float aspect;
uniform float scale;
uniform float t;
uniform float phase;
uniform float quality;
uniform float other;
uniform float quiet;
uniform vec2 orbit;
uniform vec4 beacon;
uniform sampler2D solNoise;
uniform vec3 solActivity;
uniform float solPhase;

float sat(float v){return clamp(v,0.,1.);}
mat2 turn(float a){float c=cos(a),s=sin(a);return mat2(c,s,-s,c);}
vec4 rng(vec2 p){return textureLod(solNoise,(floor(p)+.5)/256.,0.);}
float grain(vec2 p){
 vec2 a=floor(p),f=fract(p);
 return textureLod(solNoise,(a+f*f*(3.-2.*f)+.5)/256.,0.).g;
}
float field(vec2 p){
 mat2 q=mat2(1.59,1.26,-1.26,1.59);
 float a=grain(p);
 p=q*p+14.3;a+=.51*grain(p);
 p=q*p+61.3;a+=.26*grain(p);
 p=q*p+37.8;a+=.13*grain(p);
 return (a+.07*grain(q*p+4.7))*.507;
}
float value3(vec3 p){
 vec3 a=floor(p),f=fract(p);
 f=f*f*(3.-2.*f);
 vec2 uv=(a.xy+a.z*vec2(37.,17.)+f.xy+.5)/256.;
 return mix(textureLod(solNoise,uv,0.).b,textureLod(solNoise,uv+vec2(37.,17.)/256.,0.).b,f.z);
}
float fog(vec3 p){
 const mat3 m=mat3(.00,.80,.60,-.80,.36,-.48,-.60,-.48,.64);
 float a=value3(p);p=m*p*2.013+27.1;
 a+=.51*value3(p);p=m*p*2.018+43.1;
 a+=.26*value3(p);p=m*p*2.023+38.5;
 return (a+.13*value3(p))*.527;
}
vec3 sparkle(vec2 p,float cut,float scale){
 vec4 k=rng(p);
 float hit=smoothstep(cut,1.,k.x);
 vec2 o=(fract(p)-.14-k.yz*.72)*scale;
 float d=dot(o,o);
 float bloom=exp(-d*177.)+.08*exp(-d*25.);
 vec3 tint=mix(vec3(.48,.66,1.),vec3(1.,.74,.47),k.w);
 return tint*bloom*hit;
}
vec3 stars(vec2 p){
 p+=orbit*.075;
 vec3 col=vec3(.004,.009,.023);
 vec2 sk=turn(.39)*p;
 float dust=field(sk*vec2(2.4,6.1)+12.);
 float arm=exp(-abs(sk.y+.3+.38*(dust-.5))*3.);
 col+=arm*pow(dust,3.)*vec3(.118,.17,.285);
 col+=sparkle(p*61.+16.3,.73,.92)*.55;
 col+=sparkle(p*31.4+84.7,.89,1.22)*1.22;
 col+=sparkle(p*9.8+3.,.94,1.82)*1.73;
 return col;
}
vec3 glare(vec2 d,float power,vec3 color){
 float r=length(d);
 return color*power*(.4*exp(-r*6.4)+.59*exp(-r*31.)+1.6*exp(-r*83.)+
  .152*exp(-abs(d.x)*2.8-abs(d.y)*266.)+.12*exp(-r*9.-min(abs(d.x),abs(d.y))*76.));
}
// MODULE
void main(){
 vec2 uv=uvScreen*vec2(aspect,1.);
 vec2 p=uv/max(.15,scale);
 vec3 c=stars(uv);
 if(beacon.w>.0001){
  float d=length(uv-beacon.xy);
  c+=glare(uv-beacon.xy,beacon.w,vec3(1.,.91,.73));
  c+=vec3(1.7,1.56,1.36)*(1.-smoothstep(.85,1.07,d/max(.0001,beacon.z)))*beacon.w;
 }
 // SCENE
 c+=(rng(gl_FragCoord.xy).w-.5)/295.;
 gl_FragColor=vec4(max(c,vec3(0.)),1.);
}
