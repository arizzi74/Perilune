attribute vec3 cell;
attribute vec3 shade;
uniform float span;
uniform vec4 strain;
uniform float elapsed;
uniform vec3 sunlight;
varying vec3 tint;
varying vec3 normalView;
varying vec3 eye;
varying float glint;
vec3 hash(vec3 p){
 p=fract(p*vec3(.1031,.1030,.0973));
 p+=dot(p,p.yxz+33.33);
 return fract((p.xxy+p.yxx)*p.zyx);
}
vec3 rotateAround(vec3 p,vec3 axis,float angle){
 float s=sin(angle),c=cos(angle);
 return p*c+cross(axis,p)*s+axis*dot(axis,p)*(1.-c);
}
void main(){
 vec3 seed=hash(cell/span*65.21+vec3(13.71,2.33,1.56))*2.-1.;
 vec3 k=normalize(seed+vec3(.01));
 float angle=(.26+dot(seed,seed))*(strain.z*.83+elapsed*.39);
 vec3 dir=vec3(strain.y,strain.y,strain.x);
 // Each triangle belongs to a rigid piece. Neighboring pieces pull apart
 // along the radius, drift and tumble independently after the hull fails.
 vec3 center=cell*dir;
 vec3 delta=position-cell;
 vec3 body=center+rotateAround(delta,k,angle);
 body+=span*seed*vec3(.033,.033,.041)*elapsed;
 body*=vec3(1.-strain.w*.5,1.-strain.w*.5,1.+strain.w);
 vec4 view=modelViewMatrix*vec4(body,1.);
 gl_Position=projectionMatrix*view;
 normalView=normalMatrix*rotateAround(normal,k,angle);
 eye=-view.xyz;
 tint=shade;
 glint=pow(max(0.,seed.x),4.)*max(0.,1.-elapsed*1.78)*smoothstep(.0,.13,elapsed);
}
