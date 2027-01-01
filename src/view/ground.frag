uniform sampler2D rocks;
#ifndef OPEN_OCEAN
uniform sampler2D stone;
uniform sampler2D lunar;
uniform sampler2D basins;
#endif
varying vec3 vEast;
varying vec3 vNorth;
#ifdef OPEN_OCEAN
const float planet=0.;
const float sea=1.;
const bool coast=false;
#else
uniform float planet;
uniform float sea;
uniform bool coast;
#endif
uniform float tClock;
uniform vec4 grWeather;
uniform vec4 grFog;
uniform float grDay;
uniform float grTime;
uniform float grKind;
uniform float grTerrain;
uniform float grFlash;
uniform float grMotion;
uniform vec3 grHaze;
uniform float fade;
uniform vec3 groundTint;
uniform vec3 hazeColor;
uniform float fogDensity;
uniform float extent;
varying vec2 vGround;
uniform vec3 anchor;
uniform vec3 direction;
uniform vec3 sunVec;
uniform float floating;
// x is elapsed display time scaled like the swell, y the wetted impulse
// and z the current collar radius. Dormant on land and in steady seas.
uniform vec3 splashWave;
uniform vec2 patchOffset;
uniform vec4 tideField;
varying vec3 vTerrain;
varying vec3 vTerrainWorld;
varying float vRidge;
float grain(vec2 x){return texture2D(rocks,x/256.).x;}
// Wave packets radiating from the engine bells and expanding buoyancy
// collar. Return radial slope and foam coverage. Reuse the ocean's local
// turbulence samples so the foam breaks up along ambient wave crests.
vec2 splashRings(float radius,float rough,float speck,float waves){
 float t=splashWave.x;
 float r=radius+.91*(rough-.5)+1.4*(waves-.5);
 float front=r-5.67-3.62*t;
 float train=r-splashWave.z-1.6*t;
 float swell=exp(-1.06*front*front);
 float rush=exp(-.73*train*train);
 float wave=sin(1.48*(r-5.67)-3.81*t)*swell;
 float chop=sin(3.21*(r-splashWave.z)-5.61*t)*rush;
 float lip=.41*rough+.26*waves+.33*speck;
 float bubbles=smoothstep(.35,.68,lip+.112*chop-.086*wave);
 float lace=1.-smoothstep(.06,.22,abs(lip+.047*wave-.47));
 float fringe=1.-smoothstep(.10,.51,abs(front+.14+.94*(lip-.49)));
 float froth=(.51*swell+.39*rush)*bubbles+.57*lace*fringe;
 return splashWave.y*vec2(.23*wave+.13*chop,froth);
}
// Rainfall disturbances in metres. A second offset lattice prevents a
// visible repetition as a ripple crosses the edge of its own cell.
vec2 ringlet(vec2 p,float t,float scale){
 vec2 q=p*scale;
 vec4 seed=texture2D(rocks,(floor(q)+.5)/256.);
 vec2 r=fract(q)-.5-(seed.xy-.5)*.51;
 float radius=length(r);
 float phase=fract(t+seed.z*2.);
 float dist=radius-.25*phase;
 float amp=smoothstep(.0,.13,phase)*(1.-smoothstep(.19,1.,phase));
 float ripple=sin(99.*dist)*exp(-175.*dist*dist)*amp;
 return r/max(radius,.001)*ripple*(1.-smoothstep(.19,.254,radius));
}
vec2 rainRings(vec2 p,float dist){
 float impact=grWeather.x*(1.-smoothstep(8.,51.,dist));
 if(impact<.01)return vec2(.0);
 float t=grTime*(grKind==3.?1.15:2.13);
 return (ringlet(p,t,1.14)+ringlet(p+2.55,t*1.24,2.1))*.29*impact;
}
float sand(vec2 xy){
 mat2 r=mat2(1.71,1.26,-1.26,1.71);
 float h=.49*grain(xy);xy=r*xy;
 h+=.25*grain(xy);xy=r*xy;
 h+=.15*grain(xy);xy=r*xy;
 h+=.074*grain(xy);xy=r*xy;
 return h+.036*grain(xy);
}
#ifdef OPEN_OCEAN
// Dead branches in the shared lighting pass still reference these functions.
vec3 grains(vec2 p){return vec3(.5);}
vec3 streetLights(vec2 p,float dist){return vec3(0.);}
float lakeCover(){return 1.;}
float molten(vec2 p){return 0.;}
#else
vec3 grains(vec2 p){
 // Rotated non-commensurate patches break up the repeating rock mosaic.
 vec2 s=texture2D(rocks,p/1493.).rg-.5;
 // On the Moon the grazing Sun can pick out even a faint repetition
 // of the fine normal map. Vary the sampling coordinates over a much
 // larger area and hand off to broad, irregular relief at long range.
 vec4 ridges=vec4(.5);
 vec4 slope=vec4(.5);
 if(planet==1.){
  ridges=textureLod(rocks,(p*.0161+vec2(.7,12.4))/256.,0.);
  slope=textureLod(rocks,(mat2(.81,.59,-.59,.81)*p*.037+ridges.gb*1.35)/256.,0.);
  p+=6.3*(ridges.xy-.5)+3.6*(slope.ba-.5);
 }
 vec3 a=texture2D(stone,(p+s*1.26)/15.).rgb;
 vec3 b=texture2D(lunar,mat2(.746,-.666,.666,.746)*p/31.33+vec2(.36,.6)).rgb;
 vec3 c=texture2D(stone,mat2(.46,.888,-.888,.46)*p/19.73+vec2(.11,.3)).rgb;
 vec3 fine=mix(mix(a,c,.51+.42*s.x),b,planet==1.?.43:.19);
 if(planet==1.){
  float remote=smoothstep(95.,485.,length(vTerrainWorld-cameraPosition));
  vec2 facet=.5+.103*(ridges.yz-.5)+.058*(slope.zw-.5);
  float regolith=.338+.108*(ridges.a-.5)+.036*(slope.r-.5);
  fine=mix(fine,vec3(facet,regolith),remote);
  if(vGround.x>.5){
   vec2 atSite=vTerrain.xz-vec2(200.,15.);
   float radius=length(atSite);
   float outer=smoothstep(455.,570.,radius);
   vec2 warped=atSite+15.*(ridges.gb-.5)+3.6*(slope.rg-.5);
   vec3 big=texture2D(basins,warped/5237.+.32).rgb;
   mat2 twist=mat2(.8,.6,-.6,.8);
   vec3 small=texture2D(basins,twist*(atSite+3.*(slope.zw-.5))/1171.+.147).rgb;
   vec2 normal=(big.xy-.5)*.96+twist*(small.xy-.5)*.62;
   float albedo=(.63*big.z+.37*small.z)*1.64;
   fine.rg+=normal*outer;
   fine.b*=mix(1.,albedo,outer);
  }
 }
 return fine;
}
// Antialias parcel, boulevard and highway lights as their spacing falls
// below a pixel. Brightness is integrated across the pixel footprint.
float roadLine(vec2 a,float w){
 vec2 pixel=max(fwidth(a),vec2(.0001));
 vec2 h=min(vec2(.49),pixel*.63+vec2(w));
 vec2 strength=(1.-smoothstep(vec2(0.),h,abs(fract(a)-.5)))*w/h;
 return max(strength.x,strength.y);
}
vec3 streetLights(vec2 p,float dist){
 float r=length(p);
 vec2 n=texture2D(rocks,p/46500.).gb;
 vec2 q=p+(n-.5)*223.*smoothstep(1020.,2340.,r);
 vec2 city=q/vec2(102.,96.);
 float grid=roadLine(city,.022);
 float trunk=roadLine(city/4.7+vec2(.041,.35),.019);
 vec2 curve=mat2(.94,.342,-.342,.94)*p;
 float arterial=roadLine((curve+138.*n)/vec2(1268.,957.)+vec2(.043,.39),.0063);
 float frontage=texture2D(rocks,p/1174.).r;
 float lamp=smoothstep(.31,.79,frontage);
 float deck=smoothstep(62.,122.,r);
 float spark=grid*(.17+.74*lamp)+trunk*.54+arterial*.77;
 float edge=abs(p.y+421.+smoothstep(970.,2220.,r)*537.*(n.x-.5));
 float banks=smoothstep(115.,147.,edge);
 float land=banks*smoothstep(.17,.55,n.y+.16*n.x);
 vec3 tint=mix(vec3(1.,.418,.121),vec3(.69,.85,.98),smoothstep(.55,.74,n.x));
 vec3 lights=tint*(spark+.084*lamp)*land*deck;
 lights+=vec3(.93,.51,.21)*exp(-abs(edge-136.)*.119)*(.52+.28*frontage);
 // The central boulevard has regularly spaced lanterns and a median.
 float boulevard=max(exp(-abs(abs(p.x)-14.77)*.51),exp(-abs(abs(p.y)-12.8)*.49));
 lights+=vec3(1.,.51,.19)*boulevard*smoothstep(15.,25.,r)*(.14+.53*lamp)*banks;
 return lights*(.047+.73*(1.-grDay))*(1.-.49*grWeather.y)*(1.-smoothstep(5400.,15400.,dist));
}
float lakeCover(){return 1.-smoothstep(.015,.38,vGround.x);}
float molten(vec2 p){
 float rift=sand(p*.021+1.96*sand(p*.012));
 float glow=1.-smoothstep(.002,.021,abs(rift-.55));
 return glow*smoothstep(.34,.61,sand(p*.004));
}
// The near mesh carries the same terrain datum that drives flight radar.
// Wind streaks and sediment layers follow the slope of that mesh.
// The Bagnold dunes have broad, curving crests and a much finer second
// set of ripples. Shift and break both sets with the local sand cover.
// Attenuate each separately as the camera rises past its resolution.
float duneRelief(vec2 p,float hill,float silt,float grit){
 vec2 q=mat2(.921,-.389,.389,.921)*p;
 vec2 lee=texture2D(rocks,(q*vec2(.17,.24)+vec2(16.2,38.1))/256.).gb-.5;
 vec2 eddy=texture2D(rocks,(q*vec2(.56,.29)+1.4*lee+vec2(73.,29.))/256.).ba-.5;
 float cover=smoothstep(.22,.68,.26*hill+.35*silt+.39*(lee.y+.5));
 float drift=q.x*2.094+13.*hill+5.7*lee.x+1.6*eddy.x+1.32*silt;
 float broad=sin(drift+.37*sin(drift+.66))*(1.-smoothstep(.42,1.94,fwidth(drift)));
 float ripple=dot(q,vec2(43.6,9.3))+8.7*lee.y+6.84*eddy.x+4.1*silt+.59*grit;
 float small=sin(ripple)*(1.-smoothstep(.45,1.84,fwidth(ripple)));
 return (.17+.78*cover)*(.64*broad+(.59+.34*broad+.28*eddy.y)*small);
}
vec3 proceduralSoil(vec2 p,float hill,float crest,float silt,float grit,float valley){
 float slope=smoothstep(.006,.16,vGround.y);
 float level=vGround.x+4.4*(hill-.5)+.87*silt;
 // Let the beds of Mars and sedimentary worlds dip and fold across a
 // hillside. Purely periodic elevation bands read as a contour overlay.
 if(planet==23.||coast&&(planet==28.||planet==31.)){
  vec2 fold=texture2D(rocks,(p*vec2(.0016,.0023)+crest*.32)/256.).gb-.5;
  level+=fold.x*64.+fold.y*23.+(hill-.5)*8.+dot(p,vec2(.038,-.023));
 }
 float band=sin(level*.71+sin(level*.173)*1.13+crest)*.44+sin(level*1.72+grit)*.16;
 band*=1.-smoothstep(.42,3.8,fwidth(level));
 band+=.27*sin(level*.083+2.7*crest+hill)*(1.-smoothstep(7.,42.,fwidth(level)));
 float strata=smoothstep(-.53,.61,band+.6*(hill-.5));
 if(planet==23.||coast)strata=mix(strata,.43*hill+.35*silt+.22*crest,.31+.24*slope);
 float wind=0.;
 if(planet==23.||planet==25.||planet==28.)wind=duneRelief(p,hill,silt,grit)*(1.-slope);
 vec3 col;
 if(planet==23.){
  // Oxide-rich dust collects under the ragged edges of the canyon beds.
  vec3 sandflat=mix(vec3(.286,.067,.028),vec3(.69,.31,.117),.72*crest+.28*hill);
  vec3 outcrop=mix(vec3(.081,.032,.024),vec3(.432,.137,.051),strata);
  float bed=clamp(slope+.76*smoothstep(.49,.74,hill+.16*grit),0.,1.);
  col=mix(sandflat*(1.+.139*wind),outcrop,bed);
  col=mix(col,vec3(.622,.321,.184),.39*smoothstep(.61,.74,silt*.6+grit*.4));
 }else if(planet==24.){
  // Flat basalt slabs broken by dark, weathered seams.
  float face=sand(p*.22+hill*.91)-.48;
  float width=min(.17,fwidth(face));
  float cracks=1.-(.032/(width+.032))*(1.-smoothstep(.002,.032+width,abs(face)));
  vec3 basalt=mix(vec3(.138,.083,.05),vec3(.56,.35,.157),strata*.6+.4*crest);
  col=mix(vec3(.078,.039,.019),basalt,cracks);
  col*=.9+.43*hill;
 }else if(planet==25.){
  float dune=sand(p*vec2(.0021,.021)+vec2(1.6*crest,.15*hill));
  vec3 organics=mix(vec3(.077,.044,.022),vec3(.417,.205,.065),smoothstep(.3,.72,dune));
  vec3 bank=mix(vec3(.33,.209,.118),vec3(.6,.395,.207),silt);
  col=mix(organics*(1.+wind*.1),bank,slope*.77+.13*grit);
  col=mix(col,vec3(.0068,.0047,.0024),lakeCover());
 }else if(planet==21.||planet==26.||planet==27.||planet==29.){
  vec2 flow=p*vec2(.006,.042)+vec2(hill*1.55,crest*.71+silt*.072);
  float seam=abs(sand(flow)-.49);
  float glaze=smoothstep(.003,.043,seam);
  vec3 snow=mix(vec3(.392,.562,.765),vec3(.85,.935,.988),valley);
  vec3 mineral=planet==26.?vec3(.547,.24,.13):planet==27.?vec3(.284,.365,.556):groundTint*.46;
  float crust=smoothstep(.38,.682,crest*.49+.39*hill+.12*silt-.18*slope);
  if(planet==29.){
   // Exposed blue ice in the shear zones below the snow line.
   float line=sand(flow*.31+1.2*hill);
   mineral=mix(groundTint*vec3(.11,.29,.46),groundTint*.64,smoothstep(.29,.64,line));
   crust*=.3+.7*smoothstep(.013,.18,abs(line-.472));
  }
  col=mix(mineral,snow,crust);
  col=mix(col*.47+vec3(.025,.069,.101),col,.37+.63*glaze);
  col*=.91+.11*silt+.07*grit;
 }else if(planet==22.){
  float glint=smoothstep(.66,.83,.49*grit+.51*hill);
  col=mix(vec3(.022,.026,.031),vec3(.19,.198,.225),valley);
  col+=vec3(.184,.096,.043)*strata*slope+.21*glint;
 }else if(planet==31.){
  // Pale feldspar ledges above dark, sediment-filled volcanic valleys.
  float shelf=smoothstep(.31,.67,crest*.37+.48*hill+.15*silt);
  vec3 gravel=mix(vec3(.043,.047,.05),groundTint*vec3(.32,.23,.17),valley);
  vec3 shale=mix(vec3(.172,.114,.092),vec3(.54,.437,.325),strata);
  col=mix(gravel,shale,clamp(shelf*.79+slope*.4,0.,1.));
  col*=.92+.19*grit;
 }else if(planet==32.){
  // A darker mafic crust with thin, rust-coloured mineral bands.
  float vein=sand(p*vec2(.02,.06)+vec2(.64*hill,1.3*crest));
  float rust=smoothstep(.53,.73,vein*.71+.29*silt);
  vec3 slate=mix(vec3(.036,.039,.051),vec3(.204,.176,.173),valley);
  col=mix(slate+groundTint*.072*strata,vec3(.421,.153,.064),rust*.84);
 }else if(planet==28.){
  vec3 plateau=groundTint*vec3(.63,.53,.42);
  vec3 beds=mix(vec3(.145,.076,.057),vec3(.48,.266,.143),strata);
  col=mix(plateau,beds,clamp(.24+slope+.57*hill,0.,1.))*(1.+wind*.094);
 }else{
  vec3 rock=planet==30.?vec3(.041,.032,.037):groundTint;
  float shatter=smoothstep(.12,.52,abs(silt-.5)*1.7+.3*grit);
  col=rock*(.147+.38*crest+.246*valley+.16*shatter);
  col=mix(col,col*.44+vec3(.013,.012,.014),slope*.49);
 }
 return col;
}
#endif
// Wavelets become unresolvable at grazing angles. Keep progressively
// longer wind streaks in the reflection as the footprint on the sea grows.
vec2 seaNormal(vec2 p){
 vec2 wind=normalize(tideField.xz+vec2(1e-8,0.));
 mat2 axes=mat2(wind,vec2(-wind.y,wind.x));
 vec2 q=p*axes;
 vec2 flow=vec2(-tClock,.08*tClock);
 vec2 longSea=texture2D(rocks,(q*vec2(.007,.008)+flow*.027)/256.).rg-.5;
 vec2 crossSea=texture2D(rocks,((q+vec2(.4,-.79)*q.yx)*.018+flow*.08)/256.).ba-.5;
 vec2 swell=texture2D(rocks,(q*vec2(.037,.021)+flow*.12+longSea*1.7+crossSea)/256.).gb-.5;
 vec2 rough=texture2D(rocks,(q*vec2(.21,.089)+flow*.46+swell*1.2)/256.).rg-.5;
 vec2 chop=texture2D(rocks,(q*vec2(1.71,.89)+flow*1.11+rough)/256.).ba-.5;
 vec2 capillary=texture2D(rocks,(q*vec2(8.9,5.1)+flow*3.4+chop)/256.).gb-.5;
 vec2 slope=.143*longSea+.216*crossSea+.26*swell+.369*rough+.367*chop+.29*capillary;
 return axes*(slope*vec2(1.,.72));
}
// White water collects on the steep face of a crest, then persists
// briefly in the lee. Mip filtering removes the bubble texture first.
float whiteWater(vec2 p,float rough,float speck,float waves,float dist){
 float wind=grWeather.y;
 vec2 q=mat2(.933,-.36,.36,.933)*p;
 float crests=sin(q.x*.1361-1.155*tClock+.41*(rough-.5));
 float after=sin(q.x*.1361-1.155*tClock+.53+.74*waves);
 vec2 drive=q-vec2(1.51,-.47)*tClock;
 float packet=texture2D(rocks,drive*vec2(.022,.031)/256.).b;
 vec2 broken=texture2D(rocks,drive*vec2(.73,.24)/256.).xy;
 float streak=texture2D(rocks,(drive*vec2(3.21,.97)+broken*1.72)/256.).g;
 float lift=.82*vRidge+.18*(.5+.5*crests);
 float breakage=.35*broken.x+.19*broken.y+.15*rough+.09*streak+.03*speck+.19*packet;
 float lip=smoothstep(.765,.921,lift+.32*(breakage-.48)+.124*wind);
 float retreat=smoothstep(.49,.97,after)*smoothstep(.52,.81,vRidge);
 float gaps=smoothstep(.395,.676,breakage+.086*wind);
 float fringe=1.-smoothstep(.005,.162,abs(.24*rough+.59*streak+.17*waves-.41));
 float foam=lip*(.14+.68*gaps)+retreat*fringe*gaps*.44;
 return foam*(.53+.47*wind)*(1.-smoothstep(148.,630.,dist));
}
// Look through the unlit, deep face of a distant tidal bore. Project the
// falling foam down its side in metres so it stays legible at grazing angles.
vec4 tidalFace(vec2 p,float day,float dist){
 float mask=smoothstep(.031,.28,vRidge)*smoothstep(80.,315.,dist);
 if(mask<.001)return vec4(0.);
 vec2 across=normalize(vec2(-tideField.z,tideField.x)+vec2(1e-8,0.));
 vec2 q=vec2(dot(p,across),vTerrain.y*2.53);
 float mip=clamp(log2(max(.01,dist*.00019)),0.,2.);
 vec3 eddy=textureLod(rocks,(q*vec2(.004,.006)+vec2(.008,-.013)*tClock)/256.,mip).rgb;
 vec3 flow=textureLod(rocks,(q*vec2(.017,.011)+vec2(.025,.11)*tClock+eddy.rg*1.72)/256.,mip).rgb;
 vec3 fall=textureLod(rocks,(q*vec2(.062,.043)+vec2(.051,.39)*tClock+flow.gb*2.7)/256.,mip).rgb;
 vec3 foam=textureLod(rocks,(q*vec2(.185,.146)+vec2(-.16,.83)*tClock+fall.rg*2.2)/256.,mip+.25).rgb;
 float rill=dot(vec4(eddy.b,flow.r,fall.b,foam.r),vec4(.17,.33,.32,.18));
 float line=vRidge+.38*(rill-.5)+.07*(fall.g-.5);
 float white=smoothstep(.562,.877,line);
 float plume=smoothstep(.42,.745,rill+.15*line);
 vec3 deep=vec3(.0019,.011,.021);
 vec3 face=mix(deep,vec3(.018,.117,.145),rill*rill+line*.11);
 face+=vec3(.056,.137,.15)*plume*plume*line;
 face=mix(face,vec3(.49,.763,.866)*(.58+.92*foam.b),white*(.66+.34*plume));
 return vec4(face*(.08+.92*day),mask);
}
vec3 openWaterColor(vec2 p,float silt,float grit){
 float chop=sand(p*.6+vec2(tClock*.62,.0)+silt);
 vec3 water=mix(vec3(.001,.018,.036),vec3(.009,.082,.14),chop);
 return water+vec3(.014,.049,.043)*smoothstep(.61,.79,chop+grit*.117);
}
vec3 mixGround(){
 vec2 p=vTerrain.xz+patchOffset;
 vec2 broad=planet>=11.?p:(anchor.xz+p);
 float hill=sand(broad*.013);
 float crest=sand(broad*.0019+2.7*hill);
 float silt=sand(p*.52+hill*1.72);
 float grit=sand(p*7.8+silt*.67);
 float dust=grain(p*48.);
#ifdef OPEN_OCEAN
 vec3 col=openWaterColor(p,silt,grit);
#else
 float valley=smoothstep(.22,.6,crest*.7+hill*.35);
 float crag=abs(2.*silt-1.);
 vec3 col;
 if(planet>=20.){
  col=proceduralSoil(p,hill,crest,silt,grit,valley);
  if(planet>=28.&&planet!=30.){
   float chop=sand(p*.43+vec2(tClock*.62,.0)+silt);
   vec3 surf=mix(vec3(.001,.017,.041),vec3(.011,.096,.135),chop);
   if(coast)surf+=vec3(.014,.049,.043)*smoothstep(.61,.79,chop+grit*.117);
   else surf+=vec3(.35,.47,.51)*smoothstep(.72,.89,chop+grit*.12);
   col=mix(col,surf,lakeCover());
  }
 }else if(planet==3.){
  float lava=smoothstep(.29,.83,silt*.72+grit*.28);
  vec3 sulfur=mix(vec3(.185,.044,.017),vec3(.64,.354,.083),valley);
  float rock=smoothstep(.165,.52,crag+hill*.33+max(.0,grit-.46)*1.25);
  vec3 basalt=mix(vec3(.038,.024,.021),vec3(.214,.113,.053),crest);
  col=mix(sulfur,basalt,rock*.85);
  col=mix(col,vec3(.59,.427,.18),.6*smoothstep(.47,.80,crest+crag*.3));
  float molten=pow(max(0.,1.-abs(hill-.486)*43.),3.)*smoothstep(.41,.69,silt)*smoothstep(98.,231.,length(p))*(1.-smoothstep(440.,900.,length(p)));
  col+=vec3(.62,.095,.01)*molten;
 }else if(planet==4.){
  float line=abs(sand(p*vec2(.007,.03)+silt*.31)-.52);
  float stress=abs(sand(p*vec2(.076,.29)+1.2*hill)-.513);
  col=mix(vec3(.43,.58,.73),vec3(.84,.923,.986),valley);
  col=mix(vec3(.38,.172,.074),col,smoothstep(.002,.047,line));
  col*=mix(vec3(.38,.62,.77),vec3(1.),smoothstep(.0,.027,stress));
 }else if(planet==11.){
  float chop=sand(p*vec2(.43,.88)+vec2(.34,-.19)*tClock+silt*.35);
  float foam=smoothstep(.768,.944,chop+grit*.11+.068*vRidge);
  col=mix(vec3(.001,.014,.026),vec3(.008,.066,.094),chop);
  col+=vec3(.114,.23,.277)*foam;
  col=mix(col,vec3(.012,.141,.174),.85*vRidge);
 }else if(planet==13.){
  // Cut sandstone beds remain level across slopes. Wind ripples are
  // strongest on the flatter sand fans at the foot of the scarps.
  float depth=vTerrain.y+.87*hill+.86*silt+5.9*crest;
  float terrace=sin(.71*depth+sin(.088*depth)*2.1)*.39+.22*sin(.106*depth)+.22*sin(1.7*depth+grit);
  float grainBed=smoothstep(-.4,.51,terrace*.66+hill-.52);
  float sandflat=1.-smoothstep(220.,920.,vTerrain.y);
  float ripple=duneRelief(p,hill,silt,grit)*sandflat;
  col=mix(vec3(.137,.032,.014),vec3(.572,.222,.063),grainBed);
  col=mix(col,vec3(.625,.35,.157),sandflat*(.36+.45*crest));
  col*=.88+.14*ripple+.22*grit;
 }else if(planet<0.){
  col=mix(vec3(.073,.051,.056),vec3(.38,.185,.094),valley);
  col=mix(col,vec3(.41,.364,.327),smoothstep(.54,.71,crest));
 }else if(planet==0.){
  col=mix(vec3(.076,.124,.045),vec3(.252,.218,.088),hill);
  col=mix(col,vec3(.035,.076,.027),smoothstep(.35,.52,crest+crag*.22));
  if(grTerrain==1.){
   float snow=smoothstep(.21,.56,hill*.59+crest*.33+.26*grit-.38*crag);
   col=mix(vec3(.164,.159,.147),vec3(.724,.836,.944),snow);
  }else if(grTerrain==2.){
   col=mix(vec3(.019,.016,.018),vec3(.194,.116,.073),.37*crest+.41*hill+.22*grit);
   col*=.76+.41*silt+.27*crag;
  }else if(grTerrain==3.){
   vec2 road=abs(p);
   float radius=length(p);
   float lane=min(road.x,road.y);
   vec2 bond=abs(fract(p*.59)-.5);
   float seam=smoothstep(.481,.499,max(bond.x,bond.y));
   vec3 slab=vec3(.21,.225,.231)*(1.-seam*.52);
   float walkway=min(abs(road.x-17.8)-4.5,abs(road.y-12.4)-3.);
   float promenade=min(walkway,abs(radius-22.)-4.);
   col=mix(col,slab,1.-smoothstep(-.1,.09,promenade));
   if(road.x>83.){
    vec2 blocks=abs(mod(p,vec2(51.,48.))-vec2(25.5,24.));
    float alley=min(blocks.x,blocks.y);
    vec3 surface=mix(vec3(.029,.031,.038),slab*.74,smoothstep(4.5,4.7,alley));
    surface+=vec3(.512,.439,.238)*(1.-smoothstep(.082,.124,alley));
    float distant=smoothstep(160.,480.,radius);
    vec3 parcel=vec3(.058,.071,.089)*(.35+1.09*hill+.42*grit);
    col=mix(col,surface,1.-smoothstep(8.,10.,alley));
    col=mix(col,parcel,distant);
   }
   if(lane<11.3||radius<18.3){
    float marking=1.-smoothstep(.076,.124,min(abs(lane-10.67),abs(lane-5.22)));
    float centre=1.-smoothstep(.051,.138,abs(lane-.14));
    float gap=smoothstep(18.,19.,radius);
    vec3 asphalt=vec3(.038,.041,.046)*(.84+.37*grit);
    vec3 paint=vec3(.84,.89,.93)*marking+vec3(.768,.443,.082)*centre;
    col=asphalt+paint*gap;
   }
   float pad=1.-smoothstep(.117,.16,abs(radius-15.56));
   col+=vec3(.92,.56,.154)*pad;
   vec2 lamp=vec2(road.x-14.77,mod(p.y+14.5,21.)-10.5);
   col+=vec3(.972,.635,.252)*exp(-dot(lamp,lamp)*.064)*smoothstep(-224.,-216.,p.y)*(1.-smoothstep(-24.,-16.,p.y));
  }
  if(sea>.5)col=openWaterColor(p,silt,grit);
 }else{
  vec3 tones=planet==1.?vec3(.175,.166,.163):planet==5.?vec3(.4,.36,.33):vec3(.19,.178,.166);
  col=tones*(.32+.79*crest+.33*valley);
  if(planet==1.&&vGround.x>.5){
   vec2 ring=vTerrain.xz-vec2(200.,15.);
   float edge=length(ring)+17.*(crest-.5);
   float inner=smoothstep(425.,530.,edge)*(1.-smoothstep(545.,621.,edge));
   float debris=sand(ring*.023+hill);
   col*=vec3(1.48,1.52,1.48)*(1.02-.4*inner+.53*(debris-.5));
  }
 }
#endif
 col*=.55+.43*silt+.24*grit+.29*dust;
 col*=mix(.48,1.05,smoothstep(.04,.77,hill*.38+grit*.62));
 if(sea<.5){
  float soil=clamp(grains(p).b*2.9,.18,1.58);
  float overprint=grKind>0.?.56:planet>=20.?.49:planet==13.?.46:.31;
  float soilGrain=mix(soil*soil,1.,overprint)*(1.-grWeather.x*.32);
  col*=coast?mix(soilGrain,1.,lakeCover()):soilGrain;
 }
 return col;
}
