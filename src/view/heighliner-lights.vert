varying vec2 localUV;
varying float axial;
void main(){
 localUV=uv;
 axial=position.z;
 gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
}
