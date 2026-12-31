varying vec2 coord;
uniform sampler2D deep;
uniform sampler2D hull;
uniform vec2 pixel;
vec4 tap(vec2 p){
 vec4 shell=texture2D(hull,p);
 vec3 farField=clamp(texture2D(deep,p).rgb,0.,18.);
 vec3 sky=farField*(.035+farField*(.67+.295*min(farField,1.)));
 vec3 radiance=min(sky*(1.-clamp(shell.a,0.,1.))+max(vec3(0.),shell.rgb),30.);
 float y=dot(radiance,vec3(.2126,.7152,.0722));
 // Soft highlight threshold. Log-average the metering channel separately
 // from the RGB point-spread pyramid, so the sun cannot black out the view.
 float peak=max(radiance.r,max(radiance.g,radiance.b));
 vec3 scatter=radiance*smoothstep(.70,1.72,peak);
 return vec4(scatter,log(1.+6.*y));
}
void main(){
 vec2 d=pixel*.87;
 gl_FragColor=.25*(tap(coord+d)+tap(coord-d)+tap(coord+vec2(-d.x,d.y))+tap(coord+vec2(d.x,-d.y)));
}
