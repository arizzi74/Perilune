varying vec3 vRay;
varying vec2 vScreen;
uniform vec3 axisX;
uniform vec3 axisY;
uniform vec3 axisZ;
uniform vec3 eye;
uniform vec3 light;
uniform vec4 foregroundA;
uniform mat3 moment;
uniform float flatten;
uniform float c;
uniform float progress;
uniform float novaAge;
uniform float activity;
uniform float opacityScale;
uniform float exposure;
uniform sampler2D randomMap;

const float PI=3.14159265359;
const float SHELL=1.006;
float noiseField(vec3 point){
 vec3 cell=floor(point),f=fract(point);
 f=f*f*(3.-2.*f);
 vec2 p=cell.xy+f.xy+vec2(37.,17.)*cell.z;
 return mix(textureLod(randomMap,(p+.5)/256.,0.).x,
            textureLod(randomMap,(p+vec2(37.5,17.5))/256.,0.).x,f.z);
}
float randomCell(vec2 id){
 return textureLod(randomMap,(mod(id,256.)+.5)/256.,0.).x;
}

// Six landing sites. A corrugated wavefront advances along the cloud
// bands, leaving small islands of uncovered cloud between the colonies.
float arrivalAt(vec3 p,float detail){
 float shear=.118*sin(p.y*8.-.48)+.037*cos(p.y*19.6);
 p.xz=mat2(cos(shear),sin(shear),-sin(shear),cos(shear))*p.xz;
 float age=.173+.546*length(p-vec3(-.821,.519,.24));
 age=min(age,.331+.469*length(p-vec3(-.739,-.253,-.625)));
 age=min(age,.361+.457*length(p-vec3(.11,.189,.976)));
 age=min(age,.427+.454*length(p-vec3(.306,.934,-.187)));
 age=min(age,.297+.511*length(p-vec3(.866,-.151,-.477)));
 age=min(age,.476+.493*length(p-vec3(-.164,-.98,.114)));
 vec3 wind=p*vec3(3.4,6.1,3.4);
 float channel=noiseField(wind+vec3(8.7,1.3,9.1));
 float ridges=noiseField(3.7*wind+2.35*channel);
 float breakup=noiseField(13.9*wind+4.2*ridges);
 age+=(.187*(channel-.5)+.118*(ridges-.5)+.071*(breakup-.5)*detail)
       *smoothstep(.15,.43,age);
 return clamp(age,.151,.861);
}

