uniform vec3 eye;
uniform vec3 axisX;
uniform vec3 axisY;
uniform vec3 axisZ;
uniform float flatten;
uniform vec4 foregroundA;
uniform float activity;
uniform float exposure;
uniform float progress;
uniform float shadowPass;
uniform sampler2D randomMap;

centroid varying vec3 vLocal;
centroid varying vec3 vFromEye;
flat varying vec3 vSun;
centroid varying vec3 vObserver;
flat varying vec3 vNadir;
flat varying vec4 vState;

void main(){
 vec3 coord=abs(vLocal);
 vec3 face=coord.x>coord.y&&coord.x>coord.z?vec3(1.,0.,0.):
           coord.y>coord.z?vec3(0.,1.,0.):vec3(0.,0.,1.);
 vec3 normal=sign(vLocal)*face;
 vec3 pixels=max(fwidth(vLocal),vec3(.00001));
 vec3 d=(1.-coord+face*64.)/pixels;
 float edge=clamp(min(d.x,min(d.y,d.z)),0.,6.);
 if(foregroundA.w>0.){
  // Undo the oblate limb transform to test the same sky ray as the mantle.
  vec3 ray=normalize(axisX*vFromEye.x+axisY*(vFromEye.y/flatten)+axisZ*vFromEye.z);
  if(dot(ray,foregroundA.xyz)>0.&&length(cross(ray,foregroundA.xyz))<foregroundA.w)discard;
 }
 if(shadowPass>.5){
  gl_FragColor=vec4(.02,.015,.025,vState.z*(.25+.17*smoothstep(0.,2.3,edge)));
  return;
 }
 // Clip the actual silhouette at the planet's limb, not the instance centre.
 float f=clamp(-dot(eye,vFromEye)/max(.000001,dot(vFromEye,vFromEye)),0.,1.);
 vec3 closest=eye+f*vFromEye;
 if(dot(closest,closest)<1.)discard;
 if(vState.w>.0){
  // Incandescent fragments are smaller than a pixel as the shock arrives.
  // Their brightness is emissive, independent of sub-pixel face normals.
  float incandescent=clamp(vState.w,0.,1.);
  gl_FragColor=vec4(vec3(1.,.452,.138)*(.81+.24*vState.y+.23*activity)*exposure,
                   vState.z*incandescent);
  return;
 }

 vec3 viewDir=normalize(vObserver);
 vec3 reflection=reflect(-viewDir,normal);
 float seed=vState.y,lit=vState.x;
 float facing=clamp(dot(viewDir,normal),0.,1.);
 float sun=clamp(dot(vSun,normal),0.,1.)*lit;
 float fresnel=pow(1.-facing,3.);
 float ground=smoothstep(.29,.92,dot(reflection,vNadir));
 float glint=clamp(dot(reflection,vSun),0.,1.);
 vec3 ice=vec3(.57,.74,.96),amber=vec3(1.,.61,.305);
 vec3 rock=vec3(.009,.013,.022)*(.67+.77*seed);
 rock+=ice*(.014+.127*face.x+.067*face.y)*(.18+.82*sun);
 rock+=ice*fresnel*(.033+.069*lit);
 rock+=vec3(.91,.67,.51)*ground*(.011+.155*lit)*(.58+.42*fresnel);
 rock+=vec3(1.,.88,.74)*lit*(.096*pow(glint,19.)+.52*pow(glint,245.));
 // A soft reflected band moves across the polished exterior as each slab
 // turns. The fine grain is locked to the prism and mip filtered.
 float sheen=clamp(.42+.24*reflection.x+.25*reflection.y+.39*vLocal.y+.086*vLocal.x,0.,1.);
 float grain=textureLod(randomMap,vec2(seed)+vLocal.xy*vec2(.125,.63),log2(max(1.,pixels.y*161.))).x-.5;
 rock+=ice*(.093*sheen*sheen+.009*grain)*(.28+.72*lit);
 rock+=amber*face.x*(.087+.089*sheen)*sun;
 // The bevel is narrower than one pixel in distant streams. Integrate its
 // highlight with the pixel footprint instead of flashing white at glances.
 float footprint=max(pixels.x*.42,max(pixels.y,pixels.z*.094));
 float resolved=1.-smoothstep(.038,.41,footprint);
 float line=exp(-1.85*edge*edge)*resolved;
 vec3 trim=mix(ice*.24,vec3(1.,.875,.69),sun);
 rock+=line*trim*(.26+lit*(.29+.17*activity))*(.51+.91*sheen);
 float limb=1.-clamp(abs(dot(vNadir,viewDir)),0.,1.);
 rock+=mix(ice,amber,sun)*(.022+.081*limb+.076*sun)*(1.-resolved)*(.63+.37*lit);
 float fusion=smoothstep(.68,.94,progress);
 rock+=amber*line*(.02+fusion*.59);
 gl_FragColor=vec4(rock*exposure,vState.z);
}
