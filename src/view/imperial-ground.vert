varying vec3 groundPos;
varying vec3 groundNormal;
void main(){
 groundPos=position;
 groundNormal=normal;
 gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
}
