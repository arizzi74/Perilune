varying vec3 chamber;
uniform vec3 eye;
uniform vec3 toSun;
uniform vec3 haze;
uniform vec2 weather;
uniform sampler2D randomMap;
const mat2 turn=mat2(.8,.6,-.6,.8);
float grain(vec2 p){
 vec2 a=floor(p),b=fract(p);
 b=b*b*(3.-2.*b);
 return textureLod(randomMap,(a+b+.5)/256.,0.).x;
}
float turbulence(vec2 p){
 float v=grain(p)*.531;
 p=turn*p*2.08;v+=grain(p)*.255;
 p=turn*p*2.12;v+=grain(p)*.125;
 p=turn*p*2.04;v+=grain(p)*.062;
 return v+grain(turn*p*2.09)*.031;
}
float sat(float v){return clamp(v,0.,1.);}
float fissure(float a,float wide,float fade){
 float d=abs(fract(a+.5)-.5);
 return 1.-smoothstep(wide,wide+fade,d);
}
vec3 skyGlass(vec3 p,vec3 ray,float range){
 // A continuous weather picture projected on concentric plates of glass.
 // Its lighting follows the local day while the works remain illuminated.
 vec2 q=p.xz*.00106;
 float r=length(q);
 float time=weather.x,day=weather.y;
 float theta=atan(q.y,q.x);
 vec2 wind=vec2(.00198,.00054)*time;
 float broad=turbulence(q*1.73+wind);
 float billow=turbulence(q*5.31+wind*3.47+vec2(broad*.74,-broad*.57));
 float cotton=turbulence(q*12.7-wind*1.72+billow);
 float storm=smoothstep(.18,.84,broad*.61+billow*.35+cotton*.21);
 vec3 light=normalize(mix(normalize(vec3(.4,.8,.2)),toSun,.32*day));
 vec3 direction=normalize(vec3(q.x,1.3,q.y));
 float incident=sat(dot(direction,light));
 float halo=pow(incident,28.)+.57*pow(incident,7.)+1.6*pow(incident,360.);
 float contour=pow(sat(1.-abs(storm-.51)),5.);
 vec3 sky=mix(vec3(.047,.115,.20),vec3(.143,.255,.37),sat(.58*billow+.4*incident));
 vec3 cloud=mix(vec3(.42,.49,.54),vec3(.134,.164,.186),sat(storm+cotton*.26));
 vec3 col=mix(sky,cloud,storm)+vec3(1.,.817,.62)*halo*(.32-.235*storm+.39*contour);
 col*=.16+day*.99;
 // Dark panel joints widen and attenuate with distance to the observer.
 float pixel=min(.031,.002+.0000068*range);
 float segment=theta*19.098593;
 float radial=r*6.;
 float detail=1.-smoothstep(1220.,3550.,range);
 float line=max(fissure(segment,.008,pixel*1.8)*detail,fissure(radial,.004,pixel));
 float rib=max(fissure(segment*.1666667,.003,pixel*.26),fissure(radial*.25,.005,pixel*.37));
 float facet=grain(vec2(floor(radial),floor(segment)));
 col*=.927+facet*.136;
 col*=1.-.53*line;
 col=mix(col,vec3(.017,.023,.025),rib*.82);
 float lightSeam=fissure(radial*.25+.014,.002,pixel*.16)*fissure(segment*.5,.135,.021);
 col+=vec3(.71,.378,.132)*lightSeam*detail;
 return col*(1.-.84*smoothstep(1.63,3.54,r));
}
vec3 rockWall(vec3 p,float distanceEye){
 // Crevices cut through old excavations. Levels of occupied tunnels are
 // visible beyond the hanging buildings, even when the ceiling goes dark.
 vec2 q=vec2(atan(p.z,p.x)*522.,p.y*.152);
 float cave=turbulence(q*vec2(.031,.017));
 float stone=turbulence(q*vec2(.134,.077)+cave*2.3);
 float cut=fract(q.y*.054);
 float ridge=smoothstep(.33,.86,.54*cave+.59*stone);
 float exposed=1.-smoothstep(.76,.985,cave+stone*.51+cut*.17);
 vec3 col=mix(vec3(.054,.066,.071),vec3(.041,.032,.029),ridge)*(.42+.64*cave)*(.39+.61*exposed);
 float layer=grain(vec2(floor(q.x*.072),floor(q.y*.054)));
 float occupation=smoothstep(.39,.54,layer)*exposed;
 float strip=fissure(q.y*.054,.008,.024)+.67*fissure(q.y*.054-.19,.005,.017);
 float lit=grain(floor(q*vec2(.78,.51)));
 col+=mix(vec3(.38,.62,.97),vec3(1.,.46,.171),smoothstep(.31,.41,layer))*strip*min(1.,.13+lit*1.36)*occupation;
 float flare=pow(sat(layer),8.)*fissure(q.x*.072,.022,.03)*strip;
 return col+vec3(1.42,.621,.33)*flare;
}
vec3 basin(vec3 p,vec3 ray){
 float t=weather.x;
 vec2 wind=vec2(.096,-.13)*t;
 vec2 q=p.xz;
 float waves=turbulence(q*.021+wind);
 float fine=turbulence(q*vec2(.082,.235)-wind*.83+waves*.61);
 float noise=turbulence(q*.0032);
 float coastline=noise*.53+.29*waves+.086*fine+.26*smoothstep(210.,2450.,length(q));
 float bare=smoothstep(.705,.72,coastline);
 vec2 reflected=q+vec2((fine-.48)*115.,(waves-.5)*53.);
 vec3 water=vec3(.017,.067,.083)*(.46+waves);
 vec3 n=normalize(vec3(.47*(fine-.5),1.,.46*(waves-.5)));
 float grazing=pow(1.-sat(dot(n,-ray)),3.);
 water+=vec3(.073,.124,.16)*(.31+grazing)*(.42+fine);
 float bronze=exp(-abs(reflected.x-17.)*.013)*(1.-smoothstep(-205.,0.,reflected.y));
 float lamp=(.31+.8*waves)*smoothstep(.43,.64,fine)*bronze;
 float gleam=pow(sat(dot(reflect(ray,n),normalize(vec3(.45,.83,.31)))),37.);
 water+=vec3(1.,.47,.19)*lamp+vec3(.63,.73,.77)*gleam;
 float slip=pow(sat(1.-abs(coastline-.706)*47.),2.);
 return mix(water,vec3(.037,.038,.034)*(.86+waves),bare)+vec3(.24,.51,.51)*slip*.24;
}
void main(){
 vec3 direction=chamber-eye;
 float range=max(length(direction),.01);
 vec3 ray=direction/range;
 bool roof=chamber.y>699.95;
 bool water=chamber.y< -467.95;
 vec3 col;
 if(roof)col=skyGlass(chamber,ray,range);
 else if(water)col=basin(chamber,ray);
 else col=rockWall(chamber,range);
 float opacity=1.-exp(-range*range*(roof?.00000013:water?.00000023:.000000078));
 vec3 mist=haze*mix(.5,1.43,smoothstep(-454.,650.,chamber.y));
 col=mix(col,mist,opacity);
 gl_FragColor=vec4(max(col,vec3(0.)),1.);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
}
