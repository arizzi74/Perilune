varying vec2 uv0;
uniform sampler2D departure;
uniform sampler2D destination;
uniform vec3 bearing;
uniform vec3 across;
uniform vec3 above;
uniform vec4 observer;
// The two cameras share an off-axis projection. The only surface
// separating them is the disk at the liner's equator. Its edge lies
// *inside* the solid rim and the physical vault occludes both views.
void main(){
 vec2 plane=uv0*2.-1.;
 vec3 ray=bearing+across*plane.x+above*plane.y;
 vec3 eye=observer.xyz;
 float d=ray.z;
 vec2 projected=eye.xy*d-eye.z*ray.xy;
 bool portal=d*eye.z<=0.&&dot(projected,projected)<d*d;
 // The pilot crosses before the chase camera. Swap the labels when the
 // eye is still on the opposite side to keep every outgoing ray fixed.
 if(observer.w<0.)portal=!portal;
 vec2 q=uv0;
 #ifdef PERILUNE_NATIVE
 q.y=1.-q.y;
 #endif
 vec3 nearSky=textureLod(departure,q,0.).rgb;
 vec3 farSky=textureLod(destination,q,0.).rgb;
 gl_FragColor=vec4(portal?farSky:nearSky,1.);
}
