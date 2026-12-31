// Fixed galactic density plate. A radial shear stretches the cloud noise
// along the same winding law that spaces the individual stellar systems.
varying vec2 coord;
uniform sampler2D randomField;
float fog(vec2 p){
 vec2 a=floor(p),b=fract(p);
 return texture2D(randomField,(a+.5+b*b*(3.-2.*b))/256.).r;
}
float turbulent(vec2 p){
 float s=.51,v=0.;
 for(int i=0;i<7;i++){
  v+=s*fog(p);
  p=mat2(1.63,1.31,-1.31,1.63)*p+vec2(4.2,-1.7);
  s*=.51;
 }
 return v;
}
float sq(float p){return p*p;}
void main(){
 vec2 p=(coord-.5)*111.;
 float r=length(p);
 float angle=atan(p.y,p.x);
 float twist=.46+3.68*log(max(.45,r/9.2))+.09*sin(r*.39);
 float arm=angle-twist;
 vec2 q=vec2(cos(arm),sin(arm))*r;
 float a=turbulent(.32*q+vec2(.17,4.0));
 float b=turbulent(.73*p+vec2(a*2.7,a*.73));
 float g=turbulent(q*1.36+p*.42+vec2(a*.66,b*1.5));
 float grain=turbulent(p*7.9+vec2(2.4*g,2.1*b));
 float phase=arm+.157*(a-.5)+.26*(b-.5)+.077*(g-.5)+.058*sin(angle*3.+r*.32);
 float h=sin(phase*2.);
 float strength=.72+.28*cos(phase*2.);
 float onset=smoothstep(5.5,12.,r);
 float edge=1.-smoothstep(42.,52.8,r+4.*(b-.5)+1.4*(g-.5));
 float band=exp(-sq(3.12*h))*onset;
 float lane=exp(-sq(8.7*sin(phase*2.-.154)))*onset;
 float spur=exp(-sq((p.x-26.-.16*p.y+.87*(a-.5))/1.3)-sq(p.y/6.8));
 float armWeight=strength*band+.48*spur;
 float wide=exp(-sq(1.35*h))*onset*strength+.15*spur;
 float structure=max(0.,2.05*a+1.66*b+.74*g+.47*grain-1.6);
 float density=(.11+.53*wide+.79*armWeight)*structure*exp(-r*.027);
 vec3 old=vec3(.98,.65,.38)*exp(-r*.094)*(.76+.31*a);
 vec3 sheen=mix(vec3(.48,.41,1.36),vec3(.48,.97,1.44),smoothstep(.2,.8,g));
 vec3 radiance=sheen*density+.45*vec3(.71,.64,.85)*armWeight*exp(-r*.022)*(.5+grain);
 float bright=pow(max(0.,1.54*g+.73*b+grain*.39-.7),3.);
 radiance+=vec3(.53,.68,1.)*armWeight*exp(-r*.026)*bright;
 float hii=smoothstep(.57,.84,.48*a+.35*b+.17*grain)*pow(g*1.62,3.);
 radiance+=vec3(1.38,.165,.49)*armWeight*hii*1.14;
 float dust=clamp(.065+.48*lane+.33*wide+.58*(.75-g)+.3*(.5-b),0.,1.);
 vec3 medium=vec3(.14,.20,.4)+.48*vec3(.63,.56,.94)*wide;
 vec3 barP=vec3(dot(p,vec2(.896,.444)),dot(p,vec2(-.444,.896)),0.);
 float bar=exp(-sq(barP.x*.112)-sq(barP.y*.36));
 #ifdef SKY_VOLUME
 // Intrinsic surface light for a sight line inside the disk. In this
 // pass the 3D integrator adds the bulge and applies dust extinction.
 vec3 source=old+.32*medium*exp(-r*.028)+radiance;
 source*=1.+.27*(grain-.58);
 gl_FragColor=vec4(sqrt(clamp(source*.68*edge,0.,1.)),dust*edge);
 #else
 vec3 c=old+.47*medium*exp(-r*.028)+radiance+bar*vec3(.86,.61,.41);
 c*=1.+.27*(grain-.58);
 c*=exp(-vec3(1.7,2.1,2.9)*dust*dust);
 gl_FragColor=vec4(clamp(c*edge,0.,1.),dust*edge);
 #endif
}
