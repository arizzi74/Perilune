varying vec3 vRay;
varying vec2 vScreen;
uniform sampler2D milkyway;
uniform float skyExposure;
uniform vec3 sun;
uniform float angle;
uniform float sunVisible;
uniform mat3 toSun;
uniform float time;
uniform vec2 uSize;
uniform vec3 uLook;
float hash(vec2 p) {vec3 p3=fract(vec3(p.xyx)*.1031);p3+=dot(p3,p3.yzx+33.33);return fract((p3.x+p3.y)*p3.z);}
// SOLAR_PLASMA
void main(){
 vec3 rd=normalize(vRay);
 float angleShift=0.;
 if(earthLimb.w>.001){
  angleShift=limbAngle(rd);
  if(angleShift>.0000001)rd=shiftRay(rd,-angleShift);
 }
 vec3 d=vec3(rd.x,-rd.z,rd.y);
 vec3 gal=vec3(dot(d,vec3(-.05487556,-.87343709,-.48383502)),
  dot(d,vec3(.49410943,-.44482963,.74698224)),
  dot(d,vec3(-.86766615,-.19807637,.45598378)));
 vec2 uv=vec2(.5-atan(gal.y,gal.x)*.15915494,.5+asin(clamp(gal.z,-1.,1.))*.318309886);
 vec2 du=dFdx(uv),dv=dFdy(uv);du.x-=round(du.x);dv.x-=round(dv.x);
 vec3 stars=textureGrad(milkyway,uv,du,dv).rgb;
 float dust=stars.r*.28+stars.g*.54+stars.b*.18;
 vec3 bg=vec3(.004,.009,.021)+max(vec3(0.),stars-.041)*vec3(.28,.39,.62);
 bg+=smoothstep(.07,.34,dust)*vec3(.008,.010,.018);
 bg*=skyExposure;
 // Optical magnification resolves the disk independently of distance.
 // Keep its angular radius physical and scale the glare to the field.
 float optics=clamp(2.*uSize.y,.00001,1.);
 float a=length(rd-sun)/optics;
 float apparent=angle/optics;
 float power=clamp(angle/.0046,0.,2.);
 float off=length(cross(rd,sun));
 float aa=max(.0000001,.61*max(length(dFdx(rd)),length(dFdy(rd))));
 bool facing=dot(rd,sun)>0.;
 float disk=facing?(1.-smoothstep(angle-aa,angle+aa,off))*smoothstep(0.,.00005,apparent):0.;
 vec3 point=vec3(1.,.94,.83)*disk*3.;
 vec3 glare=vec3(1.,.94,.83)*pow(1.+a*50.,-2.)*1.3*power;
 glare+=vec3(.75,.74,.72)*exp(-a*22.)*power+vec3(.66,.65,.59)*exp(-a*5.)*power*.13;
 vec3 light=point+glare*sunVisible;
 if(facing&&off<angle*11.&&apparent>.00002){
  float r=off/angle;
  float k=smoothstep(.003,.03,apparent)*(1.-smoothstep(7.,10.,r));
  vec3 ray=toSun*rd,center=toSun*sun;
  vec3 closest=cross(ray,cross(ray,center))/angle;
  vec3 resolved=solarEmitter(ray,closest,-dot(ray,center)/angle,aa/angle,disk);
  float bloom=solActivity.x*exp(-a*27.);
  light=mix(light,resolved+.16*glare*sunVisible*step(1.,r),k)
   +(1.-k)*(.3*resolved+.18*bloom);
 }
 // The planet pass masks the actual occulted rays. Apply integrated
 // eclipse dimming to the unresolved glare alone, not twice to the disk.
 bg=(bg*(1.-disk)+light)*limbExtinction(angleShift);
 bg+=(hash(gl_FragCoord.xy)-.5)/320.;
 gl_FragColor=vec4(bg,1.);
}
