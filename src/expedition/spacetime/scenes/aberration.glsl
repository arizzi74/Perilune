// Look back from the moving camera to the emitter's rest frame.
// +Z is the velocity direction. The angular transform and Doppler
// factor are relativistic. RGB is a deliberately mild spectral proxy.
vec3 aSun(vec3 ray,vec3 aim,vec3 tint,float r,float px,float t){
 vec3 e=ray-aim;
 float d=length(e)/r;
 float core=1.-smoothstep(1.-px/r,1.+px/r,d);
 float rays=exp(-abs(e.y)*138.-abs(e.x)*3.2-abs(e.z)*2.1);
 if(d>2.65)return tint*(rays*.19+.35/(.7+d*d));
 vec3 n=e/r;
 n+=aim*sqrt(max(0.,1.-d*d));
 n.xz=rot(.028*t)*n.xz;
 float turbulent=fbm3(n*4.2+5.33);
 float granules=fbm3(n*29.+turbulent*5.);
 float fine=fbm3(n*103.+granules*2.);
 vec3 normal=e/max(length(e),.00001);
 float plasma=fbm3(normal*14.+vec3(.11*t,-.12*t,2.1*d)+turbulent*2.);
 float flares=exp(-abs(1.-d)*5.)*sq(plasma);
 float halo=exp(-abs(1.-d)*2.)*.19+exp(-abs(1.-d)*33.)*.49;
 vec3 hot=mix(tint,vec3(1.,.98,.8),.66*smoothstep(.35,.8,turbulent+granules*.11));
 vec3 surface=hot*(.46+.76*granules+.64*fine)*(.88+.56*turbulent);
 return surface*core+tint*(halo+.19*rays+flares*1.35+.32/(1.+d*d));
}
vec3 aNursery(vec3 d){
 vec3 q=d;
 q.xy=rot(-.35)*q.xy;
 float distanceToClouds=abs(q.y-.03);
 float k=fbm3(q*3.13-8.3);
 vec3 drift=vec3(k,noise3(q*7.+k),noise3(q*9.+k));
 float left=fbm3(q*8.+1.77*drift);
 float folds=fbm3(q*31.+4.8*drift+left);
 float wisps=fbm3(q*104.+left*4.+folds*6.);
 float layer=exp(-abs(.76*(q.y+.22)+.38*(k-.5)+.22*(left-.43))*(3.6+1.5*left));
 float filaments=smoothstep(.38,.93,.58*left+.36*folds+.21*wisps);
 float dust=1.-.91*smoothstep(.49,.74,.51*folds+.44*left+.27*wisps-.14);
 float crest=sq(1.-abs(2.*k-1.));
 vec3 colour=mix(vec3(.71,.081,.013),vec3(.99,.50,.23),filaments*crest);
 colour=mix(colour,vec3(.89,.38,.48),sat(q.x*.74+.2));
 colour=mix(colour,vec3(.24,.43,.84),smoothstep(.15,.83,distanceToClouds)*.72);
 vec3 knots=vec3(.87,.75,.49)*pow(sat(.83*wisps+.3*left),6.)*layer;
 return (colour*layer*(.16+.95*filaments)+knots)*dust;
}
vec3 journey(vec3 rd,vec2 p,float t,float u,float px){
 vec3 eye=.48*helm.w*vec3(helm.xy,0.);
 float speed=.977*sq(sin(PI*u));
 float inverseGamma=sqrt(1.-speed*speed);
 float ratio=1./max(.0001,1.-rd.z*speed);
 float doppler=inverseGamma*ratio;
 vec3 emitter=normalize(vec3(rd.xy*inverseGamma,rd.z-speed)*ratio);
 vec3 sky=cosmos(emitter)*.85+aNursery(emitter);
 // A compact group of emitters on an inertial celestial sphere.
 sky+=aSun(emitter,normalize(vec3(-.72,.23,.65)-eye),vec3(1.01,.42,.072),.139,px*doppler,t);
 sky+=aSun(emitter,normalize(vec3(.82,-.24,.32)-eye*.61),vec3(.42,.75,1.),.026,px*doppler,t);
 sky+=aSun(emitter,normalize(vec3(.18,.37,-.43)-eye*.24),vec3(1.,.61,.39),.057,px*doppler,t);
 sky+=aSun(emitter,normalize(vec3(.24,-.58,-.35)-eye*.41),vec3(.74,.82,1.),.029,px*doppler,t);
 float shift=clamp(log2(doppler)*.52,-1.,1.);
 float value=dot(sky,vec3(.32,.54,.14));
 vec3 blue=vec3(sky.g*.46+.17*value,sky.r*.69+sky.g*.3,sky.r*.75+sky.b*.48+value*.38);
 vec3 orange=vec3(sky.r*.78+sky.g*.62,sky.b*.36+sky.g*.34,sky.b*.19);
 vec3 light=mix(sky,shift>0.?blue:orange,abs(shift));
 // Compress the large radiance range to reveal the receding hemisphere.
 light*=clamp(pow(doppler,.58),.29,2.36);
 return light/(1.+.21*light);
}
