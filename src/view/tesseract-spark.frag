varying vec2 streak;
varying vec3 tint;
varying float node,density,halo;
void main(){
 float r=length(streak);
 if(r>1.)discard;
 float light;
 if(node>.5){
  float x=abs(streak.x),y=abs(streak.y);
  float glare=exp(-19.*r)*1.23+.082*exp(-3.9*r);
  float flare=.51*exp(-y*196.-x*5.7)+.21*exp(-x*173.-y*10.4);
  light=(glare+flare)*(1.-r);
 }else{
  float depth=mix(13.,2.8,halo);
  light=(.15+1.66*exp(-r*r*depth))*(1.-smoothstep(.68,.97,r));
 }
 gl_FragColor=vec4((tint+.18*light)*light*density,1.);
}
