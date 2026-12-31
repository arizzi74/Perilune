// Approximate the optical depth of a billowing pocket. Slower, dense
// folds lie underneath the wind-rippled front. The light is evaluated
// separately on each pocket, including the hot side facing the engines.
uniform sampler2D yardNoise;
uniform float yardNight,yardTime,yardFlash;
uniform vec3 yardSun,yardHaze;
varying vec2 coord;
varying vec3 sunLocal,engineLocal;
varying vec4 atmosphere,character;
varying float ground;

const mat2 spin=mat2(.826,.564,-.564,.826);
vec2 curls(vec2 p){
 vec2 s=fract(p);
 s=s*s*(3.-2.*s);
 return texture2D(yardNoise,(floor(p)+s+.5)/256.).rg-.5;
}
void main(){
 float r=dot(coord,coord);
 if(r>1.||ground<-.07)discard;
 float seed=character.x;
 float age=character.y;
 float earth=character.z;
 float steam=character.w;
 float theta=seed*31.7+age*(seed-.5)*.81;
 vec2 p=mat2(cos(theta),sin(theta),-sin(theta),cos(theta))*coord;
 vec2 seedUV=seed*vec2(176.41,72.23);
 vec2 a=curls(seedUV+p*2.636+vec2(.13*age,0.));
 vec2 b=curls(seedUV+spin*p*5.25+.84*a-vec2(0.,age*.19));
 vec2 c=curls(seedUV+p*12.69+.87*b+.49*a-vec2(.41*age,.37*age));
 vec2 d=curls(seedUV+spin*p*30.7+c*1.41+.48*b);
 #if PAD_DETAIL == 1
  vec2 e=curls(seedUV+p*67.3+1.6*d+.31*c+age*.56);
  vec2 fine=curls(seedUV+spin*p*142.+1.27*e);
  d+=.59*e+.32*fine;
 #endif
 float churn=.48*a.x+.31*b.x+.18*c.x+.099*d.x;
 float rim=.76*a.y+.49*b.y+.23*c.y+.087*d.y;
 float edge=1.-smoothstep(.54,.986,r);
 float column=clamp(.622-r+1.45*churn,0.,1.);
 float density=atmosphere.x*edge*column*smoothstep(-.07,.146,ground);
 float alpha=1.-exp(-density);
 if(alpha<.005)discard;
 vec3 normal=normalize(vec3(coord+.61*a+.48*b+.31*c+.17*d,.16+column));
 float sun=max(0.,dot(normal,sunLocal));
 float view=max(0.,sunLocal.z);
 float day=smoothstep(-.113,.238,yardSun.y);
 float top=clamp(.47+coord.y*.61+rim*.34,.13,1.05);
 float shade=.77*sun+.24*top+.09*view;
 shade+=.47*rim+.45*churn;
 float lobe=clamp(shade,.02,1.2);
 vec3 clay=mix(vec3(.286,.232,.173),vec3(.603,.482,.343),top);
 vec3 cloud=mix(vec3(.75,.828,.868),vec3(.958,.955,.934),.5+.45*lobe);
 vec3 pigment=mix(cloud,clay,earth);
 vec3 light=mix(vec3(.99,.623,.372),vec3(1.,.945,.849),smoothstep(.052,.51,yardSun.y));
 // Short path lengths at the top are sunlit. The lower parts of a
 // cloud sit beneath several other layers and mostly see skylight.
 vec3 lighted=vec3(.011,.018,.032)+day*(vec3(.092,.128,.187)+light*lobe*.916);
 float scatter=.281+.91*top+.17*rim;
 vec3 col=pigment*lighted*scatter*(.89+.31*steam);
 // Warm light comes from inside the advancing cloud, dimming as it
 // spreads. Distant droplets have a narrow, bright backscattered rim.
 float incandescence=atmosphere.y*yardFlash*(.62+.58*max(0.,dot(engineLocal,normal))+.39*rim);
 col+=vec3(1.,.28,.071)*incandescence;
 col+=vec3(.25,.37,.474)*incandescence*incandescence*.118;
 col+=yardNight*(.018+.12*atmosphere.z)*vec3(.827,.838,.882)*top;
 col=mix(col,yardHaze,atmosphere.w);
 gl_FragColor=vec4(col,alpha);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
}
