varying vec3 vRay;
uniform sampler2D galaxyNoise;
uniform float deepGain;

float fieldHash(vec2 p){
 vec3 q=fract(vec3(p.xyx)*vec3(.1031,.11369,.13787));
 q+=dot(q,q.yzx+19.19);
 return fract((q.x+q.y)*q.z);
}
float fieldNoise(vec2 p){
 return textureLod(galaxyNoise,(p+.5)/256.,0.).r;
}

// Each faint patch is an unresolved galaxy, with a distribution of angular
// sizes, axis ratios and colors. The seeing disk conserves flux under zoom.
vec3 deepPopulation(vec2 uv,float pixel,float grid,float limit,float strength){
 vec2 p=uv*grid;
 vec2 cell=floor(p);
 vec4 random=textureLod(galaxyNoise,fract((cell+.5)/256.),0.);
 if(random.x<limit)return vec3(0.);
 vec2 q=fract(p)-(vec2(.5)+(random.yz-.5)*.51);
 float angle=6.2831853*random.w;
 float c=cos(angle),s=sin(angle);
 vec2 disk=vec2(q.x*c-q.y*s,q.x*s+q.y*c);
 float light=pow((random.x-limit)/(1.-limit),2.3);
 float size=mix(.013,.109,light)*(.72+.38*random.z);
 float axis=min(size,size*(.21+.70*random.y));
 float blur=clamp(pixel*grid*.63,.0004,.26);
 vec2 breadth=sqrt(vec2(size*size,axis*axis)+blur*blur);
 vec2 x=disk/breadth;
 float r=dot(x,x);
 float core=exp(-r*1.1),halo=.17*exp(-r*.36);
 float soft=core+halo;
 float visible=(size*axis)/(breadth.x*breadth.y);
 float activity=fieldHash(cell+19.16);
 vec3 old=vec3(1.,.765,.585),young=vec3(.57,.74,1.);
 vec3 color=mix(old,young,activity)*(.80+.20*random.z);
 return color*soft*visible*strength*(.23+.77*light);
}

vec3 hemisphere(vec3 d,float pixel,float signY){
 // Stereographic charts keep distant objects fixed to the sky at the
 // poles. The overlapping bands carry independent populations.
 float depth=1.+signY*d.y;
 vec2 uv=signY*d.xz/depth+vec2(.17*signY,-.313);
 float footprint=pixel/depth;
 float cloud=fieldNoise(uv*16.8);
 float group=fieldNoise(uv*4.1+vec2(12.,17.));
 float haze=pow(cloud,3.)*pow(group,2.);
 vec3 sky=vec3(.0051,.0074,.0141)+vec3(.013,.017,.031)*haze;
 sky+=deepPopulation(uv,footprint,19.,.988,.39);
 sky+=deepPopulation(uv,footprint,61.,.967,.53);
 sky+=deepPopulation(uv,footprint,153.,.937,.34);
 if(footprint*459.<.64)sky+=deepPopulation(uv,footprint,459.,.924,.24)*(1.-smoothstep(.20,.64,footprint*459.));
 return sky;
}
void main(){
 vec3 rd=normalize(vRay);
 vec3 dx=dFdx(rd),dy=dFdy(rd);
 float pixel=max(length(dx),length(dy));
 float blend=smoothstep(-.125,.125,rd.y);
 vec3 sky=vec3(0.);
 if(blend>0.)sky+=blend*hemisphere(rd,pixel,1.);
 if(blend<1.)sky+=(1.-blend)*hemisphere(rd,pixel,-1.);
 float gain=pow(clamp(deepGain,.04,24.),.53);
 sky*=gain;
 sky+=(fieldHash(gl_FragCoord.xy)-.5)/315.;
 gl_FragColor=vec4(clamp(sky,0.,.95),1.);
}
