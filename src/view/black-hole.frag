// Nonrotating reference metric. sky ray lookup is parameterized by
// impact in Schwarzschild radii and swept angle in the geodesic plane.
uniform sampler2D paths;
uniform sampler2D fallCurves;
uniform float shadowAngle;
uniform float angleRows;
uniform float diskCycle;
uniform float diskRate;
uniform float jetTime;
const float critical=2.59807621135;
#ifdef PERILUNE_NATIVE
// The native table stores full-precision values on either side of the
// unstable photon orbit. Interpolate explicitly so R32Float works on
// hardware without the optional float32-filterable feature.
uniform sampler2D nativePaths;
vec3 radialBins(float tc){
 float center=critical/(critical+4.);
 float count=float(textureSize(nativePaths,0).x);
 float side=tc<center?-1.:1.;
 float x=abs(tc-center)/(side<0.?center:1.-center);
 float f=(1.+side*sqrt(x))*(.5*count)-.5;
 float lo=side<0.?0.:.5*count;
 float hi=lo+.5*count-1.;
 float g=clamp(f,lo,hi);
 return vec3(floor(g),min(hi,floor(g)+1.),fract(g));
}
float radialValue(vec3 bins,int row){
 float a=texelFetch(nativePaths,ivec2(int(bins.x),row),0).r;
 float b=texelFetch(nativePaths,ivec2(int(bins.y),row),0).r;
 return mix(a,b,bins.z);
}
float rayEscape(float tc){
 return radialValue(radialBins(tc),textureSize(nativePaths,0).y-1);
}
float inverseRadius(float tc,float phi){
 int steps=textureSize(nativePaths,0).y-2;
 float u=clamp(phi/(3.*PI),0.,1.)*float(steps);
 vec3 bins=radialBins(tc);
 return mix(radialValue(bins,int(u)),radialValue(bins,min(steps,int(u)+1)),fract(u));
}
#else
float rayEscape(float tc){
 return textureLod(paths,vec2(tc,(angleRows+.5)/(angleRows+1.)),0.).x+
        textureLod(paths,vec2(tc,(angleRows-.5)/(angleRows+1.)),0.).x;
}
float inverseRadius(float tc,float phi){
 return textureLod(paths,vec2(tc,(.5+phi*(angleRows-1.)/(4.*PI))/(angleRows+1.)),0.).x;
}
#endif
// Differential winding of concentric, noisy rings. The innermost stable
// circular orbit is at 3 R_s in this model. Disk color is a false-color
// exposure of the hot gas. Cooling, beaming and gravitational redshift
// change the spectrum across the image.
vec4 annulus(float inv,vec3 n,float L,float E,float exposure){
 if(inv<=.00001||inv>.336)return vec4(0.);
 float r=1./inv;
 #if REGION == 4
 const float edge=41.;
 #else
 const float edge=80.;
 #endif
 if(r>edge)return vec4(0.);
 float fall=(1.-smoothstep(edge*.43,edge,r))*smoothstep(2.995,3.37,r);
 float angle=atan(n.z,n.x);
 float cycle=diskCycle;
 // Split local phases into neighboring layers to limit shear at late times.
 float omega=pow(inv*3.,1.5);
 float track=cycle*.091;
 float age=fract(track),other=fract(track+.5);
 float radial=log(r);
 float k=radial*6.37+sin(angle*3.+radial*8.)*.082;
 vec2 a=vec2(angle+age*10.99*omega+radial*.79,k);
 vec2 z=vec2(angle+other*10.99*omega+radial*.79,k);
 vec2 seed=vec2(cos(angle),sin(angle));
 float vortex=fbm(seed*2.7+radial*3.4+sin(cycle*.21));
 a.y+=.31*vortex;z.y+=.31*vortex;
 vec2 ta=vec2(sin(a.x),cos(a.x)),tz=vec2(sin(z.x),cos(z.x));
 float weight=smoothstep(0.,1.,abs(2.*age-1.));
 float shape=mix(fbm(ta*4.+vec2(1.,a.y*2.8)),fbm(tz*4.+vec2(1.,z.y*2.8)),weight);
 float ripple=fbm(44.*seed+vec2(radial*33.,68.*k+shape*2.6+1.6*vortex));
 float threads=fbm(mix(ta,tz,weight)*18.+vec2(1.,k*18.+6.*shape+1.8*vortex));
 float thin=sin(k*16.+3.6*threads+vortex*5.)*.5+.5;
 float gasVolume=sat(.18+.90*shape+.37*(threads-.48)+.22*(ripple-.51)+.06*thin);
 #if REGION == 2
 // At the start of the plunge the innermost gas can turn over many
 // times between displayed frames. Resolve the persistent rings there.
 float blur=max(quiet,smoothstep(3.,12.,omega*diskRate));
 float bands=fbm(vec2(k*10.,2.*cos(angle)+radial*.27));
 gasVolume=mix(gasVolume,.39+.49*bands,blur);
 ripple=mix(ripple,bands,blur);
 #elif REGION == 4
 // At orbital time-lapse speeds, fine threads travel through several
 // resolution elements per frame. Average those first, preserving the
 // slower differential motion in the broad rings. Rates here are rad/s
 // at the displayed radius, not elapsed time or the frame count.
 float rate=omega*diskRate;
 float fine=max(quiet,smoothstep(.22,1.56,rate));
 if(fine>0.){
  float bands=fbm(vec2(k*10.,2.*cos(angle)+radial*.27));
  float broad=max(quiet,smoothstep(1.05,4.85,rate));
  gasVolume=mix(gasVolume,mix(.16+.93*shape,.39+.49*bands,broad),fine);
  ripple=mix(ripple,bands,fine);
  threads=mix(threads,bands,fine);
 }
 #endif
 float m=smoothstep(.04,1.,gasVolume);
 // Frequency at the observer divided by that measured by a circular
 // emitter. E and L use the photon frequency at the eye as their unit.
 float g=sqrt(max(.0,1.-1.5*inv))/max(.000001,E+L*sqrt(.5*inv*inv*inv));
 float source=pow(inv*4.,3.)*max(0.,1.-sqrt(inv*3.))/.134;
 float bolometric=source*pow(g,3.)*fall;
 float intensity=pow(max(0.,bolometric),.49)*(.27+1.16*m*m+.18*ripple);
 float temp=pow(max(0.,source),.25)*g/(1.+.62*exposure);
 #if REGION == 4
 // Track overdense arcs on distinct circular paths so the projected
 // orbital motion is legible even as the lens follows the hole.
 float arm=angle+.628*cycle+1.2*log(r/4.09);
 float filament=angle+.289*cycle-1.6+2.55*log(r/6.86);
 // At very high rates retain the azimuthal mean of each arc.
 float spot=exp(-sq((r-4.09)/.51))*mix(exp(-7.2*(1.-cos(arm))),.1515,max(quiet,smoothstep(6.,19.,.628*diskRate)));
 spot+=1.36*exp(-sq((r-6.86)/.84))*mix(exp(-11.*(1.-cos(filament))),.1217,max(quiet,smoothstep(6.,19.,.289*diskRate)));
 intensity*=.93+spot*(.99+.65*threads);
 temp*=1.+.139*spot;
 vec3 cold=vec3(.24,.091,.282),warm=vec3(.91,.53,.49),hot=vec3(.98,1.49,1.87);
 float emit=1.29;
 #else
 vec3 cold=vec3(.56,.078,.018),warm=vec3(1.49,.62,.18),hot=vec3(1.98,1.78,1.24);
 float emit=1.16;
 #endif
 vec3 col=mix(cold,warm,smoothstep(.09,.64,temp));
 col=mix(col,hot,smoothstep(.57,1.29,temp));
 col=mix(col,hot+vec3(.06,.32,.72),smoothstep(1.15,1.8,temp));
 col*=intensity*emit;
 float opacity=fall*sat(.28+1.3*m)*(1.-smoothstep(edge*.16,edge*.67,r)*.61);
 return vec4(col,opacity);
}
vec3 jet(vec3 relative,vec3 O,vec3 side,float rEye){
 // Closest approach of this viewing ray to the two polar outflows.
 float c=dot(relative,spin),s=max(.002,1.-c*c);
 float t=rEye*(dot(O,spin)*c-dot(O,relative))/s;
 if(t<=0.)return vec3(0.);
 vec3 loc=O*rEye+t*relative;
 float h=dot(spin,loc),z=abs(h);
 vec3 perp=loc-spin*h;
 float x=dot(perp,side);
 float R=length(perp);
 float phase=z*.69-jetTime*.61;
 float w=.49+pow(z,.76)*.106;
 float r=R/w;
 float rise=smoothstep(2.9,5.1,z);
 float wave=sin(phase)*.12+cos(.32*phase+x*.48)*.14;
 #if REGION == 4
 // jetTime uses c/Rs while diskRate uses c/(sqrt(54) Rs).
 float rate=diskRate*7.348469*.61;
 float broad=max(quiet,smoothstep(8.,34.,rate));
 wave*=1.-broad;
 #endif
 float spine=exp(-6.*r*r);
 float rim=exp(-sq((r-.7-wave)*5.));
 float thread=fbm(vec2(x/w*4.4,phase*.41+wave*1.6));
 #if REGION == 4
 thread=mix(thread,.50,max(quiet,smoothstep(1.6,10.,rate)));
 #endif
 float knots=smoothstep(.09,.99,.43*thread+.51*(.5+.5*sin(phase*.85+x*1.5+thread*4.)));
 #if REGION == 4
 knots=mix(knots,.41,broad);
 #endif
 float sheet=exp(-r*r*1.34);
 float power=rise*(.42+.58*thread)*(h<0.?.28:1.)*pow(1.+z*.034,-1.15);
 vec3 col=vec3(.45,.94,1.74)*spine*2.66+vec3(.10,.31,.89)*rim*.91;
 col+=vec3(.28,.65,1.38)*sheet*(.61+knots*2.);
 col+=vec3(.14,.28,.61)*exp(-r*r*.143)*(.27+thread);
 return col*power;
}
// Free-fall lookup is indexed by the observer's true polar angle and
// has extra samples at the shadow edge (inverse of fallAngle in TS).
vec2 fallCone(float a){
 float x=a/shadowAngle;
 float tc=x<1.?.25*(1.-sqrt(max(0.,1.-x))):
  .25+.75*sqrt(max(0.,log(max(1.,x))/log(PI/shadowAngle)));
 vec4 packedAngles=textureLod(fallCurves,vec2(tc,.5),0.);
 return packedAngles.xz+packedAngles.yw;
}
float fallInverse(vec2 cone,float phi,float impact){
 float sweep=min(cone.x+phi,cone.y-phi);
 if(sweep<0.||sweep>2.5)return -1.;
 float scaled=sweep*sqrt(1.+impact*impact)/max(1.e-10,impact);
 if(scaled>2.5)return -1.;
 vec2 s=vec2(textureSize(paths,0));
 vec2 coord=vec2(impact/(impact+3.),scaled/2.5);
 return textureLod(paths,(.5+(s-1.)*coord)/s,0.).x;
}
#if REGION == 5
// GARGANTUA
#else
vec3 blackHole(vec3 ray){
 vec3 o=-starOne.xyz;
 float uo=starOne.w;
 float aim=dot(ray,-o);
 vec3 tangent=ray+o*aim;
 float theta=length(tangent);
 vec3 perpendicular=tangent/max(.000000001,theta);
 bool falling=shadowAngle>0.;
 float angle=atan(theta,aim);
 float energy=falling?1.-sqrt(uo)*aim:sqrt(max(.001,1.-uo));
 float angularMomentum=theta/uo;
 float impact=angularMomentum/max(1.e-7,energy);
 float b=falling?angle*critical/shadowAngle:impact;
 bool front=aim>0.;
 float tc=b/(4.+b);
 vec2 cone=falling?fallCone(angle):vec2(0.);
 float escaped=falling?cone.y:rayEscape(tc);
 bool capture=falling?angle<shadowAngle:front&&b<critical;
 float exitAngle=escaped<0.?0.:escaped;
 vec3 backgroundRay=o*cos(exitAngle)+perpendicular*sin(exitAngle);
 if(!falling){
  if(!front||b>650.)backgroundRay=ray;
  else if(b>250.)backgroundRay=normalize(mix(backgroundRay,ray,smoothstep(250.,650.,b)));
 }
 vec3 outLight=sky(backgroundRay);
 #if REGION == 2
 if(starTwo.w>0.){
   if(dot(backgroundRay,starTwo.xyz)>0.&&length(cross(backgroundRay,starTwo.xyz))<starTwo.w)outLight=vec3(0.);
   outLight+=star(backgroundRay,starTwo,vec3(.416,.735,1.37),.88);
 }
 #else
 vec2 galaxy=vec2(dot(backgroundRay,ortho(spin)),dot(backgroundRay,spin));
 float stream=fbm(galaxy*6.+1.9*fbm(galaxy*3.5));
 outLight+=vec3(.057,.092,.183)*stream*stream;
 #endif
 if(falling){
  // Rain-frame aberration and a false-color exposure of frequency
  // shifts. Behind the observer, the exterior sky remains visible.
  float g=1./max(.0001,energy);
  vec3 red=vec3(1.34,.62,.34),blue=vec3(.56,.92,1.38);
  vec3 tint=mix(red,vec3(1.),smoothstep(.17,1.,g));
  outLight*=mix(tint,blue,smoothstep(1.,2.8,g))*clamp(pow(g,1.22),.125,8.);
 }
 if(capture)outLight=vec3(.0005,.001,.002);
 if(!falling&&(!front||b>200.))return outLight;
 float y=dot(o,spin);
 float z=dot(perpendicular,spin);
 float start=mod(atan(-y,z+1.e-10)+PI,PI);
 float angularSign=dot(spin,cross(o,perpendicular));
 float line=b*angularSign;
 // Each subsequent intersection is half a turn around the hole. Composite
 // from back to front so a near arm correctly obscures the returning image.
 float depth=0.;
 float width=max(.00001,fwidth(b));
 float gain=falling?1./(1.+3.35*sqrt(uo)+2.4*uo*sqrt(uo)):1.;
 for(int i=2;i>=0;i--){
  float phi=start+float(i)*PI;
  float u=falling?fallInverse(cone,phi,impact):inverseRadius(tc,phi);
  if(u>.0001&&u<.336){
   vec3 surface=o*cos(phi)+perpendicular*sin(phi);
   vec4 layer=annulus(u,surface,angularMomentum*angularSign,energy,falling?uo:0.);
   if(falling){
    layer.rgb*=gain;
    float peak=max(layer.r,max(layer.g,layer.b));
    layer.rgb/=1.+.51*max(0.,peak-.89);
    // Let the unresolved photon ring absorb the higher-order images
    // if they have become narrower than a pixel.
    if(i>0||uo>.334)layer.a*=smoothstep(.0,1.32*width,b-critical);
   }
   outLight=mix(outLight,layer.rgb,layer.a);
   depth=max(layer.a,depth);
  }
 }
 float horizonSize=max(falling?.002:.014,width);
 float limb=abs(b-critical);
 float ring=exp(-limb/max(falling?.011:.024,horizonSize*.82));
 float caustic=exp(-limb*6.);
 float beam=sat(.52-line*.133);
 vec3 side=normalize(cross(spin,o)+vec3(.0000001));
 float rScreen=dot(ray,spin)*(aim/uo)+dot(o,spin)/uo;
 float gap=abs(rScreen);
 float halo=exp(-gap*1.35-b*.077)*smoothstep(1.77,3.9,b);
 if(falling)halo*=1.-smoothstep(.13,.41,uo);
 #if REGION == 4
 vec3 color=vec3(.96,.75,.49);
 vec3 polar=jet(ray,o,side,1./uo);
 float visibleJet=falling?1.-smoothstep(.15,.43,uo):1.;
 outLight+=polar*(1.-.77*depth)*smoothstep(2.2,3.55,b)*visibleJet;
 outLight+=vec3(.39,.55,1.)*exp(-abs(dot(perpendicular,side))*4.-b*.054)*smoothstep(2.8,5.8,b)*.21*visibleJet;
 #else
 vec3 color=vec3(1.,.51,.19);
 #endif
 float glow=(.37+beam*.85);
 if(falling){
  // Near the center an increasing fraction of the incoming flux lies
  // in one thin, highly blueshifted ring. Approximate the optical PSF
  // of these unresolved images without flashing at the horizon.
  float inner=smoothstep(.15,2.1,uo);
  vec3 fringe=mix(vec3(.39,.75,1.53),vec3(.69,1.23,1.94),beam);
  color=mix(color,fringe,inner);
  float skirt=exp(-limb*15.)+.22*exp(-limb*4.85);
  float flare=inner*(.34+.5*smoothstep(1.9,22.,uo));
  outLight+=fringe*glow*flare*(ring+.42*skirt);
 }
 outLight+=color*glow*(.54*ring+.088*caustic+.36*halo);
 outLight+=color*.15*exp(-b*.127)*glow*smoothstep(1.76,3.15,b)*(falling?1.-smoothstep(.25,1.1,uo):1.);
 return outLight;
}
#endif
