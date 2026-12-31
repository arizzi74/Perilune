varying vec3 vRay;
varying vec2 vScreen;
uniform vec3 eye;
uniform mat3 moment;
uniform vec3 light;
uniform vec3 axisX;
uniform vec3 axisY;
uniform vec3 axisZ;
uniform vec3 hazeRGB;
uniform vec3 skyRGB;
uniform vec3 bedRGB;
uniform vec3 rockRGB;
uniform vec4 planetInfo;
uniform float c;
uniform float altitude;
uniform float airTop;
uniform float radius;
uniform float simTime;
uniform float exposure;
uniform float dustFlash;
uniform bool detail;
uniform sampler2D randomMap;
uniform int shadowCount;
uniform vec4 shadowSource;
uniform vec4 casters[4];
uniform vec4 foregroundA;
uniform vec4 foregroundB;
uniform vec4 satelliteA;
uniform vec4 satelliteB;
const mat3 twist=mat3(.00,.8,.60,-.8,.36,-.48,-.60,-.48,.64);
const mat2 spin=mat2(.8,.6,-.6,.8);
float sat(float x){return clamp(x,0.,1.);}
float noise(vec3 p){
 vec3 f=fract(p);vec3 i=floor(p);
 f=f*f*(3.-2.*f);
 vec2 a=i.xy+f.xy+vec2(37.,17.)*i.z;
 return mix(textureLod(randomMap,(a+.5)/256.,0.).x,textureLod(randomMap,(a+vec2(37.5,17.5))/256.,0.).x,f.z);
}
float terrain(vec3 p){
 float value=.502*noise(p);
 p=twist*p*2.08; value+=.26*noise(p);
 p=twist*p*2.13; value+=.13*noise(p);
 p=twist*p*2.09; value+=.066*noise(p);
 if(detail){
  p=twist*p*2.15;value+=.032*noise(p);
  value+=.016*noise(twist*p*2.1);
 }else value+=.024;
 return value;
}
float fine(vec2 p){
 vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 return textureLod(randomMap,(i+f+.5)/256.,0.).r;
}
float vapor(vec2 p){
 float a=.5*fine(p);
 p=spin*p*2.08; a+=.26*fine(p);
 p=spin*p*2.04; a+=.134*fine(p);
 p=spin*p*2.13; a+=.067*fine(p);
 p=spin*p*2.13; a+=.036*fine(p);
 return a;
}
vec3 skyColor(vec3 ray,vec3 up,float mu,float level){
 float y=clamp(dot(up,ray),-.25,1.);
 float sun=max(0.,dot(ray,light));
 float day=smoothstep(-.18,.16,mu);
 float sunWidth=length(ray-light);
 float wide=pow(sun,6.);
 vec3 sky=mix(hazeRGB,skyRGB,1.-exp(-3.14*max(0.,y)));
 if(planetInfo.w==4.)sky=mix(sky,vec3(.056,.146,.19),smoothstep(.011,.425,y));
 vec3 warm=mix(vec3(1.,.51,.19),vec3(1.,.93,.84),smoothstep(.0,.5,mu));
 float cover=planetInfo.z;
 if(cover>.02&&y>-.02){
  // Project a cloud sheet along the view ray and advect three scales
  // with independent winds. Coordinates remain planet fixed in a turn.
  vec3 east=cross(up,vec3(.01,1.,.02));
  vec3 north=normalize(cross(east,up));
  vec2 slope=vec2(dot(ray,east),dot(ray,north))/(.11+max(0.,y));
  vec2 wind=vec2(simTime*.0036,simTime*.00081);
  vec2 plane=slope*(cover>.66?1.86:1.04)+up.yz*radius/5500.+planetInfo.y*156.;
  float cirrus=vapor(plane*vec2(.72,2.1)+wind*1.67);
  float mask=vapor(plane*.84+wind+cirrus*.72);
  float deep=smoothstep(.69-cover*.54,.843-cover*.37,mask+.106*cirrus);
  if(detail){
   float curl=vapor(plane*4.3+wind*3.84+mask*4.95);
   deep=mix(deep,smoothstep(.53-cover*.44,.943-cover*.388,mask+curl*.13),.44);
   cirrus=mix(cirrus,curl,.32);
  }
  float opacity=mix(smoothstep(.31,.67,cirrus)*.28,.97,deep)*smoothstep(-.016,.226,y);
  vec3 silver=mix(hazeRGB*1.047,vec3(.96,.96,.93),.36);
  vec3 floorRGB=mix(skyRGB*.92,vec3(.156,.208,.248),smoothstep(.66,1.,cover));
  vec3 cloud=mix(silver,floorRGB,deep*(.24+.87*cirrus));
  cloud+=.081*(cirrus-.42)+(.53*wide+.63*dustFlash)*deep;
  if(planetInfo.w==2.){
   vec3 mauve=mix(vec3(.325,.125,.238),vec3(.961,.542,.432),sat(.77*mask+.58*cirrus));
   float seam=smoothstep(.16,.71,deep+wide*.49);
   cloud=mix(mauve*1.14,mauve*vec3(.48,.37,.67),seam*cirrus);
   cloud+=vec3(1.,.56,.31)*wide*(.36+.73*mask)+vec3(.45,.44,.67)*dustFlash*deep;
  }
  if(planetInfo.w==4.)opacity*=.108;
  sky=mix(sky,cloud,opacity*(1.-smoothstep(2900.,12500.,altitude)));
 }
 float crepuscular=smoothstep(-.13,.052,mu)*(1.-smoothstep(.06,.32,mu));
 sky=mix(sky,sky*warm*(1.+.22*wide),crepuscular);
 // Tinted forward scattering dominates when the star looks through
 // several scale heights. A dry horizon and an ocean deck grade differently.
 float arid=planetInfo.x==0.?1.:.52;
 float afterglow=crepuscular*arid;
 float horizon=exp(-abs(y)*5.);
 vec3 dust=mix(vec3(.655,.283,.084),vec3(1.,.51,.151),wide);
 sky=mix(sky,dust*(.62+.43*horizon+.21*wide),afterglow*.84);
 sky*=mix(vec3(.029,.05,.083),vec3(1.),day);
 vec3 beam=mix(warm,vec3(1.,.581,.201),afterglow);
 sky+=beam*day*(.184*wide+.29*pow(sun,51.)+.352*pow(sun,510.));
 // Long-wave multiple scattering about the bright source in low dust.
 sky+=afterglow*vec3(.29,.128,.057)*pow(max(0.,sun),5.)*horizon;
 float starWidth=clamp(shadowSource.x,.0021,.04);
 float core=1.-smoothstep(starWidth*.86,starWidth*1.24,sunWidth);
 if(planetInfo.w==1.){
  float ir=dot(sky,vec3(.24,.62,.14));
  sky=vec3(mix(ir,1.,.25*day));
  sky=mix(sky,vec3(.018),1.-smoothstep(.016,.0178,sunWidth));
 }else sky+=core*day*vec3(1.7,1.53,1.43);
 return sky*(1.-.75*level)+dustFlash*vec3(.101,.143,.20);
}
float satelliteCone(vec3 ray,vec4 s){
 if(s.w<=0.||dot(ray,s.xyz)<0.)return 0.;
 return 1.-smoothstep(s.w*.96,s.w*1.04,length(cross(ray,s.xyz)));
}
float eclipse(vec3 p){
 float e=1.;
 for(int i=0;i<4;i++){
  if(i>=shadowCount)break;
  vec3 ray=normalize(light-p*shadowSource.y);
  vec3 v=casters[i].xyz-p;
  float t=dot(ray,v);
  if(t>0.){
   float pen=max(.00001,t*shadowSource.x);
   e*=mix(1.,smoothstep(casters[i].w-pen,casters[i].w+pen,length(v-ray*t)),sat(casters[i].w/pen));
  }
 }
 return e;
}
// Crater rims follow the illumination of the actual star. Three-dimensional
// cells avoid a wrap seam or a pinched cap near either lunar pole.
float craterField(vec3 point,vec3 sunward){
 vec3 cell=floor(point);
 vec3 stagger=vec3(noise(cell),noise(cell+21.4),noise(cell-11.8))-.5;
 vec3 local=fract(point)-.5-stagger*.27;
 float dist=length(local)/(.26+.13*stagger.x+.045*stagger.z);
 float lip=1.-smoothstep(.0,.19,abs(dist-.932));
 float inside=1.-smoothstep(.68,.969,dist);
 float tilt=dot(local,sunward)*4.;
 float apron=1.-smoothstep(1.,1.62,dist);
 return apron*(.24*lip+(.4*tilt-.26)*inside-.32*tilt*lip);
}
float lunarMark(vec3 n,float crags){
 // A fan of canyon mouths and a pair of curving, dark maria form
 // the markings visible from the desert at the opening epoch.
 bool smaller=planetInfo.w==12.;
 vec3 origin=normalize(smaller?vec3(.261,-.878,-.401):vec3(.210,-.277,-.938));
 if(dot(n,origin)<.29)return 0.;
 vec3 side=normalize(cross(origin,vec3(0.,1.,0.)));
 vec2 p=vec2(dot(n,side),dot(n,cross(side,origin)));
 p+=.088*vec2(crags-.51,.48-noise(n*11.13));
 float mark=.0;
 if(smaller){
  mark=1.-smoothstep(.184,.344,length((p+vec2(.17,.066))*vec2(.856,1.3)));
  float tail=abs(p.y+.19-.134*cos(7.*p.x-.32));
  mark+=.63*(1.-smoothstep(.019,.079,tail))*smoothstep(-.06,.22,p.x)*(1.-smoothstep(.51,.705,p.x));
  mark+=1.-smoothstep(.081,.191,length(p+vec2(.437,-.12)));
  mark+=.66*(1.-smoothstep(.045,.133,length(p+vec2(.319,-.288))));
 }else{
  mark=1.-smoothstep(.19,.331,length(p+vec2(.0,.194)));
  for(int j=0;j<5;j++){
   float i=float(j)-2.;
   vec2 spoke=vec2(sin(i*.394),cos(i*.394));
   vec2 q=p+vec2(.0,.18);
   float valley=length(q-spoke*clamp(dot(q,spoke),.125,.78-.055*i*i));
   mark+=.95*(1.-smoothstep(.031,.099,valley));
  }
 }
 return sat(mark)*smoothstep(.36,.6,dot(n,origin));
}
vec3 surface(vec3 n,vec3 rd,float dist,float mu){
 float b=planetInfo.x,seed=planetInfo.y*459.87,cover=planetInfo.z;
 bool ocean=b==2.||b==3.||b==4.||b==8.||b==9.;
 float daylight=smoothstep(-.114,.176,mu)*eclipse(n);
 float lambert=pow(max(0.,mu),.49);
 vec3 cp=n*3.42+vec3(seed,-.43*seed,.2*seed);
 float broad=terrain(cp);
 float a=terrain(twist*cp*2.4+6.84*broad);
 float shelf=terrain(cp*2.83+2.3*a);
 float ridge=1.-abs(2.*shelf-1.);
 float gullies=terrain(n*58.+vec3(seed,a*7.,ridge*4.51));
 float sand=terrain(n*213.+vec3(0.,ridge,gullies)*6.17);
 float shape=broad*.524+a*.313+shelf*.117+gullies*.046;
 float swell=b==2.?.583:b==9.?.433:b==8.?.517:.493;
 float sea=ocean?1.-smoothstep(swell-.004,swell+.004,shape):0.;
 float shore=ocean?smoothstep(swell-.028,swell-.001,shape)*sea:0.;
 float temper=abs(n.y)+.11*(gullies-.5)+.086*(shelf-.5);
 float ice=b==4.?smoothstep(.04,.44,temper+shelf*.27):smoothstep(.872,.968,temper);
 if(planetInfo.w==4.)ice=smoothstep(.41,.70,broad*.46+.41*gullies+.26*sand+.054*temper);
 float slopes=smoothstep(.46,.79,shelf*.48+gullies*.22+.26*a+.091*sand);
 vec3 soil=mix(bedRGB,rockRGB,slopes);
 if(b==0.){
  float erosion=smoothstep(.45,.705,broad*.45+.17*ridge+.28*gullies+.08*sand+.044*shelf);
  float erg=.5+.5*sin(n.y*340.+45.*a+57.*gullies+21.*broad+5.*sand);
  float flats=1.-smoothstep(.261,.56,shape);
  soil=mix(bedRGB*1.052,rockRGB*.868,erosion*(.3+.68*ridge));
  soil*=.91+.131*sand+.064*erg+.17*flats;
  ice=0.;
 }else if(planetInfo.w==5.){
  sea=1.-smoothstep(.59,.613,shape);
  soil*=.49+.32*ridge+.13*gullies;
 }else if(b==7.){
  float cities=smoothstep(.34,.81,sand+gullies*.08);
  soil*=.72+.21*ridge+.317*cities;
 }else if(b==5.||b==4.){
  soil*=.66+.48*ridge+.13*gullies;
 }
 vec3 water=mix(vec3(.046,.124,.196),vec3(.08,.255,.348),shape*.78+.23*gullies);
 water=mix(water,vec3(.128,.427,.448),shore*.64);
 if(planetInfo.w==6.){
  ice=smoothstep(.22,.62,temper+.49*ridge+.181*gullies-.13*sea);
  water=mix(vec3(.073,.172,.231),vec3(.39,.694,.727),shore);
 }else if(planetInfo.w==7.||planetInfo.w==8.){
  float lagoon=smoothstep(.463,.61,shape+.043*gullies);
  if(planetInfo.w==7.)water=mix(vec3(.029,.157,.239),vec3(.171,.668,.611),lagoon);
  else water=mix(vec3(.058,.093,.173),vec3(.138,.315,.348),lagoon);
  sea=1.-smoothstep(.59,.607,shape);
 }else if(planetInfo.w==9.){
  float dunes=smoothstep(-.26,.092,n.z+.31*(gullies-.54)+.33*(broad-.5));
  soil=mix(soil,vec3(.81,.623,.382)*(.76+.4*sand),dunes);
  sea*=1.-dunes;
 }else if(planetInfo.w==11.)soil=mix(soil,vec3(.522,.356,.598),.57*ridge+.32);
 if(planetInfo.w==12.||planetInfo.w==13.){
  float bowls=craterField(n*6.4+seed,light)+.79*craterField(n*18.7+27.,light);
  if(detail)bowls+=.64*craterField(n*61.1-shelf*.33,light)+.45*craterField(n*174.7,light);
  float mask=lunarMark(n,gullies);
  soil*=max(.136,.72+.26*sand+.23*gullies-.43*mask+bowls);
  ice=0.;
 }
 vec3 col=mix(soil,water,sea);
 col=mix(col,vec3(.858,.892,.932),ice*(.82+.15*gullies));
 col*=.83+.28*gullies+.136*sand;
 if(detail&&dist<.36){
  float detailRock=terrain(n*1200.+sand*4.1);
  float detailErode=terrain(n*6104.+detailRock*9.1);
  col*=1.+(.16*(detailRock-.5)+.18*(detailErode-.5))*(1.-sea)*(1.-smoothstep(.03,.36,dist));
 }
 // Wind varies by latitude. Rotate the high weather field without
 // rotating the land, so the two moons keep real parallax over Arrakis.
 float clouds=0.,shadow=0.;
 if(cover>0.){
  float drift=simTime*.000016*(1.-.48*cos(n.y*12.));
  float ca=cos(drift),sa=sin(drift);
  vec3 flow=vec3(ca*n.x+sa*n.z,n.y,ca*n.z-sa*n.x);
  float swirl=terrain(flow*6.7+seed*.713);
  vec3 front=flow*vec3(7.5,12.,7.5)+vec3(3.41,2.,-3.8)*swirl;
  float storms=terrain(front+seed);
  vec3 high=front*3.+vec3(-4.,2.,4.)*storms;
  float detailCloud=terrain(high+vec3(simTime*.00028,0.,seed));
  float cloudField=.41*storms+.34*detailCloud+.25*swirl;
  clouds=smoothstep(.64-.262*cover,.82-.23*cover,cloudField)*mix(.44,.94,cover);
  shadow=clouds*(1.-clouds);
  if(planetInfo.w==2.){
   float streams=terrain(n*vec3(7.,54.,7.)+swirl*6.2+drift);
   float band=sin(74.*n.y+9.1*swirl+3.3*streams);
   float curls=terrain(n*vec3(47.,468.,47.)+swirl*13.7+drift*4.1);
   col=mix(rockRGB,bedRGB,sat(.18+.64*streams+.48*(swirl-.5)+.19*band+.31*curls));
   clouds=.077+.41*clouds+.218*smoothstep(.52,.96,curls+.176*band);sea=0.;
  }
 }
 float glint=pow(max(0.,dot(reflect(rd,n),light)),92.)*sea;
 vec3 cloud=mix(vec3(.62,.65,.68),vec3(1.,.99,.968),sat(.42+.64*gullies));
 if(b==0.)cloud=mix(soil,hazeRGB,clamp(.24+sand,.0,1.));
 if(planetInfo.w==2.)cloud*=vec3(1.18,.79,.69);
 col=mix(col*(1.-shadow*.37)+vec3(.59,.55,.49)*glint,cloud,clouds);
 vec3 lit=mix(col*.061,col*(.24+.83*lambert),daylight);
 float twilight=exp(-19.*abs(mu));
 if(airTop>0.)lit+=hazeRGB*twilight*vec3(.194,.089,.056);
 float towns=smoothstep(.74,.866,gullies*.36+sand*.45+shelf*.19);
 if(b==7.||b==9.||b==3.||b==2.)lit+=vec3(.958,.559,.239)*(1.-daylight)*towns*(1.-sea)*(1.-clouds);
 if(b==6.&&planetInfo.w!=4.)lit+=vec3(1.3,.324,.08)*pow(max(0.,1.-abs(.54-gullies)*29.),2.)*smoothstep(.56,.71,a);
 if(planetInfo.w==10.)lit*=vec3(1.17,.728,.56);
 if(planetInfo.w==1.)lit=vec3(dot(lit,vec3(.256,.63,.114)));
 return lit;
}
void main(){
 vec3 ray=normalize(vRay);
 if((foregroundA.w>.0&&dot(ray,foregroundA.xyz)>.0&&length(cross(ray,foregroundA.xyz))<foregroundA.w)||
    (foregroundB.w>.0&&dot(ray,foregroundB.xyz)>.0&&length(cross(ray,foregroundB.xyz))<foregroundB.w))discard;
 vec3 rd=vec3(dot(ray,axisX),dot(ray,axisY),dot(ray,axisZ));
 float q=dot(eye,rd);
 float disc=q*q-c;
 vec3 angular=vec3(0.);
 if(c>1.){
  angular=moment*vec3(vScreen,1.)/length(vRay);
  disc=1.-dot(angular,angular);
 }
 bool air=airTop>0.;
 bool hit=disc>=0.&&q<0.;
 float closest=sqrt(max(0.,q<0.?1.-disc:c+1.));
 float limb=max(0.,(closest-1.)*radius);
 float h=planetInfo.x==0.?9300.:8100.;
 if(!hit&&(!air||limb>h*9.5))discard;
 float d=hit?max(0.,c)/max(.000001,-q+sqrt(max(0.,disc))):max(0.,-q);
 vec3 p=c>1.&&q<0.?cross(rd,angular)-sqrt(max(0.,disc))*rd:eye+d*rd;
 vec3 n=normalize(p);
 float mu=dot(n,light);
 vec3 col=vec3(0.);
 float opacity=hit?1.:0.;
 float level=smoothstep(1200.,50000.,altitude);
 float nearSurface=air?1.-smoothstep(4800.,51000.,altitude):0.;
 float pathLength=d*radius;
 float farSurface=hit?1.-exp(-pathLength*(.00019+planetInfo.z*.00022)):1.;
 // Allow surface features to remain visible through the lower atmosphere.
 // Limb sightlines look through far more dust than the nadir.
 float nadir=hit?smoothstep(.09,.79,-dot(n,rd)):0.;
 float aerial=1.-.77*nadir*smoothstep(3800.,18400.,altitude);
 float nearHaze=nearSurface*farSurface*aerial;
 if(hit&&nearHaze<.998)col=surface(n,rd,d,mu);
 if(air){
  float rim=exp(-limb/h);
  float sun=smoothstep(-.205,.34,mu);
  vec3 atmosphere=mix(skyRGB,hazeRGB,.466+.398*pow(max(0.,dot(light,rd)),7.));
  if(hit){
   float t=pow(1.-sat(-dot(n,rd)),3.);
   float density=(1.-exp(-pathLength/135000.));
   col=mix(col,atmosphere*(.09+.96*sun),density*(.105+.88*t));
  }else{
   col=mix(skyRGB,atmosphere,sqrt(rim))*(.056+1.13*sun);
   opacity=(1.-exp(-2.87*rim))*(.23+.77*sun);
  }
  if(nearHaze>.001){
   vec3 up=normalize(eye);
   vec3 sky=skyColor(rd,up,dot(up,light),level);
   float day=smoothstep(-.17,.16,dot(up,light));
   col=mix(col,sky,nearHaze);
   float scatter=mix(.16+.51*planetInfo.z,.993,day);
   float moons=max(satelliteCone(ray,satelliteA),satelliteCone(ray,satelliteB));
   if(!hit){
    float open=max(0.,dot(rd,up));
    float path=smoothstep(.014,.29,open);
    float airlight=scatter*(1.-moons*path*(.64-.36*planetInfo.z));
    // A clear indigo zenith above the low Wallach haze. Keep the
    // real star field behind the atmosphere in its inertial frame.
    if(planetInfo.w==4.)airlight*=1.-.37*day*smoothstep(.094,.485,open);
    opacity=mix(opacity,airlight,nearHaze);
   }
  }
 }
 gl_FragColor=vec4(clamp(col*exposure,0.,1.),opacity);
}
