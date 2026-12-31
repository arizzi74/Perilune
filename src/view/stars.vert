attribute float mag;
attribute float temp;
varying vec3 vColor;
varying float vPower;
uniform float scale;
uniform float density;
uniform vec4 solDisk;
void main(){
 // Catalogue directions remain fixed. A foreground photosphere blocks
 // its own solid angle rather than letting background stars shine through.
 vec3 ray=normalize(position);
 if(dot(ray,solDisk.xyz)>0.&&length(cross(ray,solDisk.xyz))<solDisk.w){
  gl_Position=vec4(2.,2.,1.,1.);gl_PointSize=1.;vPower=0.;vColor=vec3(0.);return;
 }
 // Solve for the apparent direction, the inverse of the ray used for
 // the extended solar disk and Milky Way. Only occultation rays iterate.
 float bend=0.;
 if(earthLimb.w>.001&&limbAngle(ray)>.0000004){
  float lo=0.,hi=.01981;
  for(int j=0;j<10;j++){
   float mid=.5*(lo+hi);
   if(limbAngle(shiftRay(ray,mid))>mid)lo=mid;
   else hi=mid;
  }
  bend=.5*(lo+hi);
  ray=shiftRay(ray,bend);
 }
 vec4 clip=projectionMatrix*viewMatrix*vec4(ray,0.);
 gl_Position=vec4(clip.xy,clip.w*.99,clip.w);
 float brightness=exp(-.51*(mag-3.));
 gl_PointSize=clamp((2.3+pow(brightness,.48)*3.2)*scale,1.8,18.);
 float blue=smoothstep(-.3,.55,temp);
 float red=smoothstep(.4,1.8,temp);
 vColor=mix(mix(vec3(.64,.77,1.),vec3(.96,.97,1.),blue),vec3(1.,.7,.45),red);
 vColor*=limbExtinction(bend);
 vPower=density*clamp(.24+brightness*.84-.067*max(0.,mag-5.),.068,2.1);
}
