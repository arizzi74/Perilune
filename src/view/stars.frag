varying vec3 vColor;
varying float vPower;
void main(){
 vec2 d=gl_PointCoord-.5;
 float r=dot(d,d);
 float a=exp(-r*36.)+.11*exp(-r*10.);
 gl_FragColor=vec4(vColor*vPower*a,1.);
}
