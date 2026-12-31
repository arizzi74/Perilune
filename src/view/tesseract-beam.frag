varying vec3 world,norm;
varying vec2 tile;
varying vec4 data;
varying float atten;
uniform float time;
uniform vec3 eye;
float hash(float n){return fract(sin(n*1.8732)*328.613);}
float fine(float x){
 float f=abs(fract(x)-.5);
 float px=fwidth(x);
 return (1.-smoothstep(.06,min(.49,.13+px),f))*(1.-smoothstep(.1,.55,px));
}
void main(){
 float d=distance(eye,world);
 vec3 dir=(world-eye)/max(d,.0001);
 vec3 n=normalize(norm);
 float across=tile.y;
 float a=abs(across);
 float w=data.x,id=data.w;
 float line=tile.x/max(w,.058);
 float sweep=dot(world,vec3(.291,.163,.372));
 float phase=3.12*id+dot(world,vec3(.209,.066,.132));
 float ray=pow(max(0.,cos(phase-time*.33)),18.);
 float glow=.5+.5*cos(sweep*2.+time*.35+id*8.);
 vec3 brass=vec3(1.,.51,.19),silver=vec3(.29,.64,.98);
 vec3 light=mix(brass,silver,data.y);
 float ridge=smoothstep(.35,.47,a);
 float wire=fine(across*17.+3.9);
 float lip=fine(across*6.7+.05);
 float segment=line*.185+id;
 float band=fine(segment);
 float tooth=.67+.33*hash(floor(segment)+id);
 vec3 ref=reflect(dir,n);
 float edge=pow(1.-clamp(abs(dot(dir,n)),0.,1.),3.);
 float falloff=smoothstep(.08,1.3,d);
 float facing=.17+.83*abs(dot(n,normalize(vec3(.6,.81,-.19))));
 float glint=pow(max(0.,dot(ref,normalize(vec3(.7,.44,-.61)))),10.);
 vec3 body=(vec3(.05,.056,.072)+.17*light)*facing*tooth;
 body+=light*(edge*.12+glint*.65+(.12*wire+.16*lip)*glow);
 float stripe=smoothstep(.13,.41,a)*ridge;
 float lamp=max(stripe+.3*wire,1.-smoothstep(.015,.07+min(.1,fwidth(across)),a));
 float energy=data.z*atten;
 #ifdef HYPERCUBE
 float hot=.56+.27*glow+.44*ray;
 float sheen=1.-smoothstep(.009,.058,w);
 // Frosted cores, polished struts and a waterfall of finer fibers. Keep
 // the silhouette legible through edge-on spacetime rotations.
 vec3 glowTint=mix(light,vec3(1.,.98,.89),.16+.31*ray);
 float spark=pow(max(0.,cos(16.*id+tile.x*1.7-time*1.52)),16.);
 float baseGlow=mix(.37*lamp+.12*ridge+.06,.84,sheen);
 vec3 col=body*(1.-sheen)*(.92-band*.37);
 col+=energy*(baseGlow*(.81+hot)+.17*band)*glowTint;
 col+=energy*(.17+.65*lamp)*(.8*ray+.67*spark)*vec3(1.,.86,.68);
 col+=light*data.z*.08;
 col*=smoothstep(0.,1.,d);
 #else
 float fog=exp(-d*.027);
 float direct=exp(-distance(world,vec3(0.,.5,0.))*.067);
 float crest=smoothstep(.57,.98,glow)*.38;
 float wireBody=1.-smoothstep(.021,.116,w);
 vec3 col=body*(.18+.82*(.18+glow*.52+ray))*(1.-.44*band);
 col+=light*(.21+glow*.28+ray*.8)*energy*mix(lamp*.68+.21*lip,1.,wireBody);
 col+=vec3(.92,.74,.57)*energy*(.04+ray*crest)*mix(ridge,.9,wireBody);
 float hot=pow(.5+.5*cos(sweep*.56+id*8.+time*.22),4.);
 vec3 fiber=mix(light,vec3(1.,.96,.89),.17+.34*ray);
 // Long, separately moving incandescent sections carry the eye into
 // adjacent cells. Larger cores remain in shadow.
 col+=fiber*energy*(.32+.41*ray+hot*.85)*(wireBody+lamp*.77)*(.51+.84*crest);
 col*=.94+direct*.55;
 // Soft shadow from the central opening. Light passes between the
 // framing members, lighting the farther galleries with distance haze.
 float off=length(cross(eye,dir));
 float behind=smoothstep(1.,6.,d-length(eye));
 col*=1.-.71*behind*(1.-smoothstep(1.7,4.7,off));
 float power=pow(max(max(abs(dir.x),abs(dir.y)),abs(dir.z)),15.);
 vec3 mist=vec3(.016,.029,.046)+power*vec3(.143,.086,.05)+vec3(.155,.077,.05)*pow(max(0.,dot(dir,normalize(vec3(.68,.28,-.45)))),9.);
 col=mix(mist,col,.13+.87*fog)*(.13+.87*falloff);
 #endif
 gl_FragColor=vec4(col,1.);
}
