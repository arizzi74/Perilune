varying vec3 vNormal;
varying vec3 vViewPosition;
varying vec3 surfaceWorld;
varying vec3 surfaceColor;
uniform vec4 terrainColor,terrainProperties;
uniform vec4 terrainShadowParams,terrainLightCounts,terrainAmbient;
uniform mat4 terrainShadowMatrix;
uniform sampler2D terrainShadowMap;
uniform vec4 terrainDirections[8];
uniform vec4 terrainHemisphere[6];
uniform vec4 terrainLamps[24];

vec3 inverseTransformDirection(vec3 vector,mat4 matrix){
 return normalize((vec4(vector,0.)*matrix).xyz);
}
float terrainShadow(vec3 p,vec3 n){
 if(terrainShadowParams.w<.5||terrainProperties.w<.5)return 1.;
 vec4 projected=terrainShadowMatrix*vec4(p+n*terrainShadowParams.y,1.);
 vec3 q=projected.xyz/projected.w;
 vec2 uv=vec2(.5)+vec2(.5,-.5)*q.xy;
 if(projected.w<=0.||q.z<=0.||q.z>=1.||any(lessThan(uv,vec2(0.)))||any(greaterThan(uv,vec2(1.))))return 1.;
 float reference=q.z+terrainShadowParams.x;
 ivec2 size=textureSize(terrainShadowMap,0);
 ivec2 maximum=size-1;
 vec2 centre=uv*vec2(size);
 float zoom=max(.58,terrainShadowParams.z);
 float shadow=0.;
 for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){
  ivec2 tap=clamp(ivec2(centre+zoom*vec2(x,y)),ivec2(0),maximum);
  float stored=texelFetch(terrainShadowMap,tap,0).r;
  shadow+=step(reference,stored);
 }
 return shadow/9.;
}
vec3 surfaceBRDF(vec3 n,vec3 v,vec3 l,vec3 color,float rough,float metal){
 float nl=max(0.,dot(n,l));
 float nv=max(.0001,dot(n,v));
 vec3 h=normalize(l+v);
 float nh=max(0.,dot(n,h));
 float vh=clamp(dot(v,h),0.,1.);
 float alpha=rough*rough;
 float a2=alpha*alpha;
 float d=nh*nh*(a2-1.)+1.;
 float D=a2/max(.0000001,3.14159265*d*d);
 float G=.5/max(.000001,nl*sqrt(nv*nv*(1.-a2)+a2)+nv*sqrt(nl*nl*(1.-a2)+a2));
 vec3 f0=mix(vec3(.04),color,metal);
 vec3 F=f0+(1.-f0)*pow(1.-vh,5.);
 return nl*(D*G*F+color*((1.-metal)*.31830989));
}
vec3 terrainLighting(vec3 world,vec3 N,vec3 V,vec3 color,float rough,float metal){
 vec3 indirect=terrainAmbient.rgb;
 for(int i=0;i<int(terrainLightCounts.y);i++){
  int offset=i*3;
  float up=.5+.5*dot(N,terrainHemisphere[offset].xyz);
  indirect+=mix(terrainHemisphere[offset+2].rgb,terrainHemisphere[offset+1].rgb,up);
 }
 vec3 light=indirect*color*((1.-metal)*.31830989);
 for(int i=0;i<int(terrainLightCounts.x);i++){
  int offset=i*2;
  vec4 source=terrainDirections[offset];
  float exposure=source.w>.5?terrainShadow(world,N):1.;
  light+=surfaceBRDF(N,V,source.xyz,color,rough,metal)*terrainDirections[offset+1].rgb*exposure;
 }
 for(int i=0;i<int(terrainLightCounts.z);i++){
  int offset=i*4;
  vec4 source=terrainLamps[offset],emission=terrainLamps[offset+1],axis=terrainLamps[offset+2];
  vec3 ray=source.xyz-world;
  float distance=max(.00001,length(ray));
  vec3 L=ray/distance;
  float exposure=1./max(.01,pow(distance,emission.w));
  if(source.w>0.){
   float q=distance/source.w;
   float decline=max(0.,1.-q*q*q*q);
   exposure*=decline*decline;
  }
  if(axis.w>=-1.){
   float a=clamp((dot(L,axis.xyz)-axis.w)/max(.00001,terrainLamps[offset+3].x-axis.w),0.,1.);
   exposure*=a*a*(3.-2.*a);
  }
  light+=surfaceBRDF(N,V,L,color,rough,metal)*emission.rgb*exposure;
 }
 return light;
}

void main(){
 vec4 diffuseColor=vec4(terrainColor.rgb*surfaceColor,terrainColor.a);
 #include <color_fragment>
 float roughnessFactor=terrainProperties.x;
 #include <roughnessmap_fragment>
 vec3 normal=normalize(vNormal);
 #ifdef DOUBLE_SIDED
  normal*=gl_FrontFacing?1.:-1.;
 #endif
 #include <normal_fragment_maps>
 vec3 totalEmissiveRadiance=vec3(0.);
 #include <emissivemap_fragment>
 vec3 lightingNormal=inverseTransformDirection(normal,viewMatrix);
 vec3 toEye=inverseTransformDirection(vViewPosition,viewMatrix);
 vec3 dxy=max(abs(dFdx(vNormal)),abs(dFdy(vNormal)));
 roughnessFactor=clamp(max(.0525,roughnessFactor)+max(dxy.x,max(dxy.y,dxy.z)),.0525,1.);
 vec3 outgoingLight=totalEmissiveRadiance+terrainLighting(surfaceWorld,lightingNormal,toEye,diffuseColor.rgb,roughnessFactor,terrainProperties.y);
 #include <opaque_fragment>
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
}
