// Backward null geodesics in Boyer–Lindquist coordinates (G=M=c=1).
// The ZAMO tetrad supplies constants of motion. The angular Hamiltonian
// splits into exact motion on a unit sphere and a polar kick. A third
// term integrates the frame-dragging azimuth separately. No pole wrap.
uniform float kSpin;
uniform float kEdge;
uniform float kCycle;
uniform float kStep;
vec3 aroundY(vec3 p,float a){
 float c=cos(a),s=sin(a);
 return vec3(c*p.x+s*p.z,p.y,c*p.z-s*p.x);
}
vec4 emitKerr(float radius,float azimuth,float shift){
 float r=radius/kEdge;
 float edge=smoothstep(.998,1.08,r)*(1.-smoothstep(8.,30.,r));
 if(edge<.0005)return vec4(0.);
 float l=log(max(.84,r));
 float drive=24./(pow(radius,1.5)+kSpin);
 float ft=kCycle*.079;
 vec2 seed=vec2(cos(azimuth),sin(azimuth));
 float perturb=fbm(seed*2.7+l*4.6+.34*sin(kCycle*.15));
 float ring=l*9.85+.22*perturb+.063*cos(azimuth*2.+3.81*l);
 float phase=azimuth+2.6*l;
 float p0=phase+fract(ft)*drive,p1=phase+fract(ft+.5)*drive;
 vec2 t0=vec2(cos(p0),sin(p0)),t1=vec2(cos(p1),sin(p1));
 float blend=smoothstep(.0,1.,abs(2.*fract(ft)-1.));
 float lane=mix(fbm(t0*vec2(4.,1.4)+vec2(1.,ring*1.14)),fbm(t1*vec2(4.,1.4)+vec2(1.,ring*1.14)),blend);
 float spiral=mix(fbm(t0*14.+vec2(2.,ring*9.+lane*6.)),fbm(t1*14.+vec2(2.,ring*9.+lane*6.)),blend);
 float wisps=fbm(seed*43.+vec2(spiral*1.6+l*83.,59.*ring+lane*12.));
 float thread=.5+.5*cos(ring*16.+lane*3.+4.*spiral+.8*wisps);
 float bands=fbm(vec2(.63*ring,9.*ring+.5*sin(azimuth)));
 float body=sat(.09+lane*.64+spiral*.61+.38*(wisps-.5)+.19*(thread-.5)+.43*(bands-.48));
 float peak=pow(max(0.,1.55/r),3.)*max(0.,1.-inversesqrt(r))*5.2;
 float intensity=clamp(shift,.03,3.);
 float brightness=pow(max(0.,peak*intensity*intensity*intensity),.41)*(.27+.91*body*body+.48*spiral);
 float color=pow(max(0.,peak),.25)*intensity*(.67+.55*body);
 #if REGION==4
 vec3 cold=vec3(.24,.062,.17),mid=vec3(.86,.43,.42),hot=vec3(.83,1.44,2.1);
 #elif REGION==5
 vec3 cold=vec3(.37,.105,.032),mid=vec3(1.48,.752,.24),hot=vec3(1.85,1.54,1.);
 #else
 vec3 cold=vec3(.54,.075,.025),mid=vec3(1.47,.56,.14),hot=vec3(1.68,1.48,1.16);
 #endif
 vec3 rgb=mix(cold,mid,smoothstep(.08,.57,color));
 rgb=mix(rgb,hot,smoothstep(.48,1.27,color));
 rgb=mix(rgb,vec3(1.64,1.85,2.24),smoothstep(1.38,2.22,color));
 float alpha=edge*clamp(.24+1.02*body,.18,.99)*(1.-.7*smoothstep(5.,25.,r));
 return vec4(rgb*brightness,alpha);
}
float radialAcceleration(float u,vec3 coeff){
 return u*(coeff.x+u*(coeff.y+u*coeff.z));
}
float omegaK(float u,float a,float l){
 return -a*u*(2.-a*l*u)/max(1.-2.*u+a*a*u*u,.00001);
}
vec3 blackHole(vec3 ray){
 const vec3 axis=vec3(0.,1.,0.);
 vec3 n=-starOne.xyz;
 float a=kSpin,aa=a*a;
 float r=2./max(1.e-9,starOne.w),u=1./r;
 float s=max(1.e-7,length(n.xz));
 vec3 phi=cross(axis,n)/s;
 if(s<.00001)phi=vec3(0.,0.,-1.);
 vec3 north=cross(n,phi);
 float sigma=r*r+aa*n.y*n.y;
 float delta=r*r-2.*r+aa;
 float big=sq(r*r+aa)-aa*delta*s*s;
 float el=dot(ray,phi)*sqrt(big/sigma);
 float E=sqrt(sigma*delta/big)-2.*a*r*s*el/big;
 float pn=dot(ray,north)*sqrt(sigma)/E,pe=el/E;
 vec3 w=pn*north+pe*phi;
 float lambda=-s*pe;
 float q=pn*pn+n.y*n.y*(pe*pe-aa);
 float b2=lambda*lambda+q-aa;
 float limit=1./(1.+sqrt(1.-aa));
 vec3 coeff=vec3(-b2,3.*(sq(lambda-a)+q),-2.*aa*q);
 float du=-sqrt(sigma*delta)*dot(ray,n)/(r*r*E);
 float h=kStep/max(1.7,sqrt(max(0.,b2)+2.*aa));
 float drag=0.;
 bool escape=false;
 float swept=0.;
 vec3 lit=vec3(0.);
 float transparency=1.;
 int hits=0;
 for(int i=0;i<152;i++){
  // Fourth-order update for radial motion, including a turning point.
  float a1=radialAcceleration(u,coeff);
  float um=u+.5*h*du+.125*h*h*a1;
  float a2=radialAcceleration(um,coeff);
  float endU=u+h*du+.5*h*h*a2;
  float a3=radialAcceleration(endU,coeff);
  float nxt=u+h*du+h*h*(a1+2.*a2)/6.;
  du+=h*(a1+4.*a2+a3)/6.;
  float frac=nxt>=limit?(limit-u)/(nxt-u):nxt<=0.?u/(u-nxt):1.;
  float dt=h*frac;
  float stop=clamp(nxt,0.,limit*.99999);
  float prev=drag;
  drag+=dt*(omegaK(u,a,lambda)+4.*omegaK(.5*(u+stop),a,lambda)+omegaK(stop,a,lambda))/6.;
  vec3 start=n;
  w+=.5*dt*aa*n.y*(axis-n*n.y);
  float speed=length(w),arc=speed*dt;
  float cosx=cos(arc),sinx=sin(arc);
  n=normalize(n*cosx+w*(sinx/max(speed,1.e-15)));
  w=w*cosx-start*(speed*sinx);
  w+=.5*dt*aa*n.y*(axis-n*n.y);
  swept+=arc;
  if(start.y*n.y<0.&&hits<4){
   float t=start.y/(start.y-n.y);
   float distance=1./max(.000001,mix(u,stop,t));
   if(distance>kEdge&&distance<30.*kEdge){
    vec3 outpos=mix(start,n,t);
    float az=atan(outpos.z,outpos.x)-mix(prev,drag,t);
    float wphi=inversesqrt(distance*distance*distance);
    float g=sqrt(max(0.,1.-3./distance+2.*a*wphi))/(E*max(.00001,1.+(a-lambda)*wphi));
    vec4 disk=emitKerr(distance,az,g);
    lit+=transparency*disk.rgb*disk.a;
    transparency*=1.-disk.a;
    hits++;
   }
  }
  u=nxt;
  if(u>=limit||transparency<.009)break;
  if(u<=0.){escape=true;break;}
 }
 vec3 bg=vec3(.0005,.001,.002);
 vec3 d=aroundY(n,drag);
 if(escape){
  bg=sky(d);
  #if REGION == 2
   if(starTwo.w>0.)bg+=star(d,starTwo,vec3(.416,.735,1.37),.88);
  #elif REGION == 4
   bg+=vec3(.057,.092,.183)*sq(fbm(d.xy*6.+1.9*fbm(d.zy*3.5)));
  #endif
  bg*=clamp(1./(E*E),.45,3.);
 }
 float loops=smoothstep(5.2,12.,swept);
 lit+=vec3(.81,.55,.31)*(.14+.24*transparency)*loops;
 return lit+transparency*bg;
}
