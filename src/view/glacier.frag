// Mann's near-field ice. Distances are in metres in the local tangent frame.
// The albedo, specular roughness and fine relief share one fracture field.
varying vec3 icePoint;
varying vec3 iceNormal;
uniform sampler2D rocks;
uniform vec3 direction;
uniform vec3 iceEast;
uniform vec3 sunVec;
uniform vec2 patchOffset;
uniform float tClock;
uniform float fade;
uniform float iceHeight;
uniform float iceCover;
#ifdef ICE_SLAB
 varying vec3 iceCut;
#else
 uniform vec3 iceSun;
 uniform sampler2D iceShade;
 vec2 shadowCoord(vec2 p){
  return .5+sign(p)*(sqrt(abs(p)+9.)-3.)/74.;
 }
 float iceShadow(vec2 p){
  if(iceCover<.001||dot(p,p)>2250000.)return 1.;
  vec2 slope=iceSun.xz/max(.22,iceSun.y);
  vec2 foot=textureLod(iceShade,shadowCoord(p),0.).rg;
  float nearBlock=textureLod(iceShade,shadowCoord(p+4.4*slope),0.).r*48.;
  float farBlock=textureLod(iceShade,shadowCoord(p+13.*slope),0.).r*48.;
  float shadow=max(smoothstep(2.,6.,nearBlock),smoothstep(8.,18.,farBlock));
  float solar=shadow*smoothstep(-.1,.22,iceSun.y)*smoothstep(60.,136.,length(p));
  return 1.-iceCover*max(.48*foot.g,.43*solar);
 }
#endif

