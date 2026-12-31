varying vec3 chamber;
uniform vec3 eye;
uniform vec3 emission;
uniform vec4 cone;
uniform vec3 mountPoint;
uniform vec3 beamAxis;
uniform vec2 weather;
uniform sampler2D randomMap;
float grain(vec2 p){
 vec2 a=floor(p),b=fract(p);
 b=b*b*(3.-2.*b);
 return textureLod(randomMap,(a+b+.5)/256.,0.).x;
}
// Integrate a finite shaft of light inside its actual conical bounds.
// Moving dust is evaluated in the chamber frame and the geometry depth
// test cuts the shaft off against nearby steelwork.
void main(){
 vec3 line=chamber-eye;
 float range=max(length(line),.001);
 vec3 ray=line/range;
 float cosa=dot(ray,beamAxis);
 vec3 start=eye-mountPoint;
 float hz=dot(start,beamAxis);
 float ortho=max(.007,1.-cosa*cosa);
 float closest=(cosa*hz-dot(ray,start))/ortho;
 float axial=clamp((hz+cosa*closest)/cone.x,0.,1.);
 float width=mix(cone.y,cone.z,axial);
 float halfSpan=width*inversesqrt(ortho);
 float first=max(range,closest-1.22*halfSpan),last=max(first,closest+1.22*halfSpan);
 float weight=0.;
 for(int i=0;i<7;i++){
  float t=mix(first,last,(float(i)+.5)/7.);
  vec3 p=start+ray*t;
  float along=dot(p,beamAxis);
  float portion=clamp(along/cone.x,0.,1.);
  float local=mix(cone.y,cone.z,portion);
  vec3 radial=p-along*beamAxis;
  float r2=dot(radial,radial)/max(1.,local*local);
  float density=exp(-3.7*r2)*(1.-smoothstep(.72,1.0,r2));
  float falloff=smoothstep(.0,.018,portion)*(1.-smoothstep(.48,1.,portion));
  vec2 q=vec2(p.x+p.z*.35,p.y+p.z*.16);
  float activity=grain(q*.018+weather.x*vec2(.044,-.068));
  weight+=density*falloff*(.68+.62*activity)/(1.+2.6*portion);
 }
 float phase=.78+.33*cosa*cosa+.91*pow(clamp(-cosa,0.,1.),8.);
 float amount=weight*(last-first)*phase/(7.*max(1.,cone.z));
 float a=clamp(cone.w*amount,0.,.9);
 gl_FragColor=vec4(emission,a);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
}
