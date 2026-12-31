varying vec3 vRay;
uniform sampler2D galaxyNoise;
uniform mat3 galaxyBasis;
uniform vec3 galaxyEye;
uniform vec4 galaxyShape;
uniform vec4 galaxyOptics;
uniform float galaxySeed;

const vec3 AMBER=vec3(1.,.747,.447);
const vec3 BLUE=vec3(.385,.605,1.);
const vec3 ION=vec3(1.,.197,.377);
const vec3 ABSORPTION=vec3(.61,.92,1.42);

float sq(float x){return x*x;}
float bell(float x){return exp(-x*x);}
float noiseAt(vec3 p,float pixel){
 vec3 tile=floor(p),f=fract(p);
 f=f*f*(3.-2.*f);
 vec2 uv=tile.xy+f.xy+tile.z*vec2(37.,17.);
 float mip=max(0.,log2(max(.001,pixel)));
 float a=textureLod(galaxyNoise,(uv+.5)/256.,mip).r;
 float b=textureLod(galaxyNoise,(uv+vec2(37.5,17.5))/256.,mip).r;
 return mix(a,b,f.z);
}
vec4 atlas(vec2 p,float width,float scale){
 return textureLod(galaxyNoise,(p*scale+.5)/256.,max(0.,log2(max(.001,width*scale))));
}

// Old stellar light has a thick, smooth halo. Use the forward intersection
// so the galactic bulge has one bearing even when the observer is inside it.
vec3 bulge(vec3 ray,int profile){
 bool spheroid=profile>=6;
 vec3 squash=vec3(1.,profile==8?1.09:profile==6?1.46:profile==7?1.95:2.1,1.);
 vec3 eye=galaxyEye*squash,dir=normalize(ray*squash);
 float b=length(cross(eye,dir)),forward=dot(dir,-normalize(eye));
 float front=smoothstep(-.40,.89,forward);
 float core=pow(1.+sq(b/(profile==7?.14:.109)),-1.62)*front;
 float halo=exp(-5.3*b)*(.32+.68*front);
 float gain=profile==8?.95:profile==6?.86:profile==7?.91:profile==1?.68:profile==5?.47:.17;
 return mix(AMBER,vec3(1.,.91,.73),spheroid?.32:.17)*gain*(.61*core+.13*halo);
}

// Embedded regions are volumes at named positions in the galaxy frame.
// The sight line through an emitting region changes as the camera turns
// while the location of that region and the galaxy's disk stay fixed.
vec3 region(vec3 ray,vec3 center,float size,float luminosity,float width,vec3 color){
 vec3 offset=center-galaxyEye;
 float t=dot(offset,ray);
 if(t<=0.)return vec3(0.);
 vec3 q=(ray*t-offset)/size;
 float r=dot(q,q);
 if(r>10.)return vec3(0.);
 vec3 p=q*4.73+center*73.9;
 float cloud=noiseAt(p,width*t*5./size);
 float vein=noiseAt(p*3.13+cloud*2.7,width*t*15./size);
 float knots=smoothstep(.52,.81,.56*cloud+.51*vein);
 float shell=bell((sqrt(r)-.74+.30*(cloud-.5))/.29);
 float haze=exp(-r*.64)*(.14+.69*cloud);
 float glow=exp(-r*1.63)*(.32+1.57*knots)+shell*(.14+.62*vein);
 vec3 gas=color*(haze*.40+glow*.56);
 return (gas+BLUE*sq(cloud)*exp(-r*2.1)*.43)*luminosity;
}

