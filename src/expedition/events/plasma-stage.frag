vec3 solarScene(vec2 p,vec3 bg){
 bool cme=phase>1.5;
 float zoom=cme?(other>.5?.331:.41):(other>.5?.741:1.04);
 vec2 offset=cme?(other>.5?vec2(-.08,-.09):vec2(-.54,-.22)):(other>.5?vec2(0.):vec2(-.72,-.26));
 // The observatory tracks the rotating active region at effectively
 // infinite distance. Flight uses the same geometry in perspective.
 vec2 loc=(p-offset)/zoom;
 vec3 ray=vec3(0.,0.,-1.),closest=vec3(loc,0.);
 ray.yz=turn(orbit.y)*ray.yz;closest.yz=turn(orbit.y)*closest.yz;
 ray.xz=turn(orbit.x)*ray.xz;closest.xz=turn(orbit.x)*closest.xz;
 float r=length(loc);
 float pixel=max(.00001,.72*length(dFdy(closest)));
 float disk=1.-smoothstep(1.-pixel,1.+pixel,r);
 bool occulted=cme&&other>.5&&r<1.074;
 vec3 flare=occulted?vec3(.022,.032,.046):solarEmitter(ray,closest,-99.,pixel,disk);
 vec3 col=(r>1.01?bg:vec3(0.))+flare;
 if(cme&&other>.5){
  col=col*vec3(.82,.98,1.24)+.085*vec3(.14,.34,.57);
  col+=vec3(.47,.67,.87)*exp(-270.*abs(r-1.));
 }
 return col;
}
