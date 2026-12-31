float diskTexture(vec2 d,float age){
 float phi=atan(d.y,d.x+.000001);
 float r=length(d);
 float sweep=age*3.8*inversesqrt(max(.18,r*r*r));
 vec2 q=turn(sweep)*d;
 float swell=field(q*3.7);
 float curl=field(vec2(phi*3.-sweep*3.,r*48.+swell*6.));
 float cirrus=field(vec2(phi*4.-sweep*5.2,r*104.+swell*9.+curl));
 return (.24+.86*pow(sat(1.16*curl+.74*cirrus-.42),2.))*(.5+.81*swell);
}
vec3 disruption(vec2 uv,vec3 bg){
 vec2 p=turn(-.23+orbit.x*.42)*((uv+vec2(.17,0.))/mix(1.,1.21,other));
 float angle=clamp(.325+.68*other+orbit.y,.13,1.35);
 float tilt=sin(angle);
 float r=max(length(p),.0001),phi=atan(p.y,p.x+.0001);
 float horizon=.201;
 vec2 plane=p*vec2(1.,1./tilt);
 float farSide=smoothstep(-.05,.14,p.y);
 // Bend the image of the far disk up around the compact object. This is
 // a qualitative illustration, separate from the flight geodesic solver.
 vec2 bend=p*(1.-(.065+.083*farSide)/(r*r));
 vec2 scene=vec2(plane.x,mix(plane.y,bend.y/tilt,smoothstep(.03,.24,p.y)));
 float rho=length(scene),theta=atan(scene.y,scene.x+.00001);
 float age=phase;
 float build=smoothstep(-.036,.32,age);
 vec3 c=stars(uv-p*(.038/(r*r)));
 float swirl=diskTexture(scene,age);
 float rim=smoothstep(.17,.315,rho)*(1.-smoothstep(.41,.95+.14*swirl,rho));
 float doppler=sat(.49-.48*p.x/max(.28,rho));
 vec3 amber=mix(vec3(1.23,.246,.086),vec3(1.61,.91,.53),doppler);
 float cool=exp(-2.51*max(0.,rho-.36));
 c+=amber*rim*swirl*(.031+build)*cool*(.61+1.24*doppler);
 float glow=exp(-3.9*r)*(.27+.93*build);
 c+=vec3(.77,.22,.094)*glow;
 float ring=.68*exp(-405.*abs(r-horizon))+.46*exp(-71.*abs(r-horizon));
 c+=vec3(1.,.51,.23)*ring*(.28+build*.91)*(.46+doppler);
 if(r<horizon)c*=smoothstep(.965,1.,r/horizon);
 float stream=0.;
 float head=-.44+(.65+age*7.9)*.81;
 float len=.24+smoothstep(-.18,.24,age)*4.7;
 float dr=smoothstep(-.12,.34,age);
 vec2 track=p*vec2(1.,1./max(.47,tilt));
 float radial=length(track),a=atan(track.y,track.x+.000001);
 // Return material at progressively smaller orbital radius, with the
 // surviving star leading the stream through periapsis.
 for(int i=-1;i<=1;i++){
  float turnAngle=a+float(i)*6.283185;
  float lag=head-turnAngle;
  float d=.43+.075*pow(max(0.,-turnAngle*2.7),2.)+.105*max(0.,lag);
  d+=.058*sin(turnAngle*2.31)*dr;
  float ratio=sat(lag/len);
  float thick=.031+.048*(1.-ratio)+.039*dr;
  float dist=abs(radial-d);
  float u=exp(-dist*dist/(thick*thick));
  float on=smoothstep(-.13,.14,lag)*(1.-smoothstep(len*.69,len,lag));
  float heat=field(vec2(lag*2.,(radial-d)*47.+.29*sin(13.*lag))+age*4.);
  stream+=(u+.24*exp(-6.*dist))*on*(.24+2.67*heat*heat);
 }
 c+=smoothstep(.196,.209,r)*stream*mix(vec3(1.07,.42,.18),vec3(1.51,.98,.69),swirl)*smoothstep(-.19,-.03,age)*(1.-smoothstep(.51,.81,age));
 // Star stretched toward the tidal axis. Debris emission persists after
 // its bound core has disappeared.
 float dist=.43+.075*pow(max(0.,-head*2.7),2.)+.058*sin(head*2.31)*dr;
 vec2 pos=dist*vec2(cos(head),sin(head)*max(.47,tilt));
 vec2 q=turn(-head)*(p-pos);
 float deform=smoothstep(-.19,.052,age);
 q*=vec2(1.1-.39*deform,.92+.43*deform);
 float starSize=.175*(1.-smoothstep(-.025,.227,age));
 float radius=length(q);
 float alive=1.-smoothstep(-.018,.17,age);
 if(radius<max(starSize,.0001)){
  vec3 n=vec3(q,sqrt(max(0.,starSize*starSize-radius*radius)))/max(.0001,starSize);
  float cells=fog(n*11.+t*9.);
  c=mix(c,mix(vec3(1.08,.45,.24),vec3(1.32,1.08,.84),cells),alive);
 }
 c+=glare(q,alive*1.23,vec3(1.,.59,.34));
 c+=vec3(1.2,.43,.12)*exp(-17.*abs(radius-starSize))*alive*.61;
 return c;
}
