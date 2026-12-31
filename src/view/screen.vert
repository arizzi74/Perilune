varying vec3 vRay;
varying vec2 vScreen;
uniform vec3 uRight;
uniform vec3 uUp;
uniform vec3 uLook;
uniform vec2 uSize;
uniform vec4 uClip;
void main(){
  vec2 p=position.xy*uClip.zw+uClip.xy;
  vScreen=p;
  vRay=uLook+uRight*p.x*uSize.x+uUp*p.y*uSize.y;
  gl_Position=vec4(p,1.,1.);
}