void main(){
 vec3 ray=normalize(vRay);
 vec3 dir=vec3(dot(ray,axisX),dot(ray,axisY)*flatten,dot(ray,axisZ));
 float a=dot(dir,dir);
 // The ray moment is carried from the planet renderer in double precision
 // on distant views, avoiding cancellation when the disk is only pixels wide.
 vec3 angular=c>1.?(moment*vec3(vScreen,1.))/length(vRay):cross(eye,dir);
 float disc=SHELL*SHELL*a-dot(angular,angular);
 float aa=max(.000001,fwidth(disc)*.6);
 vec3 hit=(cross(dir,angular)-sqrt(max(0.,disc))*dir)/a;
 vec3 n=hit/SHELL;
 float footprint=max(length(dFdx(n)),length(dFdy(n)));
 if(disc < -aa||dot(eye,dir)>=0.)discard;
 if(foregroundA.w>0.&&dot(ray,foregroundA.xyz)>0.&&length(cross(ray,foregroundA.xyz))<foregroundA.w)discard;

 vec3 normal=normalize(n*vec3(1.,flatten,1.));
 float mu=sqrt(max(0.,disc)/a)/SHELL;
 float rim=pow(clamp(1.-mu,0.,1.),3.);
 float detail=1.-smoothstep(.009,.058,footprint);
 float birth=arrivalAt(n,detail);
 float age=progress-birth;
 if(age<-.106)discard;

 // Approximately equal-width meridian cells with wrapped IDs at the seam.
 // A second lattice divides each parent into 16 individual monoliths.
 float rows=146.;
 float latitude=asin(clamp(n.y,-1.,1.))/PI+.5;
 float longitude=atan(n.z,n.x)/(2.*PI)+.5;
 float row=min(rows-.001,latitude*rows);
 float band=floor(row);
 float columns=max(4.,floor(4.62*rows*sin((band+.5)*PI/rows)+.5));
 float u=longitude*columns+randomCell(vec2(band,41.));
 vec2 cell=vec2(u,row);
 vec2 index=vec2(mod(floor(u),columns),band);
 float seed=randomCell(index);
 float size=clamp(footprint*rows/PI,.0001,2.);
 float resolved=1.-smoothstep(.16,.88,size);
 vec2 uv=fract(cell)-.5;
 vec2 border=.5-abs(uv);
 float dist=min(border.x*.433,border.y);
 float grow=age+.104*(seed-.5)*(.36+.64*resolved);
 float edge=.004+.064*(1.-resolved);
 float plate=smoothstep(-edge,edge,grow+min(.034,dist*.19)*resolved);
 // The sub-pixel population converges to the mean of the same coverage
 // function. This keeps distant orbital jumps free from moiré.
 plate=mix(smoothstep(-.046,.044,age),plate,resolved);
 plate=mix(plate,1.,smoothstep(.888,.94,progress));
 float shade=smoothstep(-.098,.023,age)*.66;
 float mask=plate+(1.-plate)*shade;
 float limb=smoothstep(-aa,aa,disc);

 float sunlight=dot(normal,light);
 float day=smoothstep(-.13,.91,sunlight);
 vec3 halfVector=light-vec3(dot(ray,axisX),dot(ray,axisY),dot(ray,axisZ));
 float frost=pow(clamp(dot(normal,halfVector)/max(.0001,length(halfVector)),0.,1.),41.);
 float metal=(.29+day*.71)*(.68+(seed-.5)*.8*resolved);
 vec3 ice=vec3(.54,.691,.935);
 vec3 bronze=vec3(1.,.802,.631);
 vec3 ground=vec3(.005,.007,.012)+ice*metal*(.042+.113*rim);
 ground+=bronze*(.066*frost+.014*day)*(.68+seed*resolved);
 float bevel=1.-smoothstep(.0,.009+size*.81,dist);
 ground+=mix(ice,bronze,day)*bevel*resolved*(.026+.047*day+.066*rim);
 float fresh=smoothstep(-.012,.025,grow)*(1.-smoothstep(.024,.131,grow));
 ground+=bronze*day*resolved*fresh*(.083*bevel+.179*pow(seed,7.));
 vec2 fineBorder=.5-abs(fract(cell*4.)-.5);
 float fineDist=min(fineBorder.x*.433,fineBorder.y);
 float hairline=(1.-smoothstep(.0,.017+size*2.,fineDist))*(1.-smoothstep(.034,.12,size));
 ground+=ice*hairline*(.019+.026*day);
 ground+=ice*pow(rim,2.)*(.101+.25*day);

 // Residual copper light threads between settled plates, then glows out
 // from the seams before the first photospheric fractures break through.
 float heat=smoothstep(.683,.966,progress);
 float compression=smoothstep(0.,2.85,novaAge);
 float stress=noiseField(n*6.28+3.1*noiseField(n*2.96));
 float fissure=1.-smoothstep(.016,.194+.075*compression,abs(stress-.528));
 float phase=progress*29.+novaAge*.57;
 float pulse=1.+activity*.16*sin(phase+stress*24.);
 float hot=heat*pulse*(.29+fissure*.71)*(.19+.81*seed);
 float vein=mix(.046,bevel,resolved)+.093*hairline;
 vec3 copper=vec3(1.,.465,.171);
 ground+=copper*hot*(.42+.86*compression)*(vein+.068*fissure+.065*compression);
 ground+=vec3(1.,.481,.215)*heat*pow(rim,1.45)*(.075+.31*compression);
 vec3 color=ground*plate/max(.0001,mask);
 gl_FragColor=vec4(color*exposure,limb*mask*opacityScale);
}