vec4 iceNoise(vec2 p){
 // Hermite interpolation hides the noise tile's square cells on the ice.
 vec2 dx=dFdx(p/256.),dy=dFdy(p/256.);
 vec2 q=fract(p);
 p=floor(p)+q*q*(3.-2.*q);
 return textureGrad(rocks,(p+.5)/256.,dx,dy)-.5;
}
vec4 glacier(out vec2 relief,out float spindrift){
 vec2 p=icePoint.xz+patchOffset;
 vec3 n=normalize(iceNormal);
 float slope=length(n.xz);
 const mat2 wind=mat2(.91,-.415,.415,.91);
 const mat2 turn=mat2(.61,.792,-.792,.61);
 vec2 q=wind*p;
 vec4 shelf=iceNoise(q*.00166);
 vec4 basin=iceNoise(turn*q*vec2(.004,.009)+shelf.xy*.96);
 vec4 fold=iceNoise(q*vec2(.011,.028)+basin.zw*.93+shelf.xy*2.7);
 vec4 wall=iceNoise(turn*q*vec2(.068,.102)+fold.xz*.78+basin.yz*2.17);
 vec4 shards=iceNoise(q*vec2(.08,.27)+wall.rg*.56+fold.zy*.41);
 vec4 ripples=iceNoise(turn*q*vec2(.68,1.35)+shards.ag*.52);
 vec4 grit=iceNoise(q*5.26+ripples.xy*.63);
 vec4 sparkle=texture2D(rocks,q*2.15/256.)-.5;

 // Bands of compressed, optically dense ice show through on exposed flanks.
 float height=icePoint.y+43.*shelf.z+14.*basin.b+4.3*fold.y+.56*wall.a;
 vec2 section=vec2(dot(q,vec2(.007,-.009)),.037*height);
 float layers=iceNoise(section).r+.53*iceNoise(section*3.4).g+.27*iceNoise(section*11.7).b;
 float core=clamp(.53+.33*layers+.36*basin.r+.35*fold.r+.31*wall.a+.21*shards.a,0.,1.);

 // A primary shear fracture is displaced at progressively smaller scales.
 // Fade seams narrower than a pixel, including at the grazing horizon.
 float rift=basin.g+.23*fold.z+.045*wall.x+.011*shards.z;
 float span=abs(rift);
 float fissure=(1.-smoothstep(.004,.025,span))*(1.-smoothstep(.012,.08,fwidth(rift)));
 float shelfEdge=(1.-smoothstep(.011,.073,span))*(1.-smoothstep(.032,.16,fwidth(rift)));
 float stress=shards.x+.69*wall.z+.11*ripples.x;
 float crack=(1.-smoothstep(.006,.057,abs(stress)))*(1.-smoothstep(.055,.21,fwidth(stress)));

 // Wind-scoured hollows expose blue ice. Loose snow settles preferentially
 // on horizontal surfaces and drifts into the lee of each pressure ridge.
 vec2 flow=q+vec2(.33,-.48)*wall.g+4.15*fold.rg+13.5*basin.xz;
 float scour=iceNoise(flow*vec2(.051,.36)).g+.44*iceNoise(flow*vec2(.18,1.65)).r;
 float deposit=.50+scour*.28+.37*shelf.w+.59*basin.a+.31*fold.y+.29*wall.r+.16*shards.r+.087*ripples.r;
 float snow=smoothstep(.18,.67,deposit-.56*shelfEdge-.73*slope);
 float shade=smoothstep(.09,.74,.62+shelf.x*.26+basin.z*.36+fold.w*.44+wall.g*.35+shards.x*.18);
 float occlusion=.67+.33*shade;
 #ifdef ICE_SLAB
  // Caps collect fresh snow, while the sheared faces expose an older core.
  float cap=smoothstep(.52,.98,n.y)*smoothstep(.16,.62,iceCut.y);
  snow=mix(.16*snow,1.,cap);
  core=clamp(core*.82+.27*iceCut.y+.05,0.,1.);
  occlusion*=.34+.66*smoothstep(-.17,.73,iceCut.y);
 #endif
 vec3 ice=mix(vec3(.027,.071,.104),vec3(.251,.472,.579),core*core);
 ice+=vec3(.063,.088,.093)*smoothstep(.41,.78,core+layers*.33);
 ice*=.84+.19*shade+.22*grit.b;
 ice*=1.-.49*crack;
 vec3 powder=mix(vec3(.14,.265,.365),vec3(.704,.79,.892),shade);
 powder*=.923+.16*scour+.133*shards.x+.146*ripples.g+.19*grit.g+.17*sparkle.b;
 vec3 col=mix(ice,powder,snow);
 col*=occlusion*(1.-fissure*.81);
 // Filter the slopes themselves. Differentiating a sharp ice fissure
 // in screen space shimmers and aliases badly at grazing incidence.
 vec2 slopeNoise=.063*fold.xy+.091*wall.rg+.113*shards.xw+.121*ripples.ba+.135*grit.yz;
 slopeNoise+=.181*sparkle.rg+vec2(.02,.115)*snow*scour;
 relief=slopeNoise*wind;
 // Drifting fine ice skims the snow; the ice and relief stay fixed.
 vec2 gust=q-vec2(4.3,-.48)*tClock;
 float plume=iceNoise(gust*vec2(.024,.068)+.34*wall.xy).a;
 float flakes=iceNoise(gust*vec2(.093,.91)+.73*plume).b;
 spindrift=smoothstep(.035,.49,plume+.39*flakes)*(.22+.78*snow);
 return vec4(col,snow);
}

vec3 iceRelief(vec3 n,vec2 slope){
 vec3 grad=mat3(viewMatrix)*(iceEast*slope.x+cross(iceEast,direction)*slope.y);
 return normalize(n+grad-n*dot(grad,n));
}
vec3 frostLight(vec3 light,vec3 n,vec3 V,float dist,float snow,float spindrift){
 float altitude=dot(sunVec,direction);
 float day=.055+.945*smoothstep(-.236,.066,altitude);
 float dusk=exp(-abs(altitude+.052)*6.);
 float toward=max(0.,dot(-V,sunVec));
 float fresnel=pow(1.-clamp(dot(n,V),0.,1.),4.);
 float clear=1.-snow;
 light*=.68+.17*snow;
 light+=vec3(.075,.145,.20)*day*fresnel*(.19+.81*clear);
 vec3 fog=vec3(.253,.383,.548)*day+vec3(.304,.105,.032)*dusk*(.28+.72*toward);
 // A shallow layer of spindrift breaks up the bases of distant cliffs.
 float mist=spindrift*(1.-smoothstep(230.,600.,dist));
 light=mix(light,vec3(.633,.79,.917)*day,.112*mist);
 float tau=dist*(.000109+.00014*spindrift)+.12*spindrift;
 return mix(light,fog,1.-exp(-tau));
}
