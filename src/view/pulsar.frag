// PSR B1257+12. The radio axis is slowed for readability. Its light cylinder
// lies at about 24.7 stellar radii for the 12 km reference star.
uniform vec3 pulseOffset;
vec3 pulsar(vec3 rd,vec3 bg,vec3 deflection){
 float inv=max(starOne.w,1.e-12);
 float aim=dot(rd,starOne.xyz);
 if(aim<=0.)return bg;
 float t=time*(1.-quiet);
 // pulseOffset = uLook - starOne.xyz, computed before float rounding.
 // Restore the Lorentz deflection at the unnormalized ray's scale.
 // Projecting along rd then removes any remaining longitudinal term.
 vec2 slope=vScreen*uSize;
 vec3 offset=(pulseOffset+deflection)+(uRight*slope.x+uUp*slope.y);
 vec3 impact=offset-rd*dot(rd,offset);
 // Lich can remain resolved even millions of km away when tracked by
 // the telescope. Use its apparent size in the shorter side of the
 // image, retaining the ordinary glow calibration in a wide view.
 float lens=clamp(2.*min(uSize.x,uSize.y),1.e-6,1.);
 // Cross-fade over a fixed fraction of the frame. The stellar core
 // becomes subpixel before its extended magnetosphere disappears.
 // A changing framebuffer resolution must not resize the glow.
 float scope=1.-smoothstep(.05,.5,lens);
 float small=1.-smoothstep(mix(.000001,.00010,scope),mix(.00009,.00125,scope),inv/lens);
 vec3 blue=vec3(.31,.75,1.35);
 // The surface occludes background stars, never its own lens flare.
 float flare=0.;
 if(small>.001){
   // Unresolved bloom is an optical effect. Keep its radius and
   // diffraction streaks bounded in image space as the lens narrows.
   vec3 halo=impact/lens;
   float th=length(halo)*sqrt(2./(1.+aim));
   float glow=exp(-th*9.)*.33+exp(-th*69.)*2.7+exp(-th*255.)*3.;
   vec2 p=vec2(dot(halo,uRight),dot(halo,uUp));
   glow+=exp(-abs(p.y)*520.-abs(p.x)*6.)*.56;
   glow+=exp(-abs(p.y+p.x*.19)*230.-abs(p.x)*12.)*.3;
   vec2 dir=normalize(vec2(dot(spin,uRight),dot(spin,uUp))+.00001);
   glow+=.88*exp(-abs(dir.y*p.x-dir.x*p.y)*156.-th*12.);
   flare=glow*small;
   if(small>=.999)return bg+blue*flare;
 }
 vec3 screen=impact/inv;
 float r=length(screen);
 if(r>148.)return bg+blue*flare;
 vec3 side=ortho(spin);
 vec3 other=cross(side,spin);
 float phase=t*.64+.89;
 vec3 magnetic=normalize(spin+.54*(side*cos(phase)+other*sin(phase)));
 float alpha=dot(magnetic,rd),edge=1.-alpha*alpha;
 float reach=dot(magnetic,screen)/max(.001,edge);
 float base=dot(rd,magnetic)*reach;
 vec3 closest=screen+rd*base;
 float h=abs(reach);
 vec3 sideVec=cross(magnetic,rd);
 float d=dot(screen,sideVec)/max(.001,length(sideVec));
 float hollow=abs(d);
 float range=length(screen-rd*dot(rd,screen));
 vec3 power=blue*2.4*exp(-r*1.04)+blue*.45/(1.+r*.55);
 // A curved flow inside the magnetosphere, fading into the rotating wind.
 float b=dot(screen,spin);
 float l=dot(screen,normalize(cross(spin,rd)+vec3(.0001)));
 float ribbon=b+.6*sin(l*.31+t*.49);
 float eq=exp(-abs(ribbon)*1.61/(1.+r*.024)-r*.08);
 float w=exp(-r*.049);
 vec2 p=vec2(l,b);float angle=atan(b,l);
 float curved=cos(angle*2.12+r*.72-t*.53);
 float wind=fbm(vec2(angle*8.,r*.34+curved-t*.30));
 power+=vec3(.16,.36,.95)*eq*(.23+1.9*wind*wind);
 power+=vec3(.32,.23,.70)*pow(wind,3.)*w;
 float ring=length(vec2(l,b/(abs(dot(rd,spin))+.095)));
 float sweep=.5+.5*sin(ring*1.3+angle*2.-t);
 power+=vec3(.15,.43,.72)*exp(-abs(ring-24.7)*.64)*(.09+.37*sweep)*wind;
 // Projected dipole loops. Integrate their emission through the physical
 // depth of the magnetosphere rather than drawing a flat pole marker.
 if(r<27.){
  float R=sqrt(max(0.,27.*27.-r*r));
  float jitter=hash(floor(gl_FragCoord.xy));
  float value=0.,hot=0.;
  for(int j=0;j<20;j++){
   float z=(float(j)+.14+jitter*.72)/20.-.5;
   vec3 q=screen+rd*(2.*R*z*(.26+1.48*abs(z)));
   float len=length(q);
   if(len<1.2)continue;
   vec3 n=q/len;
   float lat=dot(n,magnetic);
   float path=len/max(.018,1.-lat*lat);
   float a=atan(dot(n,side),dot(n,other));
   float ripple=sin(14.*log(path)+sin(a*5.+len*.44+t*.36)*.32);
   float plasma=nz(vec2(a*6.6,path*.93+t*.11));
   float emission=pow(sat(.47+.53*ripple),4.)*(.25+.75*plasma);
   float strength=exp(-path*.088)*(1.-smoothstep(20.,27.,len));
   value+=emission*strength;
   hot+=emission*strength*lat*lat;
  }
  power+=vec3(.208,.112,.44)*value*.45+blue*hot*.72;
 }
 // The pulse train is time-averaged. Do not strobe at the physical 161 Hz.
 float radius=.17+.096*h;
 float conic=hollow/radius;
 float flow=h*.93-t*2.+.18*d;
 float filament=fbm(vec2(d*4./radius,flow*.44));
 float strand=exp(-sq(conic*3.1))+.72*exp(-sq((conic-.68)*5.));
 float core=exp(-sq(conic*1.18));
 float fan=exp(-sq(conic*.57));
 float brightness=(.74+.26*sq(sin(flow*.7)))*exp(-h*.033)*smoothstep(.8,2.1,h);
 vec3 jets=(vec3(.32,.97,1.72)*core*(1.12+strand)+vec3(.074,.36,1.08)*fan)*(.31+filament);
 jets+=vec3(.46,.79,1.)*strand*1.74+.09*blue*exp(-conic*.42);
 power+=jets*brightness;
 if(r<1.25){
   float mu=sqrt(max(0.,1.-sq(r/1.236)));
   vec3 n=screen/1.236-rd*mu;
   float soft=noise3(n*8.6+noise3(n*3.+t*.035));
   vec3 star=vec3(.77,.94,1.26)*(.63+.52*mu+soft*.33);
   float spot=pow(abs(dot(n,magnetic)),19.);
   power=star+blue*(.88*spot+.2*mu)+jets*.35*brightness;
   bg*=smoothstep(1.1,1.25,r);
 }
 power+=.86*blue*exp(-abs(r-1.238)*11.);
 power+=blue*exp(-abs(p.y)*13.-abs(p.x)*.15)*.64;
 return bg+blue*flare+power*(1.-small*small);
}