vec3 landmark(vec3 ray,int profile,float width){
 if(profile==2){
  return region(ray,vec3(.194,.010,.326),.012,.22,width,ION)
   +region(ray,vec3(-.286,-.006,-.310),.041,.088,width,ION);
 }
 if(profile==3){
  return region(ray,vec3(.325,.004,-.193),.019,.31,width,ION)
   +region(ray,vec3(.202,.012,-.266),.036,.123,width,vec3(.55,.38,1.));
 }
 if(profile==4){
  return region(ray,vec3(-.32,.014,.028),.039,.115,width,BLUE)
   +region(ray,vec3(.34,-.023,-.18),.072,.083,width,ION);
 }
 if(profile==5){
  vec3 companion=vec3(-.815,.076,.538)-galaxyEye;
  float c=dot(ray,companion),r=length(cross(companion,ray));
  float glow=.165*exp(-r*14.)+.19*bell(r/.027);
  return vec3(1.,.81,.59)*glow*smoothstep(.0,.10,c)*(1.-smoothstep(.17,.28,r));
 }
 if(profile==6||profile==8){
  vec3 axis=normalize(profile==8?vec3(.30,.944,-.152):vec3(.12,.98,.15));
  vec3 line=cross(axis,ray);
  float altitude=dot(cross(galaxyEye,ray),line)/max(.0001,dot(line,line));
  float distance=length(cross(galaxyEye-altitude*axis,ray));
  float bright=bell((altitude-.025)/.006)+.65*bell((altitude-.047)/.005)+.89*bell((altitude-.074)/.008);
  float w=.0036+max(0.,altitude)*.040+width*.2;
  float taper=(1.-smoothstep(.072,.114,altitude))*smoothstep(.006,.019,altitude);
  float inView=smoothstep(0.,.04,dot(altitude*axis-galaxyEye,ray));
  return BLUE*inView*taper*(bell(distance/w)*(.20+.49*bright)+.12*bell(distance/(2.4*w)))*.44;
 }
 return vec3(0.);
}

vec4 medium(vec2 p,float radius,int profile,vec4 cloud){
 // Young stars follow the arms and gas. Smooth old starlight remains
 // between the arms, with much less chromatic variation.
 float pitch=galaxyShape.z;
 float azimuth=atan(p.y,p.x);
 float armPhase=galaxyShape.y*(azimuth+pitch*log(radius+.15))+galaxyShape.w;
 armPhase+=1.17*(cloud.r-.5)+.28*sin(3.*azimuth+.5);
 float arm=pow(.5+.5*cos(armPhase),2.68);
 float rail=pow(.5+.5*cos(armPhase+.72),5.4);
 float envelope=(1.-smoothstep(.87,1.13,radius))*exp(-radius*2.19);
 float field=.31+.92*cloud.r;
 vec4 density=vec4((.31+.47*arm)*(.69+.72*cloud.b),
  (.11+.78*arm)*field,(.031+.24*arm)*sq(cloud.g),(.16+.96*rail)*field);
 if(profile==1){
  float r=length(p-vec2(-.041,.033));
  float longArc=.430+.028*cos(azimuth)+.010*cos(2.*azimuth+.49);
  float ring=bell((r-longArc)/.079);
  float lane=bell((r-longArc-.016-.035*(cloud.b-.5))/.035);
  density+=ring*vec4(.19,.62*field,.09*cloud.g,0.)+vec4(0.,0.,0.,lane*.94);
 }
 if(profile==2)density*=vec4(.59,1.52,1.95,.69);
 if(profile==3||profile==4){
  vec2 q=vec2(dot(p,vec2(.90,.435)),dot(p,vec2(-.435,.90)));
  float bar=exp(-dot(q/vec2(.53,.174),q/vec2(.53,.174)));
  float wing=bell(length((q-vec2(.36,-.21))/vec2(.54,.24)));
  float old=(.41+.56*bar+.42*wing)*field;
  float young=(.34+.91*bar+.68*wing)*(.37+.85*cloud.g);
  density=vec4(old,young,young*sq(cloud.b)*.32,(.32+bar*.47)*field);
 }
 if(profile==5)density*=vec4(.81,1.46,1.22,1.05);
 if(profile==6)density=vec4(.43,.11,.027,2.13*(.47+.86*cloud.r));
 if(profile==7){
  float ring=bell((radius-.732+.033*(cloud.r-.5))/.106);
  density=vec4(.18+.40*ring,.083*ring,.0,1.64*ring+rail*.14);
 }
 return density*envelope;
}

