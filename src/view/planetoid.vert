uniform vec3 axisX,axisY,axisZ;
uniform vec3 eye,uRight,uUp,uLook;
uniform vec2 uSize;
varying vec3 vRay,vLocal,vNormal;
varying vec2 vScreen;
void main(){
 vLocal=position;vNormal=normal;
 vec3 d=position-eye;
 vRay=axisX*d.x+axisY*d.y+axisZ*d.z;
 float z=dot(uLook,vRay);
 vScreen=vec2(dot(vRay,uRight),dot(vRay,uUp))/uSize;
 // Only these objects participate in the sky depth test. Express the
 // near plane in metres and the depth as logarithmic angular distance.
 float depth=clamp(.17+log2(max(.0000001,z))*.028,-.99,.99);
 gl_Position=vec4(vScreen,depth*z,z);
}
