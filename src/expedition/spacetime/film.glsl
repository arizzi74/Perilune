void main(){
 vec2 shape=vec2(aspect,1.)/min(1.,aspect);
 vec2 xy=(uv0*2.-1.)*shape;
 vec2 p=xy/look.z;
 vec3 rd=normalize(vec3(p,1.08));
 if(helm.w>.5){
  rd=normalize(rd+2.*cross(attitude.xyz,cross(attitude.xyz,rd)+attitude.w*rd));
 }else{
  rd.yz=rot(-look.y)*rd.yz;
  rd.xz=rot(-look.x)*rd.xz;
 }
 float px=2./max(128.,shortSide*look.z);
 bool visiting=look.w>.5;
 float u=visiting?phase:smoothstep(.045,.97,phase);
 vec3 light=journey(rd,p,u*20.,u,px);
 float veil=1.-.19*smoothstep(.25,1.66,length(uv0*2.-1.));
 light=max(vec3(0.),light)*veil;
 if(!visiting){
  bool arrived=phase>=.554;
  float fraction=arrived?1.-phase:phase;
  float proximity=length(xy)/length(shape);
  float sweep=fraction*.96-.084*proximity;
  float amount=smoothstep(.015,.228,sweep);
  vec2 outer=uv0-.5;
  float lens=sin(PI*amount);
  vec2 bent=clamp(.5+(1.-.13*lens)*outer,0.,1.);
  vec3 port;
  if(arrived)port=textureLod(destination,stUV(bent),0.).rgb;
  else port=textureLod(departure,stUV(bent),0.).rgb;
  light=mix(port,light,amount)+lens*vec3(.024,.068,.14);
 }
 light+=(hash21(floor(gl_FragCoord.xy))-.5)/369.;
 #ifdef PERILUNE_NATIVE
 gl_FragColor=vec4(clamp(light,0.,4.5),1.);
 #else
 // A gentle shoulder keeps fine detail in the brightest structures
 // on displays without the HDR film and its scatter pass.
 light=min(light,vec3(.77))+.23*(1.-exp(-max(light-.77,vec3(0.))/.23));
 gl_FragColor=vec4(clamp(light,0.,1.),1.);
 #endif
}
