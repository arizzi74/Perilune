varying vec2 coord;
uniform sampler2D plate;
uniform sampler2D randomField;
uniform vec3 eye;
uniform mat3 rays;
uniform float proximity;
uniform float field;
float sq(float x){return x*x;}
vec3 background(vec3 ray){
 vec3 a=abs(ray);
 vec2 face=a.x>a.z&&a.x>a.y?ray.yz/a.x:a.y>a.z?ray.xz/a.y:ray.xy/a.z;
 vec2 sidereal=face*225.;
 vec2 f=fract(sidereal)-.5;
 float j=texture2D(randomField,(floor(sidereal)+.5)/256.).r;
 float star=smoothstep(.966,1.,j)*exp(-dot(f,f)*104.);
 return vec3(.38,.47,.68)*star+.004*j;
}
void main(){
 vec3 ray=normalize(rays*vec3(coord*2.-1.,1.));
 vec3 c=vec3(.008,.015,.033)+background(ray);
 vec3 light=vec3(0.);
 float absorption=0.;
 float tilt=abs(ray.y);
 // Multiple depth slices preserve parallax at an oblique angle. Foreground
 // dust absorbs proportionally more blue light from the central bulge.
 for(int i=-3;i<=3;i++){
  float h=-sign(ray.y)*float(i)*.27;
  float t=(h-eye.y)/(abs(ray.y)<1.e-6?1.e-6:ray.y);
  vec2 p=(eye.xz+ray.xz*t)/111.+.5;
  float inView=step(.0,t)*step(max(abs(p.x-.5),abs(p.y-.5)),.498);
#ifdef PERILUNE_NATIVE
  p.y=1.-p.y;
#endif
  vec4 sheet=texture2D(plate,p);
  float nearClip=smoothstep(.4,4.,t);
  float w=exp(-sq(float(i)*.56))*.319*inView*nearClip;
  light+=w*sheet.rgb;
  absorption+=sheet.a*w;
 }
 light*=1.+.52*pow(1.-tilt,2.);
 // Distance to the ray through the triaxial bulge, measured in kly.
 vec3 p=eye+ray*max(-dot(eye,ray),0.);
 float r=length(p);
 float ell=length(p*vec3(1.,1.9,1.));
 vec3 core=vec3(1.,.675,.398)*1.3*exp(-ell*.29)+vec3(1.,.83,.57)*1.6*exp(-r*.61)+vec3(1.03,.96,.8)*2.1*exp(-r*1.45);
 core+=vec3(.39,.19,.085)*exp(-sq(ell*.087));
 core*=exp(-vec3(.88,1.08,1.34)*absorption*absorption);
 float fade=mix(1.,.26,proximity)*field;
 c+=fade*(light*1.17+core);
 c*=1.-.33*dot(coord-.5,coord-.5);
 gl_FragColor=vec4(1.-exp(-c),1.);
}
