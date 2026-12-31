// Fixed sky in the same inertial reference frame as the main flight camera.
uniform sampler2D milkyway;
uniform mat3 toICRF;
uniform mat3 lensFrame;
uniform vec3 viewer;
uniform float angleScale;
uniform vec2 viewShift;
vec3 cameraRay(vec2 uv){return normalize(lensFrame*vec3((uv+viewShift)*angleScale,-1.));}
vec3 skyLight(vec3 ray){
 vec3 rd=toICRF*ray;
 vec3 d=vec3(rd.x,-rd.z,rd.y);
 vec3 gal=vec3(dot(d,vec3(-.05487556,-.87343709,-.48383502)),
  dot(d,vec3(.49410943,-.44482963,.74698224)),
  dot(d,vec3(-.86766615,-.19807637,.45598378)));
 vec2 uv=vec2(.5-atan(gal.y,gal.x)*.15915494,.5+asin(clamp(gal.z,-1.,1.))*.318309886);
 vec2 du=dFdx(uv),dv=dFdy(uv);du.x-=round(du.x);dv.x-=round(dv.x);
 vec3 sky=textureGrad(milkyway,uv,du,dv).rgb;
 // Faint synthetic stars on a fixed sphere. Blend two stereographic
 // coordinate patches away from the pole to avoid seam and pole artifacts.
 vec3 c=vec3(.003,.007,.02)+max(vec3(0.),sky-.033)*vec3(.37,.45,.57);
 for(int i=0;i<2;++i){
  float lat=gal.z*(i==0?1.:-1.);
  vec2 p=gal.xy/max(.43,1.+lat)+float(i)*12.341;
  float blend=smoothstep(-.44,.44,lat);
  vec3 s=sparkle(p*118.+14.38,.65,.82)*.84;
  s+=sparkle(p*52.7+45.29,.83,1.31)*1.47;
  s+=sparkle(p*17.16+1.93,.89,2.)*2.7;
  c+=s*blend;
 }
 return c;
}
