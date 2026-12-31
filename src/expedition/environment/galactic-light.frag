// Fixed all-sky integral from one MW address. Positions and distances
// use kilolight-years, with Y pointing to the north Galactic pole.
varying vec2 coord;
uniform sampler2D diskPlate;
uniform sampler2D randomField;
uniform vec3 origin;
uniform float plateScale;
const float PI=3.14159265359;
float sq(float a){return a*a;}
vec2 cloud(vec3 p){
 vec3 i=floor(p),u=fract(p);
 u=u*u*(3.-2.*u);
 vec2 a=i.xy+u.xy+vec2(37.,17.)*i.z;
 return mix(textureLod(randomField,(a+.5)/256.,0.).rg,textureLod(randomField,(a+vec2(37.5,17.5))/256.,0.).rg,u.z);
}
void main(){
 float lon=(.5-coord.x)*(2.*PI);
 float y=2.*coord.y-1.;
 // More angular samples near the disk. Inverse mapping in stellar.frag.
 float lat=y*(.25+.75*abs(y))*(.5*PI);
 vec3 ray=vec3(-cos(lon)*cos(lat),sin(lat),sin(lon)*cos(lat));
 float a=max(1.e-7,dot(ray.xz,ray.xz)),b=dot(origin.xz,ray.xz);
 float outside=dot(origin.xz,origin.xz)-sq(53.);
 float stop=(sqrt(max(0.,b*b-a*outside))-b)/a;
 // Discard the empty part of the sight line when well above the bar.
 float start=0.;
 if(abs(ray.y)>.00001){
  float top=(sign(ray.y)*6.-origin.y)/ray.y;
  float bottom=(-sign(ray.y)*6.-origin.y)/ray.y;
  start=max(start,bottom);
  stop=min(stop,top);
 }
 if(stop<=start){gl_FragColor=vec4(0.);return;}
 // Angular substructure stands in for clouds smaller than the radial
 // integration bins. Project a corrugated, porous foreground screen
 // with the same physical axes at every address. Away from the disk
 // it contributes no extinction. Directional noise has no atlas seam.
 vec3 wind=origin*vec3(3.21,6.1,3.21)+vec3(71.1,2.4,28.7);
 vec3 sky=wind+ray*vec3(9.2,15.7,9.2);
 vec2 drift=cloud(sky);
 vec2 wisp=cloud(sky*2.35+drift.xyx*2.15);
 vec2 knot=cloud(sky*5.87+vec3(wisp,drift.y)*2.65);
 vec2 filaments=cloud(sky*13.8+vec3(knot,drift.y)*2.5);
 vec2 complexity=.40*drift+.31*wisp+.19*knot+.10*filaments;
 float porosity=mix(.14,2.93,smoothstep(.316,.694,complexity.x));
 float ripple=dot(complexity-.5,vec2(.17,.8));
 vec3 sum=vec3(0.),through=vec3(1.);
 float rich=0.,distance=start;
 const vec3 reddening=vec3(.695,1.,1.43);
 for(int i=1;i<=BINS;i++){
  // Resolve nearby dust lanes first. Filter the projected width of a
  // distant slab to avoid a band of false streaks behind the observer.
  float u=float(i)/float(BINS);
  float farther=mix(start,stop,u*(.08+.92*u));
  float span=farther-distance;
  vec3 p=origin+ray*(.5*(distance+farther));
  distance=farther;
  float r=length(p.xz);
  // Same logistic vertical scale, disk flaring and bar axes as the
  // positions drawn on the galaxy map. Broaden distant bins slightly
  // to integrate the thin sheet when viewing the disk from high above.
  float h=.159+.62*exp(-sq(r/6.4))+.07*sq(r/51.2);
  float width=sqrt(h*h+sq(.17*ray.y*span));
  float e=exp(-abs(p.y)/width);
  float thin=.159/width*4.*e/sq(1.+e);
  float thick=exp(-abs(p.y)/.89);
  float lod=log2(max(1.,.126*length(ray.xz)*span*plateScale));
  vec4 sheet=textureLod(diskPlate,p.xz/111.+.5,lod);
  vec2 wisps=cloud(p*vec3(1.43,4.7,1.43)+vec3(11.37,8.39,41.2));
  float grain=wisps.x+.42*wisps.y-.71;
  float clump=clamp(.94+1.52*grain,.16,2.4);
  float lane=p.y-.14*(wisps.y-.5)-ripple*min(1.,distance*.66);
  float lift=exp(-abs(lane)/(.67*width+.048));
  float tau=lift*span*clump*porosity*(.045+.15*sheet.a+.78*sheet.a*sheet.a);
  vec3 attenuate=exp(-.5*tau*reddening);
  through*=attenuate;
  vec3 young=sheet.rgb*sheet.rgb*(thin*(1.31+1.19*wisps.y));
  vec3 old=vec3(1.,.745,.553)*thick*(.084*exp(-r*.056));
  vec2 bar=vec2(dot(p.xz,vec2(.896,.444)),dot(p.xz,vec2(-.444,.896)));
  float center=length(p*vec3(1.,1.52,1.));
  float body=exp(-sq(bar.x/7.9)-sq(bar.y/2.35)-sq(p.y/1.46));
  float bulge=exp(-sq(center/2.65));
  old+=vec3(1.,.70,.47)*(.56*body+.98*bulge);
  old+=vec3(1.,.85,.64)*2.7*exp(-center*.92);
  vec3 light=(old+young)*through*span;
  sum+=light;
  rich+=dot(light,vec3(.265,.616,.119));
  through*=attenuate;
 }
 // Store display-referred radiance with square-root precision in the
 // dark sky and a separate angular density for the unresolved stars.
 float clusters=.59+.84*smoothstep(.26,.73,complexity.y);
 vec3 c=.62*(1.-exp(-sum*(.116*clusters)));
 float stars=1.-exp(-rich*clusters*.29);
 gl_FragColor=vec4(sqrt(max(c,vec3(0.))),stars);
}
