varying vec2 coord;
uniform sampler2D picture,noiseTable;
uniform vec2 frame,lens;
uniform float time,progress,gentle;
vec2 plate(vec2 p){
#ifdef PERILUNE_NATIVE
 return vec2(p.x,1.-p.y);
#else
 return p;
#endif
}
vec3 glow(vec2 p,float level){
 vec2 h=exp2(level-.65)/frame;
 p=plate(p);
 vec3 color=textureLod(picture,p+h*vec2(.73,.73),level).rgb;
 color+=textureLod(picture,p+h*vec2(-.73,.73),level).rgb;
 color+=textureLod(picture,p+h*vec2(.73,-.73),level).rgb;
 color+=textureLod(picture,p+h*vec2(-.73,-.73),level).rgb;
 return color*.25;
}
void main(){
 vec2 p=coord*2.-1.;
 float r2=dot(p,p);
 float r=length(p*lens);
 vec2 shift=(.26+.73*r2+.72*(1.-progress))*p/frame;
 vec3 c=texture2D(picture,plate(coord)).rgb;
 c.r=mix(c.r,texture2D(picture,plate(coord+shift)).r,.67);
 c.b=mix(c.b,texture2D(picture,plate(coord-shift)).b,.67);
 float mip=clamp(log2(frame.y/680.),-1.,1.);
 vec3 close=glow(coord,2.1+mip);
 vec3 middle=glow(coord,4.3+mip);
 vec3 far=glow(coord,6.25+mip);
 vec3 bloom=max(vec3(0.),close-.115)*.39+max(vec3(0.),middle-.075)*.36+far*.22;
 // The infall is absorbed by the center rather than a full-screen flash.
 float entry=1.-smoothstep(-.7,3.8,time);
 vec3 beacon=vec3(1.,.72,.41)*(.021/(.016+r*r*8.))+
 vec3(.51,.68,.94)*.21*exp(-abs(p.y)*165.-abs(p.x)*2.8);
 c+=bloom*1.15+beacon*(entry*(1.-gentle*.65));
 c=max(vec3(0.),(c-.017)*vec3(1.1,1.08,1.07));
 c*=1.-.32*smoothstep(.17,1.94,r2);
 c+=vec3(.004,.006,.009);
 c+=.013*(texture2D(noiseTable,gl_FragCoord.xy/256.).r-.5);
 c=1.-exp(-1.22*c*(1.+c*.46));
 float alpha=smoothstep(.0,.76,progress-.21*clamp(r*1.3,0.,1.));
 gl_FragColor=vec4(c,alpha);
}
