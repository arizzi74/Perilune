vec3 meteorShower(vec2 p,vec3 bg){
 p=turn(orbit.x*.35)*p+vec2(-orbit.x,orbit.y)*.41;
 float zoom=1.-other*.12;
 float horizon=-.39-.16*p.x*p.x-1.07*other;
 float high=p.y-horizon;
 vec2 earth=vec2(p.x,p.y+3.46+other*1.07);
 float r=length(earth);
 float az=atan(earth.y,earth.x+.0001);
 vec3 c=bg;
 float haze=exp(-max(0.,high)*4.7);
 c+=vec3(.029,.095,.23)*haze;
 c+=vec3(.24,.17,.091)*exp(-abs(high)*10.);
 c+=vec3(.32,.68,.97)*exp(-abs(high-.017)*71.);
 if(high<0.){
  vec2 q=vec2(az*12.,sqrt(-high)*3.2);
  float terrain=field(q+13.);
  float cloud=field(q*3.5+terrain*3.);
  vec3 ground=vec3(.013,.029,.063)+pow(sat(terrain-.25),2.)*vec3(.12,.22,.33);
  float lights=pow(sat(2.42*(terrain-.43)),2.)*pow(grain(q*91.),7.);
  ground+=vec3(.85,.47,.165)*lights;
  ground+=vec3(.11,.137,.16)*pow(cloud,3.);
  c=mix(c,ground,smoothstep(0.,.09,-high));
 }
 // Parallel streams share an apparent radiant. Model the luminous phase
 // only, with a thin ionized trail persisting behind each hot head.
 vec2 radiant=vec2(.29,.64)-vec2(.31,.55)*other;
 float intensity=.4+.6*exp(-7.*phase*phase);
 float front=smoothstep(.0,.18,high);
 float u=t*19.;
 for(int i=0;i<21;i++){
  float id=float(i);
  float n=u*.74+id*.718;
  vec4 a=rng(vec2(id*4.14,floor(n)*9.1+37.));
  float f=fract(n);
  float theta=a.x*6.283185;
  if(other<.5)theta=3.14+a.x*3.14;
  vec2 dir=vec2(cos(theta),sin(theta));
  vec2 d=p-radiant;
  float along=dot(d,dir),across=dot(d,vec2(-dir.y,dir.x));
  float head=.081+a.y*1.17+f*(.36+.92*a.z);
  float span=.086+.47*a.z;
  float dist=length(vec2(across,along-head));
  float line=max(.0,head-along);
  float drop=smoothstep(.0,.16,f)*(1.-smoothstep(.52,.98,f));
  float power=max(.05,a.w*a.w)*drop*intensity;
  float width=.001+.0015*a.z;
  float streak=exp(-abs(across)/width)*exp(-line*4./span);
  streak*=1.-smoothstep(.0,.009,along-head);
  vec3 color=mix(vec3(.37,.87,1.),vec3(1.,.79,.52),a.z);
  float tail=.26*exp(-abs(across)*121.-line*8./span)*(1.-smoothstep(0.,.016,along-head));
  c+=color*power*front*(3.52*streak+tail+exp(-dist*48.)*1.43);
  c+=vec3(1.2,1.52,1.73)*exp(-dist*215.)*power*front*1.6;
 }
 return c;
}
