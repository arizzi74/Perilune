varying vec3 chamber;
void main(){
 chamber=position;
 gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
}
