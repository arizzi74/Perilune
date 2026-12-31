attribute vec4 datum;
uniform float time,gentle;
uniform vec3 points4[16],eye;
uniform vec2 frame,lens;
varying vec2 streak;
varying vec3 tint;
varying float node,density,halo;
void main(){
 node=step(.5,datum.w);
 float id=abs(datum.w);
 streak=position.xy;
 vec3 p;
 if(node>.5){
  p=points4[int(id-1.)];
  p+=.087*normalize(eye-p);
  tint=id>8.?vec3(1.,.57,.21):vec3(.35,.76,1.);
 }else{
  p=datum.xyz;
  p+=vec3(cos(time*.24+id*233.),sin(time*.17+id*235.),cos(time*.28+id*76.))*.17;
  tint=mix(vec3(1.,.71,.42),vec3(.41,.72,1.),smoothstep(.72,.79,fract(id*86.91)));
 }
 vec4 view=viewMatrix*vec4(p,1.);
 float depth=max(.02,-view.z);
 float perpx=2.*lens.y*depth/frame.y;
 float shard=.002+.012*pow(id,6.);
 float size;
 if(node>.5){
  size=.74+.135*sin(id*74.+time*.96);
  halo=1.;
  density=1.;
 }else{
  float coc=smoothstep(.72,2.,abs(log(max(.01,depth/length(eye)))));
  halo=coc;
  size=max(1.9*perpx,shard*(1.+coc*9.));
  density=(.28+.46*pow(max(0.,cos(id*158.-time*.6)),4.))*(1.-.75*coc);
  density*=smoothstep(.2,1.3,depth)*(1.-smoothstep(15.,41.,depth));
  density*=min(1.,shard*2.7/max(.0001,perpx));
 }
 vec2 offset=position.xy*size;
 if(node<.5){
  vec2 v=view.xy/max(.001,length(view.xy));
  float travel=(1.-gentle)*(1.-smoothstep(-.2,4.1,time));
  offset+=v*dot(position.xy,v)*travel*min(length(view.xy)*.13,.124);
 }
 view.xy+=offset;
 gl_Position=projectionMatrix*view;
}
