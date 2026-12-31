varying vec3 worldN;
varying vec2 coord;
uniform vec3 sunlight;
uniform float eclipse;
uniform float kind;
uniform sampler2D surface;
uniform sampler2D clouds;
uniform sampler2D noiseMap;
uniform float spin;
uniform vec3 eye;
uniform bool rock;

float grain(vec2 q){
 vec2 a=floor(q),p=fract(q);
 return textureLod(noiseMap,(a+p*p*(3.-2.*p)+.5)/256.,0.).r;
}
void main(){
 vec3 n=normalize(worldN),v=normalize(eye);
 float day=dot(n,sunlight),limb=1.-clamp(dot(n,v),0.,1.);
 vec2 uv=coord+vec2(spin,0.);
 vec3 albedo=texture2D(surface,uv).rgb;
 float atm=0.;
 if(rock){
  float g=.58*grain(coord*29.)+.28*grain(coord*65.)+.14*grain(coord*134.);
  albedo=vec3(.69,.58,.48)*(.34+g)+.23*(grain(coord*391.)-.5);
 }else if(kind==1.){
  float cloudsMask=texture2D(clouds,uv+vec2(spin*.22,0.)).r;
  albedo=mix(albedo*vec3(1.,1.05,1.12),vec3(.91,.947,.96),.87*cloudsMask);
  albedo+=vec3(.66,.7,.8)*pow(max(0.,dot(n,normalize(sunlight+v))),126.)*
    smoothstep(.02,.25,albedo.b-albedo.r);
  atm=1.;
 }else if(kind==2.){
  albedo*=vec3(.98,.94,.87);
  atm=.52;
 }else if(kind==3.){
  float bands=grain(vec2(coord.y*128.,.62))+.25*grain(coord*581.);
  albedo=vec3(.89,.73,.51)*(.78+.36*bands);
  atm=.64;
 }
 vec3 direct=vec3(1.,.98,.93)*pow(max(0.,day),.64)*1.01;
 vec3 ambient=rock?vec3(.086,.112,.147):vec3(.123,.172,.252);
 if(!rock&&kind==2.)ambient+=vec3(.12,.106,.08)*(1.-smoothstep(-.4,.51,day));
 vec3 light=albedo*(ambient+direct*(1.-eclipse));
 vec3 haze=kind==1.?vec3(.14,.55,1.1):vec3(1.,.75,.52);
 float air=atm*(.26*pow(limb,2.4)+.79*pow(limb,9.1));
 light+=haze*air*(.21+smoothstep(-.4,.74,day))*(1.-eclipse);
 light+=vec3(.12,.2,.26)*pow(limb,6.)*(1.-eclipse);
 gl_FragColor=vec4(max(light,vec3(.003,.004,.012)),1.);
}
