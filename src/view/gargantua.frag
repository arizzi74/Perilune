// The outer critical curve follows the distant-observer Kerr shadow.
// Remap impact near that curve to reuse the spherical light-path tables.
// The mapping approximates light deflection near that curve.
uniform sampler2D kerrTable;
uniform float shadowShift;
uniform sampler2D outerRays;
float lensImpact(float impact,float cosAzimuth,float sine){
 vec2 uv=vec2(.5+.5*clamp(cosAzimuth,-1.,1.),sine);
 vec2 s=vec2(textureSize(kerrTable,0));
 float boundary=textureLod(kerrTable,(.5+(s-1.)*uv)/s,0.).x;
 float influence=smoothstep(0.,boundary,impact)*(1.-smoothstep(boundary,boundary+8.,impact));
 return impact+(critical-boundary)*influence;
}

// From Miller or Mann, the disk reaches behind the camera. Trace outward
// rays too. Integrate b du / sqrt(1-b²u²(1-u)) on [0, uo]. In t=1−u/uo,
// the radicand starts at c²+k t. Using w=sqrt(c²+k t) keeps the integrand
// smooth at the tangent ray c=0. Five-point Gauss–Legendre on [0,1].
float outwardAngle(float aim,float uo){
 float c=max(.0,-aim);
 float p2=(1.-c*c)/(1.-uo);
 float k=p2*(2.-3.*uo);
 float top=sqrt(c*c+k),sum=0.;
 const float x[5]=float[5](.04691008,.230765345,.5,.769234655,.95308992);
 const float weight[5]=float[5](.11846344,.239314335,.284444445,.239314335,.11846344);
 for(int i=0;i<5;i++){
  float w=mix(c,top,x[i]);
  float t=x[i]*(w+c)/(top+c);
  sum+=weight[i]*w*inversesqrt(w*w+p2*t*t*(3.*uo-1.-uo*t));
 }
 // Continue at the tangent's slope for the few pixels where the
 // finite-distance inbound lookup undersamples the radial turn.
 return 2.*sqrt(p2)*sum/(top+c)+max(0.,aim)*2.*sqrt(1.-uo)/(2.-3.*uo);
}
float outwardRadius(float sweep,float impact){
 if(sweep<0.||sweep>2.5)return -1.;
 float scaled=sweep*sqrt(1.+impact*impact)/max(1.e-10,impact);
 if(scaled>2.5)return -1.;
 vec2 s=vec2(textureSize(outerRays,0));
 vec2 coord=vec2(impact/(impact+3.),scaled/2.5);
 return textureLod(outerRays,(.5+(s-1.)*coord)/s,0.).x;
}

