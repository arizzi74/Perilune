varying vec3 tint;
varying vec4 fiber;
void main(){
 float x=abs(fiber.x);
 float profile=exp(-6.5*x*x);
 gl_FragColor=vec4(tint,profile*fiber.y);
}
