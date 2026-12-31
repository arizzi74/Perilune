uniform vec3 secondLight;
uniform vec2 suns;
float strata(vec3 p){
 float h=.51*noise3(p);p=p*2.174+1.6;
 h+=.25*noise3(p);p=p*2.027+2.;
 h+=.133*noise3(p);p=p*2.01-3.;
 h+=.07*noise3(p);
 return h+.037*noise3(p*2.11);
}
vec3 otherPlanet(vec3 dir,vec3 p,vec3 n,vec2 uv,float dist,float mu){
 float edge=pow(1.-sat(-dot(n,dir)),2.3);
 vec3 cold=vec3(.02,.042,.093);
 if(body==7){
  vec3 ice=orbitClouds(uv,p,mu,dist);
  float spot=dot(n,secondLight);
  float diffA=suns.x*smoothstep(-.10,.14,mu)*(.25+.80*sqrt(sat(mu)));
  float diffB=suns.y*smoothstep(-.10,.12,spot)*(.25+.80*sqrt(sat(spot)));
  vec3 lighting=vec3(.061,.098,.147)+vec3(1.075,.949,.832)*diffA+vec3(1.03,.54,.27)*diffB;
  vec3 surface=ice*lighting;
  surface=mix(surface,vec3(.31,.67,.91)*(.28+.93*diffA),.57*edge);
  float sunGlint=pow(sat(dot(dir,light)),28.);
  surface+=(vec3(1.,.51,.18)*sunGlint+vec3(.97,.33,.13)*pow(sat(dot(dir,secondLight)),43.)*.57)*edge*.57;
  return surface;
 }
 // Rocky pulsar planets. Use 3D noise for seamless continents and crack
 // networks, with sub-grid detail changing continuously with the eye.
 float seed=float(body)*3.76;
 vec3 unit=normalize(p);
 vec3 area=unit*5.8+seed;
 float a=strata(area);
 float b=strata(area*3.4+3.6*a);
 float crust=strata(area*12.7+b*6.7);
 float fissure=strata(area*32.+crust*2.1);
 vec3 survey=readMap(albedo,uv).rgb;
 float near=1.-smoothstep(.2,1.3,dist);
 float small=strata(area*56.+fissure*1.8);
 float rock=fbm(uv*vec2(12300.,6150.)+small*1.4);
 float grit=fbm(uv*vec2(39200.,19600.)+rock*2.7);
 float ridge=1.-abs(2.*crust-1.);
 float h=survey.b*.77+.23*(.23*a+.29*b+.25*crust+.17*fissure+.06*small);
 float valley=smoothstep(.19,.805,h);
 vec3 col;
 if(body==8){
  col=mix(vec3(.15,.128,.145),vec3(.81,.476,.32),valley);
  col=mix(col,vec3(.70,.666,.624),smoothstep(.57,.72,b)*.72);
 }else if(body==9){
  col=mix(vec3(.019,.059,.105),vec3(.147,.556,.51),valley);
  col=mix(col,vec3(.74,.798,.72),smoothstep(.53,.73,fissure)*ridge);
 }else{
  col=mix(vec3(.035,.044,.126),vec3(.498,.422,.62),valley);
  col=mix(col,vec3(.94,.87,.79),smoothstep(.50,.73,b)*.83);
 }
 vec3 east=normalize(vec3(-n.z,.000001,n.x)),north=normalize(cross(east,n));
 vec2 slope=(survey.rg-.502)*1.37;
 vec3 bump=normalize(n-east*slope.x-north*slope.y);
 float m=sat(dot(bump,light));
 float diffusion=smoothstep(-.14,.20,mu);
 vec3 ill=mix(cold,vec3(.83,.94,1.19)*(.29+.94*sqrt(m)),diffusion);
 vec3 result=col*ill*(.39+.32*fissure+.23*small+.57*survey.b+.32*(rock-.44)+.31*(grit-.5)*near);
 float seams=pow(sat(1.-abs(b-.467)*128.),2.)*smoothstep(.51,.68,fissure);
 result+=seams*(body==8?vec3(1.,.249,.063):body==9?vec3(.092,.87,.77):vec3(.483,.247,.91))*.71;
 result+=vec3(.13,.21,.34)*edge*smoothstep(-.33,.36,mu)*.55;
 return result;
}
