varying vec3 vRay;
varying vec2 vScreen;
uniform sampler2D milkyway;
uniform sampler2D gas;
uniform vec3 uRight;
uniform vec3 uUp;
uniform vec3 uLook;
uniform vec2 uSize;
uniform vec4 starOne;
uniform vec4 starTwo;
uniform vec2 glareMask;
#if REGION == 6 || REGION == 1
uniform mat3 toChart;
#if CHARTED == 1
uniform sampler2D chartSky;
uniform vec4 chartOrigin; // chart position in kly and local stellar density
#endif
uniform vec4 spectrumA; // RGB tint and stellar class (main sequence, giant, white dwarf)
uniform vec4 spectrumB;
uniform vec4 profileA; // temperature, orientation, activity, surface seed
uniform vec4 profileB;
uniform int dustKind;
uniform vec3 dustEye;
#endif
uniform vec3 starsTint;
uniform vec3 localBeta;
uniform float time;
uniform float quiet;
uniform float scale;
uniform float lum;
uniform vec3 spin;
#ifdef EXTERNAL
uniform vec3 externalAxis;
uniform float externalSeed;
#endif
const float PI=3.14159265359;
const float TAU=6.28318530718;
const float invTau=.15915494309;
float sat(float v){return clamp(v,0.,1.);}
float sq(float v){return v*v;}
mat2 rot(float a){float c=cos(a),s=sin(a);return mat2(c,s,-s,c);}
vec3 ortho(vec3 a){return normalize(cross(a,abs(a.y)>.96?vec3(1.,0.,0.):vec3(0.,1.,0.)));}
float hash(vec2 p){vec3 a=fract(vec3(p.xyx)*.1031);a+=dot(a,a.yzx+33.33);return fract((a.x+a.y)*a.z);}
float nz(vec2 p){return textureLod(gas,(p+.5)/256.,0.).r;}
vec3 n3(vec2 p){return textureLod(gas,(p+.5)/256.,0.).rgb;}
float fbm(vec2 p){
 mat2 r=mat2(1.63,-1.31,1.31,1.63);
 float f=.5*nz(p);p=r*p;f+=.25*nz(p);
 p=r*p;f+=.14*nz(p);
 p=r*p;f+=.075*nz(p);
 return f+.035*nz(r*p);
}
float noise3(vec3 p){
 vec3 f=fract(p);vec3 i=floor(p);f=f*f*(3.-2.*f);
 vec2 a=i.xy+f.xy+vec2(37.,17.)*i.z;
 return mix(nz(a),nz(a+vec2(37.,17.)),f.z);
}
// A catalogue seen from Earth would give the wrong sky at another star.
// Fixed angular cells. Zoom changes the pixel footprint and limiting
// magnitude of each layer, never the positions of the background stars.
vec3 pinLight(vec2 uv,float fp,float cells,float cutoff,float energy,mat2 footprint){
 vec2 p=uv*vec2(cells*2.,cells);
 vec3 data=n3(floor(p));
 vec2 d=footprint*(fract(p)-.16-data.xy*.68);
 float pixel=fp*cells;
 float radius=clamp(pixel*.86,REGION==5?.002:.000001,.091);
 float q=dot(d,d)/(radius*radius);
 float brightness=smoothstep(cutoff,1.,data.z)*(1.-smoothstep(.085,.29,pixel));
 return mix(vec3(.54,.72,1.),vec3(1.,.74,.44),data.x)*energy*brightness*
        (exp(-q)+.067*exp(-q*.16));
}
#if REGION != 5
// Overlap two stereographic charts. The conformal projection avoids
// stretching unresolved stars into streaks near either celestial pole.
vec3 fieldPins(vec3 q,vec3 horizontal,vec3 vertical,float pixel,float pole,float rich){
 float scale=.49/(1.+q.y*pole);
 vec2 uv=q.xz*vec2(.5,1.)*scale+pole*.83;
 float size=scale*pixel;
 mat2 shape=mat2(1.);
 #if CHARTED == 1
 // Invert the local projection from the rectangular camera to the
 // stereographic chart. This keeps points round in the corners of a
 // wide screen without moving their centers as the field changes.
 vec2 tilt=q.xz*(pole/(1.+q.y*pole));
 mat2 projected=mat2(horizontal.xz-tilt*horizontal.y,vertical.xz-tilt*vertical.y)/max(1.e-10,pixel);
 if(abs(determinant(projected))>.08)shape=inverse(projected);
 #endif
 vec3 pins=pinLight(uv,size,63.,.78-.13*rich,1.36,shape)+pinLight(uv,size,197.,.74-.25*rich,.81,shape)
  +pinLight(uv,size,512.,.76-.35*rich,.46,shape);
 // The telephoto view at Lich can span a fraction of a degree. New
 // populations become visible at finer resolution without rescaling
 // the wide-angle population. Each fades to zero before its cutoff.
 if(size*1493.<.29)pins+=pinLight(uv,size,1493.,.74-.23*rich,.65,shape);
 if(size*4471.<.29)pins+=pinLight(uv,size,4471.,.76-.19*rich,.62,shape);
 if(size*13417.<.29)pins+=pinLight(uv,size,13417.,.77-.17*rich,.57,shape);
 if(size*40253.<.29)pins+=pinLight(uv,size,40253.,.77-.17*rich,.50,shape);
 if(size*120757.<.29)pins+=pinLight(uv,size,120757.,.79-.17*rich,.49,shape);
 return pins;
}
#endif
vec3 sky(vec3 d){
 #ifdef EXTERNAL
 vec3 q=d;
 q.yz=rot(.449+externalSeed)*q.yz;
 q.xy=rot(.71+externalSeed*.618)*q.xy;
 vec3 dx=dFdx(q),dy=dFdy(q);
 float pixel=max(length(dx),length(dy));
 float rich=.15+.82*exp(-abs(dot(d,externalAxis))*4.79);
 float blend=smoothstep(-.17,.17,q.y);
 vec3 points=vec3(0.);
 if(blend>.001)points+=blend*fieldPins(q,dx,dy,pixel,1.,rich);
 if(blend<.999)points+=(1.-blend)*fieldPins(q,dx,dy,pixel,-1.,rich);
 return points*(.25+.35*rich);
 #else
 vec3 q=d;
 #if REGION == 6
 q.yz=rot(dustKind==0?.23*(profileA.w+(starTwo.w>0.?profileB.w:0.)):.84)*q.yz;
 #endif
 q.xz=rot(.448+float(REGION)*.59)*q.xz;
 q.xy=rot(.92)*q.xy;
 #if REGION == 6 || REGION == 1
 // X points outward from the Galactic center, Y north and Z toward
 // Galactic longitude 90 degrees. Keep this frame inertially fixed.
 vec3 gal=toChart*d;
 float latitude=asin(clamp(gal.y,-1.,1.))/PI;
 #if CHARTED == 1
 latitude=sign(latitude)*(sqrt(.0625+6.*abs(latitude))-.25)/3.;
 #endif
 vec2 uv=vec2(.5-atan(gal.z,-gal.x)*invTau,.5+latitude);
 #else
 vec2 uv=vec2(.5+atan(q.z,q.x)*invTau,.5+asin(clamp(q.y,-1.,1.))/PI);
 #endif
 vec2 dx=dFdx(uv),dy=dFdy(uv);dx.x-=round(dx.x);dy.x-=round(dy.x);
 #if CHARTED == 1
 // All longitudes converge at a pole. Its footprint in longitude
 // must not select a mip containing the rest of the galaxy.
 float converge=length(gal.xz);
 dx.x*=converge;dy.x*=converge;
 vec4 light=textureGrad(chartSky,uv,dx,dy);
 vec3 radiance=light.rgb*light.rgb;
 float rich=light.a;
 // Smaller unresolved clouds and stellar associations. Anchor them in
 // direction, and fade finer scales where the pixel footprint is wide.
 float width=max(length(dFdx(gal)),length(dFdy(gal)));
 if(rich>.019){
  vec3 fine=gal*vec3(56.,84.,56.)+chartOrigin.xyz*11.37;
  float medium=noise3(fine)-.5;
  float small=noise3(fine*2.68+medium*3.1)-.5;
  float tiny=noise3(fine*6.49+small*3.8)-.5;
  float grain=medium*.90+small*.62*(1.-smoothstep(.0025,.008,width))+tiny*.44*(1.-smoothstep(.001,.0035,width));
  grain*=smoothstep(.019,.186,rich);
  radiance*=1.+grain*vec3(.69,.85,.96);
  rich=clamp(rich*(1.+grain*.97),0.,1.2);
 }
 // A sparse halo cannot supply as many foreground stars as a spiral
 // arm, especially when looking away from the luminous disk.
 rich-=.48*(1.-chartOrigin.w)*(1.-smoothstep(.0,.32,rich));
 vec3 bg=vec3(.004,.008,.019)+radiance;
 #else
 float rich=0.;
 vec3 dust=textureGrad(milkyway,uv,dx,dy).rgb;
 vec3 bg=vec3(.003,.007,.018)+max(vec3(0.),dust-.043)*starsTint;
 #endif
 #if REGION != 5
 vec3 horizontal=dFdx(q),vertical=dFdy(q);
 float pixel=max(length(horizontal),length(vertical));
 float polar=smoothstep(-.17,.17,q.y);
 if(polar>.001)bg+=polar*fieldPins(q,horizontal,vertical,pixel,1.,rich);
 if(polar<.999)bg+=(1.-polar)*fieldPins(q,horizontal,vertical,pixel,-1.,rich);
 return bg;
 #else
 float fp=sqrt(dot(dx,dx)+dot(dy,dy))*.97;
 vec3 pin=pinLight(uv,fp,64.,.78,1.48,mat2(1.))+pinLight(uv,fp,256.,.76,.81,mat2(1.))
          +pinLight(uv,fp,768.,.71,.46,mat2(1.));
 return bg+pin;
 #endif
 #endif
}
// Photosphere with limb darkening, granular convection, spots and a soft
// chromosphere. Colors are simulated optical exposures.
vec3 star(vec3 rd,vec4 lamp,vec3 tone,float energy){
 float radius=lamp.w;
 if(radius<=0.)return vec3(0.);
 vec3 light=lamp.xyz;
 float facing=dot(rd,light);
 vec3 impact=rd-facing*light;
 float off=length(impact);
 float dist=length(rd-light);
 float core=max(radius,.0012);
 float r=core>.22?acos(clamp(facing,-1.,1.))/asin(min(.999999,core)):off/core;
 float width=max(.00001,.5*fwidth(r));
 vec2 p=vec2(dot(impact,uRight),dot(impact,uUp))/core;
 float g=atan(p.y,p.x);
 vec3 result=tone*energy*(.19*exp(-dist*6.)+.45*exp(-dist*17.)+1.66*exp(-dist*66.));
 result+=tone*energy*.106/(.115+dist*7.9);
 if(facing<=0.)return result;
 if(r<1.6&&facing>0.){
  float mu=sqrt(max(0.,1.-sq(off/core)));
  vec3 n=impact/core-mu*light;
  vec3 q=n*16.;
  float t=time*.039;
  float cells=noise3(q+1.1*noise3(q*.36+t));
  float swells=noise3(q*.63+cells+t*.17);
  float patches=noise3(q*3.4+cells*2.7+t*.38);
  float bubbles=noise3(q*14.+patches*2.6+t);
  float spots=smoothstep(.72,.89,swells* .69+cells*.31);
  float limb=(.55+.45*mu)*(.55+.26*swells+.34*patches+.24*bubbles-.50*spots);
  float cap=1.-smoothstep(1.-width,1.+width,r);
  float far=1.-smoothstep(.025,.16,radius);
  vec3 color=mix(tone*.8,vec3(1.,.97,.91),.22+.24*mu)*limb;
  color+=tone*(.55*swells*swells+.09*patches);
  result=mix(result,color+tone*far*1.5,cap);
  float flare=fbm(vec2(g*40.,r*9.-t*1.3));
  float streamer=exp(-abs(r-1.)*mix(20.,100.,1.-flare))* (.2+1.28*flare*flare);
  result+=tone*streamer*energy;
 }
 if(r>1.){
  float ray=nz(vec2(g*41.,time*.01+sqrt(r)*.33));
  result+=tone*(.136+.38*ray*ray)*exp(-4.8*(r-1.));
 }
 vec2 b=vec2(dot(impact,uRight),dot(impact,uUp));
 float far=1.-smoothstep(.028,.12,radius);
 float bloom=exp(-abs(b.y)*435.-abs(b.x)*7.)+.32*exp(-abs(b.y)*95.-abs(b.x)*6.);
 result+=tone*energy*far*(.47*bloom+.18*exp(-abs(b.x)*490.-abs(b.y)*30.));
 return result;
}
#if REGION == 6 || REGION == 1
// Co-rotating magnetic loops. Intersect the actual sight line with a set
// of planes through active regions. Parts behind the photosphere vanish.
vec3 prominences(vec3 rd,vec3 closest,float mu,float disk,vec4 profile,vec3 tone,float pixel){
 float activity=profile.z;
 if(activity<.19||pixel>.104)return vec3(0.);
 vec3 arcs=vec3(0.);
 float slow=time*(1.-quiet);
 for(int i=0;i<6;i++){
  float phase=profile.w+float(i)*2.399963;
  bool major=i==0&&activity>.75;
  float longitude=phase-profile.y;
  float latitude=.47*sin(phase*3.13);
  if(major){longitude=-1.122+.085*sin(phase)-profile.y;latitude=.551+.16*cos(phase);}
  vec3 radial=vec3(cos(longitude)*cos(latitude),sin(latitude),sin(longitude)*cos(latitude));
  vec3 meridian=vec3(-sin(longitude),0.,cos(longitude));
  vec3 north=cross(meridian,radial);
  vec3 axis=normalize(north+meridian*.59*sin(phase*3.76));
  vec3 side=cross(axis,radial);
  float proj=dot(rd,side);
  if(abs(proj)<.069)continue;
  float t=-dot(closest,side)/proj;
  if((disk>.5&&t> -mu)||abs(t)>1.5)continue;
  vec3 p=closest+rd*t;
  float y=dot(p,radial)-.977;
  if(y<0.||y>.381)continue;
  float burst=pow(.5+.5*sin(slow*.186+(major?1.27:phase*1.41)),5.);
  float width=(.049+.081*activity)*(.84+.19*sin(phase*6.));
  float height=width*(.63+.78*burst+.64*activity);
  vec2 q=vec2(dot(p,axis)/width,y/height);
  float span=length(q);
  if(span>1.82)continue;
  float fold=noise3(p*37.+slow*.157);
  float drift=noise3(p*16.+slow*.093)-.5;
  float edge=span+.094*(fold-.5)+.16*drift+.014*sin(21.*q.x+slow*.53);
  float line=max(.034,pixel/width*.96);
  float loop=exp(-sq((edge-.94)/line))+.35*exp(-sq((edge-.81-.22*drift)/line))
    +.53*exp(-sq((edge-1.086+.19*drift+.06*q.x)/line));
  float hot=.216*exp(-sq((edge-.95)*2.68))+1.06*loop*min(1.,.049/line);
  vec3 color=mix(tone,vec3(1.,.792,.527),.45*burst);
  arcs+=color*hot*activity*(.54+burst)*(.35+1.12*fold)*smoothstep(.069,.31,abs(proj));
 }
 return arcs;
}
// Absolute spin uses flight time. Convection and flare evolution use a
// separate illustrative cadence to avoid strobing at high time warp.
vec3 photosphere(vec3 n,float mu,float pixel,vec4 profile,vec4 spectrum){
 vec3 tint=spectrum.rgb;
 float activity=profile.z;
 float blue=smoothstep(6100.,11000.,profile.x);
 float cold=1.-smoothstep(2580.,5630.,profile.x);
 bool giant=spectrum.w==1.;
 bool dwarf=spectrum.w==2.;
 float seed=profile.w;
 float t=time*(1.-quiet)*(giant?.024:.071);
 n.xz=rot(profile.y)*n.xz;
 float scale=giant?2.54:dwarf?34.:mix(15.,10.,cold);
 vec3 q=n*scale+vec3(seed,seed*.39,seed*1.72);
 float cells=noise3(q+vec3(.17*t,.28*t,.42*t))-.5;
 float patches=noise3(q*2.35+cells*1.43+vec3(.87,t*.57,.32))-.5;
 float detail=noise3(q*6.24+1.79*patches+cells+t*.78)-.5;
 float contrast=1.-smoothstep(.18,1.42,pixel*scale);
 float resolution=1.-smoothstep(.19,1.46,pixel*scale*6.24);
 float grains=0.;
 if(pixel*scale<.107){
  float fine=noise3(q*19.7+detail*2.7+t)-.5;
  float network=1.-smoothstep(.006,.079,abs(fine+.33*detail));
  grains=(.27*fine-(giant?.032:.114)*network+.017)*(1.-smoothstep(.019,.107,pixel*scale));
  if(giant)grains+=(noise3(q*64.+3.*fine+t*3.)-.5)*.164*(1.-smoothstep(.005,.031,pixel*scale));
 }
 float mesh=detail*resolution;
 float band=1.-smoothstep(.25,.68,abs(n.y));
 float spots=smoothstep(.196,.354,cells*.67+patches*.46+.17*mesh)*band*contrast;
 float gentle=contrast*(.238*cells+.299*patches)+.33*mesh+grains;
 float turbulence=gentle*(1.-.24*blue);
 if(giant){
  // Giant convection cells and darker intergranular boundaries.
  // Distort the broad rolls on the rotating surface, avoiding UV seams.
  float rolls=noise3(q*1.14+vec3(cells,patches,detail)*1.44+.07*t)-.5;
  float lanes=exp(-19.*abs(rolls+.42*cells+.14*patches))*contrast;
  turbulence=1.09*cells+.57*patches+.52*mesh+grains+.53*rolls-.187*lanes;
 }
 float intensity=(1.+turbulence*(dwarf?.193:1.))-spots*(dwarf?0.:(.28+.57*activity)*(1.-.72*blue));
 float limb=1.-(1.-mu)*(giant?.63:dwarf?.19:mix(.49,.29,blue));
 vec3 tone=tint*mix(vec3(1.),vec3(1.,.857,.707),cold);
 if(giant)tone*=vec3(1.,.671,.534);
 else if(!dwarf)tone=mix(tone,tone*vec3(.895,.956,1.),blue);
 if(dwarf)tone=mix(tone,vec3(1.),.29);
 vec3 surface=tone*(.971+.13*mu+.17*blue)*limb*max(.15,intensity);
 float convection=smoothstep(.12,.49,turbulence);
 surface+=mix(tone,vec3(1.),.55)*convection*(giant?.346:.134)*(1.-spots)*limb;
 // Dark lanes and faculae concentrate around active regions.
 float plage=smoothstep(.21,.424,patches+cells*.38+mesh*.28)*band*contrast;
 float pulse=pow(.5+.5*sin(t*2.34+seed),6.);
 surface+=vec3(1.,.74,.47)*plage*(.149+.368*pulse)*activity;
 if(giant)surface*=mix(vec3(.71,.34,.21),vec3(1.,1.,1.),smoothstep(-.73,.11,turbulence));
 return surface;
}
// A narrow field aimed at a bright photosphere loses the faint sky.
// Panning the lens away or occulting that star restores the stars.
float inLens(vec4 starData,float visibility){
 float z=dot(starData.xyz,uLook);
 if(z<=0.||starData.w<=0.)return 0.;
 vec2 p=abs(vec2(dot(starData.xyz,uRight),dot(starData.xyz,uUp)));
 vec2 frame=(p-starData.w)/max(z*uSize,vec2(.000001));
 float cover=1.-smoothstep(.72,1.46,max(frame.x,frame.y));
 return visibility*cover*smoothstep(.0005,.018,starData.w/min(uSize.x,uSize.y));
}
vec3 surveyStar(vec3 bg,vec3 rd,vec4 starData,vec4 profile,vec4 spectrum,float pixel,float visibility){
 vec3 tone=spectrum.rgb;
 float radius=starData.w;
 vec3 light=starData.xyz;
 float facing=dot(rd,light);
 if(radius<=0.||facing<=0.)return bg;
 vec3 chord=cross(rd,cross(rd,light));
 float off=length(chord);
 float z=off/max(radius,1.e-10);
 // sqrt(received bolometric flux) relative to the Sun from Earth.
 // Compress this range for the simulated camera, never the disk radius.
 float power=(radius/.00465047)*sq(profile.x/5772.);
 float energy=clamp(pow(power,.345),.062,2.38);
 float resolved=smoothstep(1.41,6.,radius/pixel);
 // A telescope resolves the disk while reducing the camera's angular
 // point-spread width. Prevent glare from filling a narrow field.
 float optics=clamp(2.*uSize.y,.00001,1.);
 float wide=1.-smoothstep(.018,.151,radius/optics);
 float bloomWidth=max(1.23*pixel,(.00054+.00192*energy)*optics);
 float d=max(0.,off-radius);
 vec3 corona=tone;
 if(spectrum.w==1.)corona*=vec3(1.,.68,.56);
 float halo=energy*(.177*exp(-d*7.7/optics)+.106*exp(-d*24./optics));
 halo*=wide+.27*(1.-wide);
 halo+=energy*(.381+wide*.64)*exp(-d/(bloomWidth*2.32+.027*radius));
 vec3 lens=corona*halo;
 if(wide>0.){
  // The unresolved source is integrated over a small camera footprint.
  // Bright diffraction rays track the optics, the plasma tracks the star.
  float point=exp(-sq(off/bloomWidth));
  vec2 s=vec2(dot(chord,uRight),dot(chord,uUp));
  vec2 b=abs(s)/vec2(.082*energy*optics,bloomWidth*.47);
  vec2 v=abs(s.yx)/vec2(.025*energy*optics,bloomWidth*.42);
  float rays=.46*exp(-b.x-b.y)+.17*exp(-v.x-v.y);
  lens+=corona*energy*wide*(rays+.266*exp(-d*42./optics));
  lens+=mix(corona,vec3(1.),.79)*point*(1.-resolved)*(1.27+1.97*sqrt(energy));
 }
 // A covered disk still emits beyond the occulter's edge. Only the
 // camera glare scales with its integrated visible fraction.
 lens*=visibility;
 if(z>2.26||radius<pixel*.41)return bg+lens;
 vec3 closest=chord/radius;
 float mu=sqrt(max(0.,1.-z*z));
 float aa=max(.00001,.67*pixel/radius);
 float cap=(1.-smoothstep(1.-aa,1.+aa,z))*smoothstep(.41,1.66,radius/pixel);
 float footprint=pixel/radius;
 vec3 result=bg;
 if(cap>0.){
  vec3 n=normalize(closest-rd*mu);
  vec3 disk=photosphere(n,mu,footprint,profile,spectrum);
  disk+=wide*tone*(.61+energy*.49);
  result=mix(result,disk,cap);
 }
 float stellarTime=time*(1.-quiet)*.061;
 float chroma=spectrum.w==2.?.17:spectrum.w==1.?.59:1.;
 if(z>.682){
  vec3 rim=closest/z;
  rim.xz=rot(profile.y)*rim.xz;
  float flare=noise3(rim*13.+profile.w+stellarTime*.42);
  float filament=noise3(rim*78.+vec3(flare,stellarTime,z)*2.67);
  float wind=noise3(rim*31.+vec3(0.,0.,z*1.13-stellarTime));
  float flame=flare*.56+wind*.44;
  float extent=.018+.141*sq(flame)+.034*profile.z;
  float tail=max(0.,z-1.);
  float jets=exp(-tail/extent)*(.063+1.06*sq(flame)*(.37+.96*filament));
  float coronaLine=exp(-abs(z-1.)/(.005+.012*filament));
  if(spectrum.w==0.&&profile.x>8300.&&tail>0.){
   // A sparse, optically enhanced radiatively driven wind.
   float streams=noise3(rim*201.+wind*2.7+vec3(0.,0.,tail*2.-stellarTime));
   float heat=smoothstep(8300.,16900.,profile.x);
   float radiance=pow(.42*flare+.39*wind+.53*streams,4.);
   jets+=heat*exp(-tail*5.7)*radiance*.31;
  }
  result+=corona*chroma*(.438*coronaLine+jets*(1.-cap))*resolved;
 }
 if(z<1.46)result+=prominences(rd,closest,mu,cap,profile,corona,footprint)*resolved;
 return result+lens*(1.-.94*cap);
}
// Dust is integrated in the local stellar frame. The main orbital plane
// is XZ. Each ray intersects representative spherical shells in AU, so a
// camera inside a belt sees parallax and can look along its edge.
vec3 beltGrains(vec3 radial,float seed,bool beta){
 float y=radial.y;
 float h=beta?dot(radial,vec3(.078,.99619,-.038)):y;
 float haze=exp(-sq(y/.084));
 float fine=exp(-sq(y/.018));
 float primary=exp(-sq(y/.037));
 float secondary=exp(-sq(h/.015));
 float wisps=noise3(radial*vec3(16.,57.,16.)+seed);
 float knots=noise3(radial*vec3(108.,287.,108.)+wisps*1.95+seed);
 float scatter=.339+.764*wisps+.421*knots;
 vec3 mainColor=beta?vec3(.57,.687,.93):vec3(.747,.719,.608);
 vec3 dust=mainColor*(.227*haze+.527*primary+.83*fine*scatter);
 if(beta)dust+=vec3(.91,.522,.266)*secondary*(.41+.60*wisps);
 return dust*scatter;
}
vec3 debris(vec3 rd){
 bool beta=dustKind==2;
 // Beta Pic's second disk is inclined about five degrees to the primary.
 // The HR 8799 cold belt lies beyond its planets, with warm dust inside.
 float first=beta?46.:145.;
 if(abs(rd.y)>.269+2.*length(dustEye)/first&&!beta&&dot(rd,dustEye)>0.)return vec3(0.);
 float b=dot(dustEye,rd);
 vec3 perpendicular=cross(dustEye,rd);
 float impact2=dot(perpendicular,perpendicular);
 vec3 dust=vec3(0.);
 for(int i=0;i<5;i++){
  float u=(float(i)+.5)/5.;
  float r=mix(first,beta?227.:429.,u*u);
  float det=r*r-impact2;
  if(det<=0.)continue;
  // Outside a shell the sight line can intersect it behind the observer.
  // Reject those roots and fade the representative layer at its tangent.
  float t=sqrt(det)-b;
  if(t<=0.)continue;
  vec3 radial=(dustEye+rd*t)/r;
  if(abs(radial.y)>.286)continue;
  float edge=smoothstep(0.,.065*r*r,det)*smoothstep(0.,.07*r,t);
  dust+=edge*(.72-.37*u)*beltGrains(radial,float(i)*3.11,beta);
 }
 if(!beta){
  // The warm belt subtends a small arc from the outer planets.
  float r=11.;
  float x=r*r-impact2;
  if(x>0.){
   float t=-b+sqrt(x);
   vec3 radial=(dustEye+rd*t)/r;
   float hot=exp(-sq(radial.y/.042))*smoothstep(0.,2.8,t)*smoothstep(0.,.49*r*r,x);
   dust+=vec3(1.,.51,.207)*hot*1.64;
  }
 }
 return dust*(beta?.087:.067);
}
// Betelgeuse's gas and dust are clumpy and asymmetric. Model a small
// number of expanding shells in stellar radii, allowing foreground dust
// to absorb the photosphere when the observer is outside a shell.
vec3 ejecta(vec3 color,vec3 rd){
 float b=dot(dustEye,rd);
 float t=time*(1.-quiet)*.007;
 float rEye=length(dustEye);
 float impact=length(cross(dustEye,rd));
 for(int i=0;i<3;i++){
  float k=float(i);
  float r=12.4-4.46*k+.186*sin(t+.7*k);
  float det=r*r-impact*impact;
  if(det<=0.)continue;
  float depth=(rEye>r?-1.:1.)*sqrt(det)-b;
  if(depth<=0.||rEye<r&&impact<1.&&b<0.)continue;
  vec3 p=(dustEye+depth*rd)/r;
  float plume=noise3(p*3.47+vec3(t,k*6.37,0.));
  float cloud=noise3(p*9.3+vec3(k,plume*1.84,t));
  float flakes=noise3(p*44.+vec3(plume,cloud,t)*2.);
  float veil=smoothstep(.35,.82,.59*plume+.31*cloud+.10*flakes);
  float limb=smoothstep(0.,.19,det/(r*r));
  float tau=veil*limb*(.24+.085*k)*smoothstep(0.,.84,depth);
  vec3 dust=mix(vec3(.228,.064,.035),vec3(.724,.293,.123),cloud*flakes);
  color=mix(color,dust,tau);
 }
 return color;
}
#endif
// BLACK_HOLE
// PULSAR
#ifdef EXTERNAL
float photosphereCoverage(vec3 ray,vec4 lamp,float pixel){
 if(lamp.w<=0.||dot(ray,lamp.xyz)<=0.)return 0.;
 float z=length(cross(ray,lamp.xyz))/lamp.w;
 float width=max(.00001,.67*pixel/lamp.w);
 return (1.-smoothstep(1.-width,1.+width,z))*smoothstep(.41,1.66,lamp.w/pixel);
}
#endif
void main(){
 vec3 rd=normalize(vRay);
 float shift=1.;
 vec3 deflection=vec3(0.);
 float b2=dot(localBeta,localBeta);
 if(b2>=1.e-20){
  float g=inversesqrt(max(1.e-6,1.-b2)),cosine=dot(rd,localBeta);
  deflection=g*(g*cosine/(g+1.)-1.)*localBeta;
  rd=normalize(rd+deflection);
  shift=1./(g*(1.-cosine));
 }
 vec3 bg;
 #ifdef EXTERNAL
 float alpha;
 #endif
 #if REGION == 2 || REGION == 4 || REGION == 5
   bg=blackHole(rd);
 #elif REGION == 3
   bg=pulsar(rd,sky(rd),length(vRay)*deflection);
 #else
   float pixel=max(length(dFdx(rd)),length(dFdy(rd)));
   bg=sky(rd);
   if(dustKind==2||dustKind==3)bg+=debris(rd);
   float glare=max(inLens(starOne,glareMask.x),inLens(starTwo,glareMask.y));
   bg*=1.-glare*.857*(1.-smoothstep(.015,.23,uSize.y));
   bg=surveyStar(bg,rd,starOne,profileA,spectrumA,pixel,glareMask.x);
   if(starTwo.w>0.)bg=surveyStar(bg,rd,starTwo,profileB,spectrumB,pixel,glareMask.y);
   if(dustKind==1)bg=ejecta(bg,rd);
   #ifdef EXTERNAL
   float surface=max(photosphereCoverage(rd,starOne,pixel),photosphereCoverage(rd,starTwo,pixel));
   alpha=max(surface,glare*.857*(1.-smoothstep(.015,.23,uSize.y)));
   #endif
 #endif
 bg*=lum;
 if(b2>1.e-12){
  // Aberration is Lorentz-transformed. RGB has no wavelength samples,
  // so show frequency shift as a compressed warm-to-cool gradient.
  float k=clamp(log2(shift),-1.,1.);
  vec3 tone=k>0.?vec3(1.-.55*k,1.-.09*k,1.+.33*k):vec3(1.-.31*k,1.+.4*k,1.+.84*k);
  bg*=tone*clamp(pow(shift,1.35),.12,3.);
 }
 // Display rolloff compresses the brightest corona without clipping
 // the fine gradients in atmospheric and disk shadows.
 bg=mix(bg,vec3(.69)+.31*(1.-exp(-max(vec3(0.),bg-.69)*3.2258)),step(vec3(.69),bg));
 #ifdef EXTERNAL
 gl_FragColor=vec4(clamp(bg,0.,1.),alpha);
 #else
 gl_FragColor=vec4(clamp(bg+(hash(gl_FragCoord.xy)-.5)/256.,0.,1.),1.);
 #endif
}

