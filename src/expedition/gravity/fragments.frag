uniform vec3 sunlight;
uniform float fade;
varying vec3 tint;
varying vec3 normalView;
varying vec3 eye;
varying float glint;
void main(){
 // A dithered coverage fade keeps distant fragments depth-correct.
 if(fade<.999 && fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))>fade)discard;
 vec3 N=normalize(normalView)*(gl_FrontFacing?1.:-1.);
 vec3 V=normalize(eye),L=normalize(mat3(viewMatrix)*sunlight);
 float key=max(0.,dot(N,L)),rim=pow(1.-max(0.,dot(N,V)),3.);
 float spec=pow(max(0.,dot(N,normalize(V+L))),40.);
 vec3 rgb=tint*(vec3(.19,.235,.31)+vec3(1.09,.92,.79)*key)+vec3(.73,.83,.94)*(.5*spec+.15*rim);
 gl_FragColor=vec4(rgb+vec3(1.,.51,.18)*glint*3.,1.);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
}
