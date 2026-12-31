varying vec2 coord;
uniform sampler2D albedo;
uniform sampler2D clouds;
uniform sampler2D sphere;
uniform vec3 up;
uniform vec3 axisX,axisY,axisZ;
uniform vec3 sun,partner,pole;
uniform vec3 tint,air,emission;
uniform vec2 jovian; // enclosing mantle / ignition, apparent radius seen from a moon
uniform float angle,angular,visibility,haze,second,occlusion;
uniform float earth,gas,mapped,disc,star;
const float pi=3.14159265359;
vec2 lonlat(vec3 n){
 return vec2(atan(n.z,n.x)*.159154943+.5,.5+asin(clamp(n.y,-1.,1.))*.318309886);
}
float sq(float x){return x*x;}
vec3 modelSpace(vec3 p){return vec3(dot(axisX,p),dot(axisY,p),dot(axisZ,p));}
void main(){
 vec2 spherePoint=(coord-.5)*vec2(2.,1.)*pi;
 vec3 n=vec3(cos(spherePoint.x)*cos(spherePoint.y),sin(spherePoint.y),sin(spherePoint.x)*cos(spherePoint.y));
 float sep=length(n-sun);
 float h=dot(n,up);
 float rs=clamp(angle,.012,.97);
 float rim=sqrt(max(0.,1.-angular*angular));
 float cover=angular>.008?(1.-smoothstep(-.012,.012,h+rim)):0.;
 // Light from the Milky Way and low shipboard work lights, far below midday.
 vec3 dust=texture2D(sphere,lonlat(n)).rgb;
 vec3 sky=vec3(.007,.012,.022)+dust*dust*.055;
 float horizon=exp(-abs(h+rim)*8.);
 float day=smoothstep(-.2,.25,dot(up,sun));
 float density=visibility*(.08+.92*day);
 sky+=air*haze*(.08+.87*density)*(.56+.9*horizon);
 // Broaden unresolved stars only in this low resolution environment. Direct
 // sharp highlights already come from the separate directional light.
 float starProfile=1.-smoothstep(.76*rs,rs+.028,sep);
 sky+=emission*visibility*(starProfile*6.+.08*exp(-sep*6.))*(1.-occlusion);
 if(second>0.&&jovian.x==0.){
  float offset=max(0.,length(n-partner)-jovian.y);
  sky+=vec3(.94,.63,.36)*second*3.*exp(-sq(offset*27.));
 }
 if(disc>.0){
  float t=dot(n,pole);
  float core=length(n+up);
  float ring=exp(-sq((core-angular*2.9)/max(.02,angular*.88)));
  sky+=emission*(.075+.84*exp(-abs(t)*9.))*smoothstep(0.,.42,-h)*(ring+exp(-abs(t)*15.)*2.4);
 }
 if(cover>0.){
  // Intersection of a unit ray with the planet, in units of orbital radius.
  vec3 normal=normalize(up+n*(-h-sqrt(max(0.,h*h+angular*angular-1.))));
  vec2 uv=lonlat(modelSpace(normal));
  vec3 surface=tint;
  if(mapped>.5){
   vec3 tex=texture2D(albedo,uv).rgb;
   surface=tex*tex;
  }
  if(earth>.5){
   float cl=texture2D(clouds,uv).r;
   surface=mix(surface,vec3(.68,.76,.89),cl*cl*.88)+vec3(.016,.043,.095);
  }
  float key=max(0.,dot(normal,sun)),fill=max(0.,dot(normal,partner))*second;
  float edge=smoothstep(.35,1.,1.+dot(n,normal));
  vec3 fillTint=jovian.y>0.?vec3(1.,.616,.287):vec3(1.);
  vec3 reflected=surface*(.036+1.6*key+.52*fill*fillTint);
  reflected=mix(reflected,air*vec3(.77,.85,1.)*(.04+1.15*key),earth*.8*edge);
  reflected=mix(reflected,tint*(.16+.42*visibility),gas*haze);
  if(star>.5)reflected=emission*(3.+max(0.,-dot(n,normal))*2.);
  if(jovian.x>0.){
   // Match the native probe's transition without reflecting the old gas
   // bands or a separate pinpoint source inside the new photosphere.
   float heat=max(0.,jovian.x-1.);
   vec3 tinting=mix(vec3(1.,.128,.036),vec3(1.,.616,.287),heat);
   reflected=mix(reflected,vec3(.014,.009,.009),min(1.,jovian.x));
   reflected=mix(reflected,tinting*(3.+max(0.,-dot(n,normal))*2.),heat*heat);
  }
  sky=mix(sky,reflected,cover);
 }
 gl_FragColor=vec4(sky,1.);
}
