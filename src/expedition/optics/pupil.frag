uniform sampler2D meter;
uniform sampler2D last;
uniform float interval;
uniform float lod;
uniform float activeExposure;
void main(){
 // Centre-weighted metering with an independent 1×1 memory per eye.
 float mid=textureLod(meter,vec2(.5),lod-2.).a;
 float wide=textureLod(meter,vec2(.5),lod).a;
 float y=(exp(mix(wide,mid,.35))-1.)/6.;
 float target=pow(clamp(.164/(.045+y),.249,3.8),.32);
 float prior=texture2D(last,vec2(.5)).r;
 float t=1.-exp(-interval*(target>prior?.69:2.08));
 float value=interval<0.?target:mix(prior,target,t);
 gl_FragColor=vec4(mix(1.,value,activeExposure),y,mid,1.);
}
