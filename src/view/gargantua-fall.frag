// An artistic layer for Gargantua's last moments. The disk, lensing and
// photon capture were evaluated separately on the reference geodesic.
// Neither these luminous grains nor the caustic threads are actual stars.
uniform float plungeAge;
uniform float plungeRate;

// Repeating in azimuth, continuous across the branch cut. Only take
// derivatives in the continuous ray basis, before wrapping the angle.
float turns(vec2 p){
 return .5+atan(p.y,p.x+1.e-9)*invTau;
}

// Foreshortened ribbons peeling off the lensed limb. The thinnest part
// of the sheet brightens near tangency, then breaks into adjacent echoes.
vec3 lightSheet(vec2 plane,float delta,float pixel,float t,float depth){
 float s=turns(plane)+t*.0076;
 float motion=t*.214;
 vec2 p=plane*6.7+motion;
 float billows=billow(p,pixel*7.);
 float fire=billow(plane*41.+delta*4.+billows*2.-motion,pixel*36.);
 float vein=mix(.14,1.3,smoothstep(.35,.8,.67*billows+.33*fire));
 float flare=vein*(.088+.38*depth);
 float separation=(.041+.089*depth)*(.4+1.36*billows);
 float band=delta-separation;
 float heat=exp(-abs(delta)*15.)+.22*exp(-abs(delta)*3.);
 float sheets=exp(-abs(band)*34.);
 float wisps=0.;
 for(int i=0;i<3;i++){
  float f=float(i);
  float curve=delta-(.63+.57*f)*separation+(.013+.02*depth)*(fire-.5);
  float width=.0024+.0014*f;
  float aa=width+pixel*1.14;
  wisps+=exp(-abs(curve)/aa)*(width/aa+.15);
 }
 vec2 uv=vec2(256.*s,delta*8.+motion);
 float ray=strand(uv,pixel*51.);
 float needles=pow(max(0.,strand(uv*4.,pixel*192.)),3.);
 heat*=.41+ray+.62*needles;
 vec3 hot=mix(vec3(.32,.54,1.1),vec3(1.,.51,.19),smoothstep(.21,.72,billows));
 vec3 pulse=mix(vec3(.36,.75,1.),vec3(1.,.76,.41),fire);
 return flare*(hot*heat+pulse*(.44*wisps+.39*sheets));
}

// One grain per cylindrical cell. Integrate the unresolved head over
// an effective shutter interval to limit shimmer at 2x and 4x playback.
vec3 sparks(float a,float z,float pixel,float time,float stretch,float seed,float shutter){
 float count=128.*seed;
 float col=fract(a)*count;
 vec3 dice=n3(vec2(floor(col),17.*seed));
 float x=fract(col)-mix(.25,.75,dice.x);
 float rate=.53+.21*dice.z;
 float pulse=z*.82+time*rate/sqrt(seed)+dice.y;
 float grain=floor(pulse);
 vec3 noise=n3(vec2(floor(col),grain*3.+71.*seed));
 float y=fract(pulse)-.40;
 float lengthY=.018+(.044+.225*stretch)*(.37+.62*noise.x);
 float behind=y/lengthY;
 float trail=exp(-abs(behind)*mix(5.,1.58,smoothstep(-.21,.1,behind)));
 float size=.014+.018*stretch;
 float sigma=sqrt(size*size+sq(shutter*rate/sqrt(seed)));
 float head=exp(-sq(y/sigma))*size/sigma;
 float px=pixel*count;
 float dx=.024+.036*noise.y;
 float aa=sqrt(dx*dx+.62*px*px);
 float range=exp(-sq(x/aa))+.1*exp(-sq(x/(2.4*aa)));
 float energy=(1.61*head+trail)*range*sqrt(dx/aa);
 energy*=smoothstep(.31,.98,noise.z)*(1.-smoothstep(.16,.42,px));
 energy*=(1.-smoothstep(.38,.5,abs(fract(col)-.5)))*(1.-smoothstep(.41,.6,y));
 vec3 color=mix(vec3(.5,.75,1.),vec3(1.,.74,.44),smoothstep(.27,.59,dice.z));
 return energy*mix(color,vec3(1.,.94,.76),head*.68);
}

