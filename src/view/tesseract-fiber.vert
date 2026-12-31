// Light leaves each node along an independent curved bundle. The distal
// ends are attached to a gallery in world space, even when W is rotated.
attribute vec4 strand;
uniform vec3 points4[16],eye;
uniform float time,gentle;
uniform vec2 frame,lens;
varying vec3 tint;
varying vec4 fiber;
void main(){
 float a=strand.x,j=strand.y,s=strand.z;
 float seed=a*13.612+s;
 float t=position.x*.5+.5, u=1.-t;
 vec3 p=points4[int(a)];
 vec3 octant=vec3(mod(a,2.)<.5?-1.:1.,sign(p.y),sign(p.z));
 float clock=time*(1.-gentle*.86);
 vec3 tip=vec3(3.9*p.x+2.35*octant.x,9.15*octant.y,9.15*octant.z);
 tip.x+=j*1.41;
 float k=mod(a,4.);
 vec3 outward=normalize(p);
 vec3 slide=normalize(vec3(p.y,-p.x,.001));
 vec3 lift=cross(outward,slide);
 vec3 A=p+.012*j*slide;
 vec3 D=tip;
 float arc=a>7.5?-1.:1.;
 vec3 B=p+outward*(1.9+.44*s)+arc*slide*.34;
 vec3 C=tip*.7+vec3(1.81*sin(a*16.1),1.77*arc*octant.y,-1.7*arc*octant.z);
 float phase=t*6.283-a*4.15-clock*.32;
 float phi=phase+.67*j+.093*seed;
 vec3 bend=slide*(cos(phi)+j*.66)+lift*(sin(phi)+j*.28);
 float tube=(.22+.12*s)*sin(t*3.141592);
 vec3 center=A*u*u*u+3.*B*u*u*t+3.*C*t*t*u+D*t*t*t+tube*bend;
 vec3 fiberAxis=(B-A)*u*u+(C-B)*2.*t*u+(D-C)*t*t;
 vec3 right=normalize(cross(eye-center,fiberAxis)+vec3(.000001));
 float z=length(eye-center);
 float px=2.*lens.y*z/frame.y;
 float r=strand.w*(.53+sin(t*3.14));
 float full=max(1.4*px,r);
 float alpha=min(1.,r/max(px,.0001));
 vec3 pos=center+right*full*position.y;
 gl_Position=projectionMatrix*viewMatrix*vec4(pos,1.);
 tint=mix(vec3(.31,.67,1.),vec3(1.,.62,.24),step(7.5,a));
 tint=mix(tint,vec3(1.,.93,.74),s*.36);
 float phase2=fract(t-arc*clock*(.08+.023*s)+seed*.133);
 float pulse=pow(max(0.,cos(phase2*6.283)),14.);
 float fade=smoothstep(.04,1.3,z)*(1.-smoothstep(.72,1.,t));
 float power=(.13+.61*pulse)*(.36+.64*strand.z)*alpha*fade;
 fiber=vec4(position.y,mix(power,power*.17,step(.02,strand.w)),t,s);
}
