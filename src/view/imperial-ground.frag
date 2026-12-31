varying vec3 groundPos;
varying vec3 groundNormal;
uniform vec3 toSun;
uniform vec3 localEye;
uniform vec3 haze;
uniform vec3 ceiling;
uniform vec3 lowland;
uniform vec3 cliff;
uniform vec3 sunColor;
uniform vec3 fillColor;
uniform vec4 terrain;
uniform vec4 mood;
uniform vec4 craft;
uniform float stormLevel;
uniform float time;
uniform float radius;
uniform sampler2D randomMap;
uniform sampler2D siteDepth;
uniform sampler2D craftDepth;
uniform vec2 sunSlope;
const mat2 rotate=mat2(.8,.6,-.6,.8);
float grain(vec2 p){
 vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 return textureLod(randomMap,(i+f+.5)/256.,0.).r;
}
float fbm(vec2 p){
 float a=.51*grain(p);
 p=rotate*p*2.08;a+=.26*grain(p);
 p=rotate*p*2.06;a+=.132*grain(p);
 p=rotate*p*2.14;a+=.066*grain(p);
 return a+.033*grain(rotate*p*2.04);
}
float unitRange(float x){return clamp(x,0.,1.);}
vec2 atlasUV(vec2 uv,float page){
 if(mood.w!=4.)return uv;
 return vec2((uv.x+page)/3.,uv.y);
}
float coverage(vec2 uv,float h){
 float top=textureLod(siteDepth,uv,0.).x*1020.;
 return smoothstep(h+1.6,h+7.,top);
}
float visibility(vec3 p){
 float page=0.;
 if(mood.w==4.&&abs(p.x)>3265.){
  float origin=sign(p.x)*6530.;
  p.y+=(p.x-.5*origin)*origin/radius;
  p.x-=origin;
  page=origin<0.?1.:2.;
 }
 vec2 uv=(p.xz+sunSlope*p.y)/4096.+vec2(.45,.72)+.5/1024.;
 if(max(abs(uv.x-.5),abs(uv.y-.5))>.498)return 1.;
 // Four offset taps integrate silhouettes across a texel. Keep the
 // contact core sharp near foundations while softening tall structures.
 float h=max(-1.3,p.y);
 uv=atlasUV(uv,page);
 float level=textureLod(siteDepth,uv,0.).x*1020.;
 vec2 a=vec2(.871,.413)*(.83+smoothstep(42.,450.,level-h)*.648)/1024.;
 vec2 b=vec2(-a.y,a.x);
 if(mood.w==4.){a.x/=3.;b.x/=3.;}
 float shade=.4*coverage(uv,h)+.15*(coverage(uv+a,h)+coverage(uv-a,h)+coverage(uv+b,h)+coverage(uv-b,h));
 return 1.-shade*smoothstep(0.,.09,toSun.y);
}
// The cloud station floats over a wind-sheared layer of pink vapour. The
// geometry is only a depth limit. Probe the actual camera ray through the
// layer, with short sunward samples for shadows in each convective cell.
float venNoise(vec3 x){
 vec3 i=floor(x),f=fract(x);
 f=f*f*(3.-2.*f);
 vec2 p=i.xy+f.xy+i.z*vec2(37.,17.);
 return mix(textureLod(randomMap,(p+.5)/256.,0.).x,textureLod(randomMap,(p+vec2(37.5,17.5))/256.,0.).x,f.z);
}
vec3 cloudSea(vec3 p,vec3 v,float height,float day,float lightMask){
 // All coordinates are relative to the reference pressure level.
 float rayScale=1./max(.067,v.y);
 vec3 wind=time*vec3(19.,0.,5.8);
 float through=1.;
 vec3 scattered=vec3(0.);
 float halo=pow(max(0.,dot(-v,toSun)),8.);
 vec3 ref=vec3(p.x,height,p.z);
 vec3 shadowInk=vec3(.128,.033,.171);
 vec3 sunward=vec3(1.,.526,.462);
 vec3 phase=vec3(1.,.48,.29)*halo;
 vec3 offset=toSun*vec3(.0029,.0038,.0029)*77.;
 for(int i=0;i<18;i++){
  float u=(float(i)+.5)/18.;
  float y=-29.-u*384.;
  vec3 q=ref+v*((y-height)*rayScale);
  q.y=y;
  vec3 uv=(q+wind)*vec3(.0029,.0038,.0029);
  float large=venNoise(uv+vec3(0.,.61,u*.32));
  float billows=venNoise(uv*2.35+large+vec3(13.9,1.3,1.9)+wind*.00036);
  float lenses=venNoise(uv*6.28+billows*.9+vec3(1.7,-9.,12.2));
  float texture3=venNoise(uv*15.3+lenses+.00091*wind);
  float lumps=.5*large+.27*billows+.16*lenses+.07*texture3;
  float thick=smoothstep(.71,.90,lumps+.72*u)*smoothstep(.0,.11,u);
  if(thick>.001){
   float shadow=venNoise(uv+offset+vec3(0.,.61,u*.32));
   float exposed=clamp(.65+(large-shadow)*3.1+(billows-.5)*.49+(lenses-.5)*.47-u*.45,.0,1.2);
   vec3 tint=mix(shadowInk,vec3(.654,.168,.261),exposed*.58+.32*lumps);
   vec3 light=tint*(.21+.53*lightMask)+sunward*(.31+.47*halo)*exposed+phase*.21;
   float scatter=1.-exp(-thick*.382*min(3.,rayScale));
   scattered+=through*scatter*(light*day+shadowInk*.143+vec3(1.46,1.6,2.4)*mood.y*(.38+billows));
   through*=1.-scatter;
   if(through<.014)break;
  }
 }
 return scattered+shadowInk*through*(.29+day);
}
void main(){
 vec3 ray=localEye-groundPos;
 float dist=length(ray);vec3 view=ray/max(dist,.02);
 vec3 n=normalize(groundNormal);
 vec2 p=groundPos.xz;
 // The Ix freight cradle is a separate working elevator.
 if(mood.w==15.&&dot(p,p)<12769.)discard;
 float height=groundPos.y+dot(p,p)*(.5/radius);
 float climate=terrain.x;
 float seed=terrain.y;
 float wet=terrain.z;
 float density=terrain.w;
 vec2 drift=vec2(1.,-.28)*time;
 float sunlit=visibility(groundPos)*smoothstep(-.075,.037,toSun.y);
 vec2 uv=p+groundPos.y*vec2(.51,-.358);
 float broad=fbm(uv*.00183+seed*179.);
 float lightMask=1.-mood.x*.78*smoothstep(.35,.76,fbm(uv*.00049+drift*.0085+seed*384.));
 vec2 q=uv*.0127;
 float ridge=fbm(q+broad*3.1);
 float rock=fbm(uv*.077+ridge*2.3);
 vec2 dv=max(abs(dFdx(uv)),abs(dFdy(uv)));
 float footprint=max(dv.x,dv.y);
 float close=1.-smoothstep(.75,8.,footprint);
 float fines=mix(.5,fbm(uv*.64+rock),close);
 float grit=mix(.5,grain(uv*8.46),1.-smoothstep(.058,.49,footprint));
 vec2 perturb=textureLod(randomMap,(uv*.12+vec2(rock*.92,.0))/256.,0.).xy-.5;
 float slope=1.-n.y;
 float hard=smoothstep(.048,.48,slope+.25*ridge-.103);
 float diff=dot(n,toSun);
 vec3 albedo=mix(lowland,cliff,hard);
 vec2 basin=p+vec2(6530.,1050.);
 float royal=mood.w==4.?1.-smoothstep(.97,1.,max(abs(basin.x)/1310.,abs(basin.y)/856.)):0.;
 float water=wet*(1.-smoothstep(-1.25,1.9,height));
 // A twisted pair of ripples. Distance filtering is in world-space
 // metres per pixel, so the crests survive oblique orbital cameras.
 if(mood.w==2.){
  float seams=grain(vec2(q.x*.74,q.y*3.1)+fines*.21);
  float foamEdge=.057*sin(time*.78+rock*4.+p.x*.018);
  water=1.-smoothstep(-.79,-.08,height+foamEdge);
  albedo=mix(cliff,lowland,.33+.58*broad)*(.52+.28*ridge+.46*seams+.27*rock);
  n=normalize(n+vec3(perturb.x,0.,perturb.y)*(.053+.034*close));
 }else if(mood.w==3.){
  // Thin, wind-aligned hoarfrost exposes patches of the blue bedrock.
  float wind=fbm(uv*vec2(.0038,.046)+ridge*1.76);
  float frost=smoothstep(.367,.62,broad*.39+ridge*.25+.16*wind+fines*.116+rock*.22-.37*hard);
  float glaze=smoothstep(.50,.73,ridge*.49+.45*wind+.139*fines);
  albedo=mix(cliff*(.59+.69*rock),lowland*(.86+.44*wind),frost);
  albedo+=vec3(.047,.108,.174)*glaze*frost;
  n=normalize(n+vec3(perturb.x,.0,perturb.y)*(.26-.16*frost)*close);
 }else if(climate==0.){
  vec2 sheared=rotate*(p+vec2(151.*broad,105.*ridge));
  float flows=dot(sheared,vec2(.053,.102))+ridge*17.73+broad*13.92+2.8*rock;
  float fineWaves=cos(dot(p,vec2(4.21,9.12))+8.*rock+3.*fines);
  float nearRipple=fineWaves*(1.-smoothstep(.086,.74,footprint));
  float crest=(sin(flows)*(.023+.05*ridge)+.031*nearRipple)*(1.-smoothstep(8.,22.,footprint));
  float stratum=.5+.5*cos(height*.155+18.6*ridge+4.91*rock+6.78*broad);
  float dust=grain(vec2(q.x*.072+q.y*.38,q.y*1.38)+drift*.046+rock);
  float rise=smoothstep(120.,306.,height);
  float streaks=pow(max(0.,dust),2.)*smoothstep(.35,.65,broad);
  albedo=mix(lowland*(.756+.245*rock+.26*broad+.076*ridge+crest),cliff*(.665+stratum*.29+ridge*.61),unitRange(hard+rise*.66));
  albedo=mix(albedo,haze,.12*streaks);
  n=normalize(n+vec3(perturb.x*.052,.0,perturb.y*.051+nearRipple*.036+cos(flows)*.012));
 }else if(climate==4.){
  albedo=mix(lowland*1.15,cliff,smoothstep(.32,.68,.86*slope+.39*rock+.12*ridge));
 }else if(climate==7.&&mood.w==1.){
  float grid=grain(floor(p*.039));
  albedo=mix(albedo,lowland*(.62+.54*grid),.42);
 }else{
  float band=cos(.157*height+ridge*23.+6.2*rock);
  float woods=smoothstep(.41,.70,broad*.42+ridge*.31+.146*rock+.164*fines);
  float treeline=smoothstep(680.,1700.,height+215.*(ridge-.5))*mood.z;
  albedo=mix(albedo,albedo*vec3(.39,.451,.316),woods*.82*(1.-hard));
  albedo=mix(albedo,vec3(.43,.48,.54),treeline*(1.-hard)*(.47+.5*rock));
  if(wet>.5)albedo=mix(cliff*(.31+.46*rock),albedo,smoothstep(3.,74.,height));
  albedo*=.76+.28*ridge+.19*rock+.086*band*hard;
  n=normalize(n+vec3(perturb.x,0.,perturb.y)*(.24+.09*hard)*close);
 }
 if(mood.w==6.){
  // Snow blows clear on the compressed edges of the blue floes.
  float wind=fbm(uv*vec2(.033,.006)+ridge*1.1);
  float exposed=smoothstep(.35,.68,slope+.29*ridge+.25*wind+.11*rock);
  float edge=abs(fbm(uv*.0043+.061*ridge)-.493);
  float split=1.-smoothstep(.0,.034+.002*min(8.,footprint),edge);
  float joint=unitRange(split*(.53+.66*rock));
  vec3 ice=mix(vec3(.047,.285,.348),vec3(.436,.707,.831),ridge*.62+wind*.53);
  float melt=smoothstep(.38,.67,.53*wind+.6*broad-.29*joint);
  vec3 floe=mix(ice,lowland,melt)*(.83+.29*rock);
  floe*=1.-joint*.55*(1.-smoothstep(8.,55.,footprint));
  albedo=mix(floe,cliff*(.4+ridge+.2*rock),exposed);
  n=normalize(n+vec3(perturb.x,0.,perturb.y)*(.013+.092*joint+.051*exposed));
 }else if(mood.w==8.){
  float iris=fbm(uv*vec2(.004,.023)+broad*.29);
  float lawn=.67+.63*iris+.14*(fines-.5);
  albedo=mix(albedo,lowland*vec3(.91,1.,.86)*lawn,1.-smoothstep(97.,232.,height));
 }else if(mood.w==9.){
  float bloom=smoothstep(.39,.66,.63*ridge+.33*rock+.17*fines);
  albedo=mix(albedo,vec3(.194,.11,.217)*(.52+.92*ridge),bloom);
 }else if(mood.w==10.){
  float drift=smoothstep(736.,1830.,p.x+628.*broad+211.*ridge);
  float ripple=sin(p.x*.081+p.y*.145+8.*ridge);
  vec3 sand=vec3(.813,.594,.345)*(.76+.32*rock+.21*ridge+.051*ripple);
  albedo=mix(albedo,sand,drift);
 }else if(mood.w==11.){
  float centre=-450.+51.*sin(.0029*p.x)+18.*sin(.0053*p.x+.94);
  float channel=abs(p.y-centre);
  water=1.-smoothstep(90.,95.,channel+.76*rock);
  albedo=mix(lowland*vec3(.45,.46,.38),albedo,smoothstep(89.,111.,channel));
 }
 if(mood.w==13.||mood.w==14.){
  float basin=smoothstep(.22,.645,.47*ridge+.236*broad+.31*fines);
  float gravel=grain(uv*.329+ridge*.49);
  float salt=grain(uv*1.791+gravel);
  float grains=(.67*gravel+.4*salt-.31)*close;
  float seams=abs(grain(uv*.036+rock*.27)-.51);
  float split=1.-smoothstep(.0,.058+.003*min(8.,footprint),seams);
  float breccia=unitRange(.48*basin+.166*grains+.1*split+.42*hard);
  vec3 rhyolite=mix(lowland*1.1,cliff,breccia);
  albedo=rhyolite*(.84+.3*rock+.15*grit-.195*split*hard);
  n=normalize(n+vec3(perturb.x,0.,perturb.y)*(.079+.164*close+.096*breccia));
 }
 if(mood.z>.5&&height>84.){
  // Fissures run downhill across the high ranges. The lee of a ridge
  // holds snow longer than the sun-facing slab on its other side.
  float alpine=smoothstep(84.,393.,height)*(1.-smoothstep(27.,166.,footprint));
  vec2 folded=rotate*(p*.008+vec2(.00091,.00123)*height+vec2(.62*broad,.117*ridge));
  float ravine=abs(fbm(folded)*2.-1.);
  float divide=grain(folded*1.83+ridge*.39);
  float groove=smoothstep(.04,.44,ravine+.15*divide+.11*(rock-.5));
  float crag=unitRange(.6*rock+.46*ridge+.26*groove-.14);
  float snow=smoothstep(.86,1.37,.54*n.y-.19*diff+height*.00039+.39*crag);
  vec3 slate=mix(cliff*.75,albedo*1.39,.06+crag*.83);
  vec3 peaks=mix(slate,vec3(.69,.75,.81),snow*(.6+.31*ridge));
  albedo=mix(albedo,peaks*(.56+.31*groove+.42*crag),alpine);
  n=normalize(n+alpine*vec3(divide-.5,.14*(rock-.5),ridge-.5)*(.34+.68*hard));
 }
 albedo*=.799+.266*fines+.132*grit;
 float lambert=max(0.,dot(n,toSun));
 float day=smoothstep(-.2,.17,toSun.y);
 vec3 direct=sunColor*(.148+1.57*lambert)*lightMask*sunlit*(1.-.86*stormLevel);
 vec3 diffuse=fillColor*(.26+.54*max(n.y,0.))*(.108+.892*day);
 vec3 col=albedo*(diffuse+direct)*(.85+.21*ridge);
 if(mood.w==2.||mood.w==3.){
  float fres=pow(max(0.,1.-unitRange(dot(view,n))),3.);
  float fresnel=(.31+.64*ridge+.43*rock)*fres;
  col+=ceiling*(.073+.45*fresnel)*day;
  col+=sunColor*sunlit*pow(max(0.,dot(reflect(-view,n),toSun)),54.)*.24;
 }
 if(climate==8.){
  vec3 refl=reflect(-view,n);
  float shine=pow(max(0.,dot(refl,toSun)),38.)*.17;
  col+=ceiling*(.059+.17*rock)*pow(1.-unitRange(dot(view,n)),3.)+sunColor*shine;
 }
 water=max(water,royal);
 if(water>.0){
  vec2 ocean=p*vec2(.164,.276);
  vec2 wind=vec2(time*.213,time*.36);
  if(mood.w==11.)wind=vec2(-time*.397,time*.067);
  float waves=fbm(ocean*.28+wind*.53);
  float ripples=fbm(rotate*ocean+wind);
  float foam=fbm(ocean*.059+wind*.081+waves*1.7);
  float inshore=1.-smoothstep(102.,161.,length(p));
  float depth=1.-smoothstep(36.,240.,footprint);
  vec3 waveNormal=normalize(vec3((waves-.49)*.63+(fines-.5)*.045,1.,(ripples-.503)*.71));
  vec3 refl=reflect(-view,waveNormal);
  float fresnel=.069+.931*pow(1.-unitRange(dot(view,waveNormal)),4.);
  vec3 wash=mix(haze,ceiling,smoothstep(0.,.78,refl.y));
  vec3 abyss=mix(vec3(.009,.042,.062),vec3(.021,.097,.106),unitRange(.51+.47*foam+.32*waves));
  if(mood.w==5.){
   float reef=smoothstep(.27,.75,broad*.74+foam*.47);
   abyss=mix(vec3(.005,.051,.096),vec3(.023,.384,.343),reef*.81);
  }
  if(mood.w==7.){
   float oil=.5+.5*cos(ridge*16.+waves*6.+refl.y*5.2);
   abyss=mix(vec3(.014,.059,.078),vec3(.052,.073,.151),oil)*(.63+.39*waves);
  }
  if(mood.w==11.){
   abyss=mix(vec3(.032,.086,.084),vec3(.075,.163,.149),waves);
   fresnel*=.8;
  }
  float shine=pow(max(0.,dot(refl,toSun)),mix(87.,26.,smoothstep(.35,5.,footprint)));
  float cap=smoothstep(.678,.795,waves*.55+ripples*.26+foam*.19+inshore*.11)*depth;
  vec3 sea=mix(abyss,wash*(.53+.14*royal),fresnel)*(.54+.46*lightMask)*(.7+.4*ripples);
  sea+=vec3(.49,.57,.60)*cap+sunColor*shine*mix(1.62,.135,smoothstep(.3,4.,footprint))*sunlit;
  if(royal>0.){
   // Reflect the underside and rim of the overhanging court. Dark
   // stone and warm arcades break up in the wind-driven capillary waves.
   vec3 norm=normalize(mix(n,waveNormal,.27));
   vec3 skyRay=reflect(-view,norm);
   vec2 rim=basin+skyRay.xz*(370./max(.035,skyRay.y));
   float shadowWall=1.-smoothstep(.94,1.05,max(abs(rim.x)/774.,abs(rim.y)/553.));
   float facing=.085+.81*pow(1.-unitRange(dot(view,norm)),4.);
   vec3 arcade=mix(vec3(.036,.024,.016),vec3(.29,.178,.081),.32+.31*waves-.28*sin(.37*rim.x));
   vec3 mirror=mix(wash*.69,arcade,shadowWall);
   sea=mix(sea,mix(vec3(.012,.065,.067)*(.42+.64*ripples),mirror,facing),royal);
  }
  sea*=day*.97+.03;
  col=mix(col,sea,water);
 }
 if(climate==6.&&mood.w!=3.){
  float fissure=1.-smoothstep(.0,.021,abs(ridge-.52));
  float melt=smoothstep(.527,.724,broad)*smoothstep(169.,434.,length(p));
  col+=vec3(2.2,.285,.019)*fissure*melt*(.92+.08*sin(rock*25.+time));
 }
 if(mood.w==12.)col=cloudSea(groundPos,view,height,day,lightMask*(.41+.59*sunlit));
 // Soft projected hull shadow, including a growing penumbra as the
 // suspensor carries the aircraft off the ground.
 if(craft.w>.0){
  vec2 delta=p-craft.xy-toSun.xz*(height/max(.065,toSun.y));
  vec2 coord=.5+vec2(delta.x,-delta.y)*craft.z;
  if(max(abs(coord.x-.5),abs(coord.y-.5))<.5){
   float shadow=textureLod(craftDepth,coord,0.).a;
   col*=1.-craft.w*shadow*(.18+.82*sunlit);
  }
 }
 col+=mood.y*vec3(.17,.21,.32)*(.56+.44*n.y);
 // Most aerosols stay in the boundary layer. Looking down from high
 // altitude is clearer than looking across it toward a distant ridge.
 float thin=1.-smoothstep(1800.,12600.,localEye.y)*.57;
 float slant=dist*mix(1.,thin,smoothstep(.04,.69,view.y));
 float fog=1.-exp(-slant*slant*density*density);
 float veil=1.-exp(-slant*density*.416);
 fog=mix(fog,veil,.34);
 vec3 fogCol=haze*(.052+.948*day)+vec3(.14,.21,.33)*mood.y;
 float dusty=climate==0.?fbm(p*.00088+vec2(1.,.1)*time*.011):.54;
 fog=unitRange(fog*(1.+.179*(dusty-.45)*(1.-fog)));
 col=mix(col,fogCol,fog);
 if(mood.w==1.)col=vec3(dot(col,vec3(.23,.66,.11)));
 // Blend toward the oblique aerial radiance before the chart ends,
 // keeping far ridges out of the fading overlap with the orbit pass.
 float intoHaze=smoothstep(6800.,25400.,dist);
 vec3 distant=fogCol*mix(.68,.92,smoothstep(.04,.44,view.y));
 col=mix(col,distant,intoHaze*(1.-smoothstep(11800.,19500.,localEye.y))*(density>.0?.69:.0));
 float horizon=1.-smoothstep(18700.,34400.,dist);
 horizon*=1.-smoothstep(8650.,18600.,localEye.y);
 horizon*=1.-smoothstep(18300.,23700.,length(localEye.xz));
 gl_FragColor=vec4(max(col,vec3(0.)),horizon);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
}