// Warped emitting surfaces at different radii form curtains of light.
// Each carries a system of thin bright folds inside a softer volume.
vec3 filaments(float turn,float z,float px,float clock,float parity,float shift,float twist){
 float along=z+shift+clock*(.36+.099*parity);
 vec2 p=vec2(turn*TAU,along);
 vec2 axis=vec2(cos(p.x),sin(p.x));
 float warp=billow(axis*2.7+p.y*.47,px*16.);
 float grain=billow(axis*7.+along*1.12+warp*1.2,px*45.);
 float swirl=(warp-.5)*.011+(grain-.5)*.0016;
 float bend=z*(.033+.046*twist)+twist*.032*sin(p.x*2.+1.8*z+shift);
 float arc=turn+parity*(bend+.016*sin(p.x*3.+z*1.34+clock*.118)+swirl);
 float dx=dFdx(arc),dy=dFdy(arc);
 dx-=round(dx);dy-=round(dy);
 float footprint=max(px,length(vec2(dx,dy)));
 vec2 f=vec2(arc*256.,along*.92);
 float cloud=billow(axis*6.+p.y+warp*1.25,px*37.);
 float strength=smoothstep(.41,.72,.56*cloud+.44*grain);
 float mid=strand(f,footprint*256.);
 float fine=strand(f*vec2(4.,2.),footprint*1024.);
 float glow=.34*warp+.43*mid+.23*fine;
 // Widen each ridge by its local screen footprint, including the
 // angular distortion. Remove whole turns before estimating the width.
 float ripple=warp*3.+grain;
 vec2 gradient=vec2(dx,dy)*(26.*TAU)+vec2(dFdx(ripple),dFdy(ripple));
 float stripe=sin(arc*(26.*TAU)+ripple);
 float width=.098+max(.66*(abs(gradient.x)+abs(gradient.y)),footprint*118.);
 width+=.033*(plungeRate-1.)+.04*quiet;
 float vein=.11*exp(-sq(stripe/width))/width;
 vein=mix(vein,.063,smoothstep(.42,.85,width));
 float web=.29*glow+.91*pow(mid,4.)+1.5*pow(fine,6.)+vein*(.57+1.16*mid);
 float opacity=(.108+strength*strength*1.86)*web;
 float polarity=.46+.22*parity+.29*sin(p.x*3.+.16*z+shift);
 vec3 c=mix(vec3(.18,.48,.74),vec3(1.,.57,.23),smoothstep(.17,.61,polarity));
 return (c+vec3(.44,.49,.58)*vein)*opacity;
}

vec3 fallLight(vec3 light,vec3 ray,vec3 outward,vec3 right,float angle){
 float t=plungeAge;
 if(t<10.)return light;
 float depth=smoothstep(21.,45.,t);
 float turn=smoothstep(.69,1.565,shadowAngle);
 float tear=smoothstep(37.,50.,t);
 float end=smoothstep(46.,51.2,t);
 float motion=1.-.75*quiet;
 float time=(t*.64+.027*sq(max(0.,t-30.)))*motion;
 vec3 up=cross(outward,right);
 vec3 d=vec3(dot(ray,right),dot(ray,up),-dot(ray,outward));
 float pixel=max(.00001,max(length(dFdx(ray)),length(dFdy(ray))));
 float separation=angle-shadowAngle;
 vec2 plane=d.xy/max(.0001,length(d.xy));
 float fov=pixel/max(.05,length(d.xy));
 vec3 sheet=lightSheet(plane,separation,fov,time,depth);
 light+=sheet*smoothstep(10.,28.,t);
 if(t<14.)return light;
 // The maximum of the emission follows the growing apparent shadow,
 // independently of the player's gaze, into the final observer view.
 d.xz=rot(-1.22*turn)*d.xz;
 d.yz=rot(-.19*turn)*d.yz;
 // A ray through coaxial cylinders intersects each at z=cos(a)/sin(a)
 // in units of its radius. Beyond the near layer, asinh(z) compresses
 // the depth. Translation carries streaks from the distant pole past
 // the observer and out behind. The camera is free to look around.
 float r=max(.0001,length(d.xy));
 float arc=turns(d.xy);
 float z=log((1.+abs(d.z))/r)*sign(d.z);
 float px=pixel*invTau/r;
 float stretch=.021+.32*depth+.62*tear;
 float shutter=plungeRate*motion*(.64+.054*max(0.,t-30.))/52.;
 float glow=smoothstep(14.,33.,t)*(.16+.27*depth+.27*tear);
 glow*=mix(smoothstep(-.05,.03,separation),1.,smoothstep(27.,35.,t));
 float fade=smoothstep(.004,.21,r);
 vec3 streaks=sparks(arc+.0011*z,d.z/r,px,time,stretch,1.,shutter);
 streaks+=sparks(arc+.17-.001*z,z+.13,px,time,stretch*.64,2.,shutter);
 streaks+=sparks(arc+.32+.004*z,z+.33,px,time,stretch*.44,4.,shutter);
 light*=1.-.93*end;
 light+=streaks*glow*(1.-quiet*.72)*fade;
 if(t<35.)return light;
 float twist=tear*(1.-.37*quiet);
 vec3 ribbons=filaments(arc,z,px,time,1.,.15,twist)+filaments(arc,z,px,time,-1.,3.1,twist);
 float back=smoothstep(.4,.99,-d.z);
 ribbons*=mix(vec3(1.),vec3(.39,.61,.8),back);
 light+=ribbons*(.87*tear+.41*end)*(.29+.71*fade);
 float halo=exp(-r*8.5)+.26*exp(-r*4.4);
 float pearl=exp(-r*55.);
 vec3 center=mix(vec3(.74,.49,.27),vec3(.15,.26,.61),back);
 light+=(center*halo+vec3(1.38,1.49,1.55)*pearl)*end;
 return light;
}

