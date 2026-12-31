varying vec3 vNormal;
varying vec3 vViewPosition;
varying vec3 surfaceWorld;
varying vec3 surfaceColor;

void main(){
 #include <beginnormal_vertex>
 #include <begin_vertex>
 vec4 localPosition=vec4(transformed,1.);
 surfaceColor=vec3(1.);
 #ifdef USE_COLOR
  surfaceColor=color;
 #endif
 #ifdef USE_INSTANCING
  localPosition=instanceMatrix*localPosition;
  mat3 localBasis=mat3(instanceMatrix);
  vec3 scale2=vec3(dot(localBasis[0],localBasis[0]),dot(localBasis[1],localBasis[1]),dot(localBasis[2],localBasis[2]));
  objectNormal=localBasis*(objectNormal/max(scale2,vec3(.0000001)));
 #endif
 #ifdef USE_INSTANCING_COLOR
  surfaceColor*=instanceColor;
 #endif
 vec4 projectedPosition=modelViewMatrix*localPosition;
 vNormal=normalize(normalMatrix*objectNormal);
 vViewPosition=-projectedPosition.xyz;
 surfaceWorld=(modelMatrix*localPosition).xyz;
 gl_Position=projectionMatrix*projectedPosition;
}