void main(){
 vec3 ray=normalize(galaxyBasis*vRay);
 float pixel=max(length(dFdx(ray)),length(dFdy(ray)));
 int profile=int(galaxyShape.x);
 vec3 age=bulge(ray,profile);
 vec3 light=vec3(0.),transmission=vec3(1.);
 float horizontal=length(ray.xz);
 if(profile!=8&&horizontal>.2&&abs(ray.y)<.64){
  vec2 dir=ray.xz/horizontal;
  float projection=dot(galaxyEye.xz,dir);
  float beyond=max(.12,sqrt(max(0.,1.16*1.16-dot(galaxyEye.xz,galaxyEye.xz)+sq(projection)))-projection);
  float width=max(.004,pixel*beyond);
  vec2 seed=vec2(galaxySeed*28.6,-galaxySeed*57.4);
  float angularWarp=.021*sin(3.*ray.x+4.*ray.z+galaxyShape.w)+.010*sin(7.*ray.x-5.3*ray.z);
  float thick=profile==3||profile==4?.067:profile==7?.026:.041;
  float thin=profile==6?.012:profile==7?.0069:profile==3||profile==4?.025:.014;
  // The finest clouds are filtered on the viewing sphere. Lighting
  // the band with these fields avoids repeating the same detail per step.
  vec3 angular=ray*vec3(63.,82.,63.)+vec3(seed.x,8.74,seed.y);
  float n=noiseAt(angular,pixel*82.);
  float wisps=noiseAt(angular*2.68+3.1*n,pixel*220.);
  float grit=noiseAt(angular*6.79+2.6*wisps,pixel*562.);
  float filament=smoothstep(.12,.68,.60*n+.28*wisps+.17*grit);
  float web=(1.-smoothstep(.028,.155,abs(.64*wisps+.36*n-.503)))*smoothstep(.18,.60,grit);
  float dustOdds=(.55+.86*filament+.78*web);
  float bandEdge=1.-smoothstep(.48,.64,abs(ray.y));
  float stepLength=beyond/6.;
  for(int i=0;i<6;i++){
   float t=(float(i)+.5)*stepLength;
   vec2 p=galaxyEye.xz+dir*t;
   float r=length(p);
   vec4 clouds=atlas(p+seed,width,12.76);
   vec4 swirls=atlas(p-seed*.52+(clouds.gb-.5)*.064,width,33.2);
   clouds=mix(clouds,swirls,.45);
   vec4 density=medium(p,r,profile,clouds);
   float warped=angularWarp*t+.045*max(0.,r-.36)*sin(5.*p.x-3.1*p.y);
   if(profile==6)warped+=.023*sin(5.4*p.x-4.1*p.y)+.015*sin(8.7*p.y);
   if(profile==7)warped=.0058*sin(10.*p.x+7.*p.y);
   float h=galaxyEye.y+ray.y*t/horizontal-warped;
   float fade=smoothstep(.045,.17,t)*bandEdge;
   float disk=bell(h/thick)*fade;
   float youth=bell(h/(thick*.57+.013))*fade;
   float lane=bell(h/thin)*bandEdge;
   if(profile==1||profile==6)lane+=.41*bell((h-.021-.012*(clouds.g-.5))/(thin*.57));
   vec3 extinction=exp(-ABSORPTION*(density.a*lane*dustOdds*stepLength*(profile==7?11.:8.2)));
   vec3 emitted=AMBER*(density.r*disk*(.68+.54*n))
     + BLUE*(density.g*youth*(.52+.71*wisps))
     + ION*(density.b*youth*smoothstep(.39,.73,.60*n+.59*grit));
   light+=emitted*sqrt(extinction)*transmission*stepLength;
   transmission*=extinction;
  }
 }
 vec3 radiance=light+age*(.38+.62*transmission)+landmark(ray,profile,pixel)*(.56+.44*transmission);
 vec3 color=pow(1.-exp(-max(vec3(0.),radiance)*.88),vec3(.80));
 float alpha=1.-dot(transmission,vec3(.25,.55,.20));
 gl_FragColor=vec4(min(color,vec3(.92)),alpha);
}