// Restrained filmic exposure. Cooler and receding material is ember red,
// the hot inner flow ranges from honey to a blue-tinted ivory.
vec3 amber(float heat){
 vec3 c=mix(vec3(.54,.129,.036),vec3(1.,.55,.18),smoothstep(.10,.74,heat));
 c=mix(c,vec3(1.09,.935,.683),smoothstep(.64,1.18,heat));
 return mix(c,vec3(.99,1.,1.05),smoothstep(1.18,1.9,heat));
}
// Integrate fine strands over their pixel footprint. Rays close to a
// caustic cover much more plasma than a pixel in the foreground arm.
float strand(vec2 p,float footprint){
 return textureLod(gas,(p+.5)/256.,clamp(log2(max(.01,footprint)),0.,6.)).r;
}
float billow(vec2 p,float footprint){
 mat2 rotator=mat2(1.63,-1.31,1.31,1.63);
 float n=.54*strand(p,footprint);p=rotator*p;
 n+=.27*strand(p,footprint*2.08);p=rotator*p;
 n+=.13*strand(p,footprint*4.34);
 return n+.06*strand(rotator*p,footprint*9.);
}
vec4 gilt(float u,vec3 n,float L,float E,float plunge,float scale,float phi){
 float r=1./u;
 float edge=smoothstep(3.,3.18,r)*(1.-smoothstep(13.,26.,r));
 float lr=log(r/3.);
 float az=atan(n.z,n.x);
 // Prograde circular pattern speed dφ/dt = c³/GM / ((r/M)^1.5+a*).
 // The radiating annulus ends at the spherical table's 3 Rₛ cutoff.
 float speed=14.69693846/(pow(2.*r,1.5)+1.);
 float blur=max(quiet,smoothstep(2.,11.,diskRate*speed));
 // Smoothly exchange patches with a half-period overlap to prevent
 // unbounded shear after a time-lapse or a long coast.
 // Approximate retardation across the disk with its line-of-sight
 // depth. Higher images also travel around the photon sphere.
 float lag=(r*cos(phi)-critical*max(0.,phi-PI))/sqrt(54.);
 float cycle=diskCycle+lag;
 float h=cycle*.098,life=fract(h),alt=fract(h+.5);
 float w=smoothstep(0.,1.,abs(life*2.-1.));
 vec2 a=vec2(cos(az+life*10.20408*speed),sin(az+life*10.20408*speed));
 vec2 b=vec2(cos(az+alt*10.20408*speed),sin(az+alt*10.20408*speed));
 vec2 p=mix(a,b,w);
 float whirl=sin(az*2.+lr*6.2+cycle*.35)*.24;
 float broad=billow(n.xz*5.6+vec2(lr*4.,lr*7.+whirl),scale*5.);
 float k=lr*10.9+whirl+.39*broad;
 float low=mix(billow(a*6.2+vec2(k*1.35,k*.72),scale*11.),
               billow(b*6.2+vec2(k*1.35,k*.72),scale*11.),w);
 float mid=billow(p*11.6+vec2(k*1.73,k*4.31+low*1.69),scale*37.);
 float fine=billow(p*26.+vec2(k*5.7,k*15.+mid*2.7),scale*120.);
 float ring=strand(vec2(lr*103.,n.z*1.61+mid*1.4),scale*87.);
 // Clumps on two nearby streamlines break up the very small range of
 // azimuth sampled by the Einstein arcs at a grazing inclination.
 float orbit=az+cycle*.331;
 vec2 drift=vec2(cos(orbit),sin(orbit));
 float cloud=billow(drift*72.+vec2(k*1.11,k*2.54+mid*1.4),scale*21.);
 float veil=billow(n.xz*113.+vec2(k*1.63+cycle*.49,k*6.32+cloud*3.),scale*51.);
 float clumps=mix((.71*cloud+.29*veil)-.5,.0,blur);
 float grain=.45*low+.29*mid+.16*fine+.10*ring;
 float structure=.55+.89*grain+.19*ring;
 float arms=pow(.5+.5*cos(k*4.9+3.9*mid+1.49*low),4.);
 float striae=pow(.5+.5*cos(k*13.8+4.4*fine+2.3*mid),3.);
 arms=mix(arms,.2734,smoothstep(.019,.065,scale));
 striae=mix(striae,.3125,smoothstep(.005,.024,scale));
 float density=sat((grain-.31)*2.17+.28*arms+.19*striae+.41*clumps);
 float sector=az+cycle*.414+1.52*lr;
 float knot=smoothstep(.83,1.,cos(sector))*exp(-sq((r-5.3)*.84));
 float filament=smoothstep(.64,1.,sin(az+cycle*.253-2.6*lr))*exp(-sq((r-7.5)*.49));
 density*=1.+.95*knot+.56*filament;
 density=mix(density,.46+.37*ring,blur);
 // Frequency shift and cooling are evaluated on the reference geodesic.
 float g=sqrt(max(.0,1.-1.5*u))/max(.000001,E+L*sqrt(.5*u*u*u));
 float source=pow(3.*u,3.)*max(0.,1.-sqrt(3.*u))/.05665;
 float heat=pow(source,.25)*g/(1.+.62*plunge);
 float flux=pow(source,.44)*pow(g,1.19)*(.35+1.42*density*density+.31*broad);
 float color=.61+.376*density+.35*broad+.49*clumps;
 vec3 light=amber(heat*color)*min(4.8,flux*structure*exp2(clumps*1.61));
 vec3 vapor=vec3(.195,.109,.068)*(.35+.85*broad)*sqrt(max(0.,source*g));
 light+=vapor;
 float alpha=edge*sat(.52+.92*density)*(1.-.53*smoothstep(8.,23.,r));
 return vec4(light,alpha);
}
// CAUSTICS
vec3 blackHole(vec3 ray){
 vec3 o=-starOne.xyz;
 float uo=starOne.w;
 float aim=dot(ray,-o);
 vec3 tangent=ray+o*aim;
 float theta=length(tangent);
 vec3 perp=tangent/max(1.e-9,theta);
 bool falling=shadowAngle>0.;
 float angle=atan(theta,aim);
 float energy=falling?1.-sqrt(uo)*aim:sqrt(max(.001,1.-uo));
 float angularMomentum=theta/uo;
 float impact=angularMomentum/max(1.e-7,energy);
 float y=dot(o,spin);
 vec3 side=cross(spin,o);
 float sine=length(side);
 float signL=dot(side,perp);
 float b=angle*critical/max(.000001,shadowAngle);
 if(!falling){
  // Translate only the central optical field. Far from the shadow the
  // original geodesic direction remains unchanged.
  vec3 local=perp*impact-side*(shadowShift*(1.-smoothstep(4.,15.,impact))*smoothstep(.26,.75,aim));
  float radius=length(local);
  perp=local/max(1.e-9,radius);
  b=lensImpact(radius,dot(side,perp)/max(.000001,sine),sine);
 }
 float z=dot(perp,spin);
 float width=max(.00001,fwidth(b));
 float tc=b/(4.+b);
 vec2 cone=falling?fallCone(angle):vec2(0.);
 float escaped=falling?cone.y:rayEscape(tc);
 bool capture=falling?angle<shadowAngle:aim>0.&&b<critical;
 float exitAngle=max(0.,escaped);
 float inlet=falling?1.:smoothstep(.065,.19,aim);
 if(inlet<1.)exitAngle=mix(outwardAngle(aim,uo),exitAngle,inlet);
 vec3 back=o*cos(exitAngle)+perp*sin(exitAngle);
 vec3 light=sky(back);
 if(falling){
  float g=1./max(.0001,energy);
  vec3 tone=mix(vec3(1.2,.41,.13),vec3(1.),smoothstep(.1,1.,g));
  light*=mix(tone,vec3(.62,.85,1.6),smoothstep(1.,2.8,g))*clamp(pow(g,1.22),.125,8.);
 }
 if(capture)light=vec3(.0005,.0006,.001);
 float observer=falling?uo:0.;
 float gain=1./(1.+3.35*sqrt(observer)+2.4*observer*sqrt(observer));
 float start=mod(atan(-y,z+1.e-10)+PI,PI);
 float facing=sat(.53-.38*signL*smoothstep(.04,1.81,impact));
 float limb=abs(b-critical);
 float ring=.73*exp(-max(0.,limb-.27*width)/max(.014,width*.53))
           +.27*exp(-limb/max(.047,width*.85));
 float flash=exp(-limb*6.);
 // Higher-order paths form an unresolved narrow critical ring. The
 // nearest arm of the disk can occult both this ring and the far arm.
 vec3 gold=amber(.33+1.22*facing);
 float visible=falling?1.:smoothstep(.17,.61,aim);
 light+=gold*(1.16*ring+.19*flash)*(.68+.74*facing)*visible;
 float innerOrbit=falling?0.:smoothstep(.052,.185,uo);
 float exposure=falling?1.:(1.-.49*innerOrbit)*(1.-.22*smoothstep(.35,.91,abs(y)));
 for(int i=2;i>=0;i--){
  float phi=start+float(i)*PI;
  float u=falling?fallInverse(cone,phi,impact):inverseRadius(tc,phi);
  if(inlet<1.)u=mix(outwardRadius(exitAngle-phi,impact),u,inlet);
  vec3 surface=o*cos(phi)+perp*sin(phi);
  float footprint=fwidth(u)/max(.038,u)+length(fwidth(surface))*.21;
  if(u>1./26.&&u<1./3.){
   vec4 layer=gilt(u,surface,angularMomentum*signL,energy,observer,footprint,phi);
   if(i>0)layer.a*=smoothstep(.27*width,1.66*width,limb);
   if(falling){
    layer.rgb*=gain;
    float peak=max(layer.r,max(layer.g,layer.b));
    layer.rgb/=1.+.51*max(0.,peak-.89);
    if(i>0||uo>.334)layer.a*=smoothstep(.0,1.32*width,b-critical);
   }
   if(i==0)layer.a*=smoothstep(.0,.022,phi);
   layer.rgb*=exposure;
   // Preserve the texture of the hot approaching arm on Miller's sky.
   float high=max(layer.r,max(layer.g,layer.b));
   layer.rgb/=1.+.47*innerOrbit*max(0.,high-.58);
   light=mix(light,layer.rgb,layer.a);
  }
 }
 float edgeFade=(falling?1.-smoothstep(.12,.42,uo):1.)*smoothstep(.24,.91,sine)*visible;
 float ordinate=(dot(ray,spin)*aim+y)/uo;
 float gap=abs(ordinate);
 // Finite optical thickness keeps the near arm visible to observers
 // looking along the equatorial plane.
 float grazing=(1.-smoothstep(.0,.032,abs(y)))*edgeFade;
 float atmosphere=exp(-gap*1.56-b*.072)*edgeFade;
 float strandGas=billow(vec2(dot(ray,side)/uo,ordinate*23.),width);
 float belt=exp(-gap*(9.+5.*strandGas)-b*.073)*grazing*(.5+1.12*strandGas);
 float lobe=(.48+facing*.94);
 light+=gold*((.42*ring+.066*flash)*visible+.22*atmosphere+1.27*belt)*lobe;
 float haze=exp(-gap*.854-b*.077)*(.51+.84*strandGas);
 light+=vec3(.139,.086,.049)*haze*lobe*edgeFade;
 light+=vec3(.95,.62,.27)*.11*exp(-b*.127)*smoothstep(2.,3.1,b)*lobe*edgeFade;
 if(falling){
  float inner=smoothstep(.15,2.1,uo);
  vec3 fringe=mix(vec3(.44,.62,1.64),vec3(.85,1.23,1.86),facing);
  float skirt=exp(-limb*15.)+.22*exp(-limb*4.85);
  light+=fringe*inner*(.34+.5*smoothstep(1.9,22.,uo))*lobe*(ring+.42*skirt);
  light=fallLight(light,ray,o,side/max(.00001,sine),angle);
 }
 return light;
}
