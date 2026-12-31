// All lengths are in equatorial radii. The disk, planet, eclipse and
// projected ring shadow share a body-fixed frame and a single depth order.
uniform vec2 ringLimits;
uniform sampler2D ringProfile;

vec3 ringSample(float r,float footprint){
 float width=ringLimits.y-ringLimits.x;
 float u=(r-ringLimits.x)/width;
 float texels=float(textureSize(ringProfile,0).x);
 float lod=log2(max(1.,footprint*texels/width));
 return textureLod(ringProfile,vec2(u,.5),lod).rgb;
}

float ringLight(vec3 point){
 float elevation=abs(light.y);
 float t=-point.y/(light.y<0.?-max(elevation,.00001):max(elevation,.00001));
 float r=length(point.xz+t*light.xz);
 // Penumbra from the finite apparent diameter of the Sun.
 float blur=max(fwidth(r),abs(t)*max(shadowSource.x,.00033)/max(elevation,.005));
 if(t<=0.||r<ringLimits.x||r>ringLimits.y||elevation<.0002)return 1.;
 float opacity=ringSample(r,blur).r;
 float strength=giantType==1?.88:giantType==0?.02:.24;
 return 1.-strength*(1.-pow(max(.0001,1.-opacity),1./max(elevation,.025)));
}

vec4 ringView(vec3 rd,vec3 dir,vec3 angular,bool hit,float disc){
 // Intersect y=0 using the ray moment instead of adding huge opposing
 // coordinates, so a distant telescope view resolves the Cassini Division.
 if(c<=1.)angular=cross(eye,dir);
 float den=abs(dir.y)<1.e-7?1.e-7:dir.y;
 vec3 p=vec3(angular.z,0.,-angular.x)/den;
 float r=length(p);
 float footprint=max(fwidth(r)*.70,1.e-6);
 vec3 L=normalize(light*vec3(1.,flatten,1.));
 float z=-dot(p,L),clearance=length(cross(p,L));
 float pen=max(fwidth(clearance),max(.00042,shadowSource.x)*max(0.,z));
 if(eye.y*dir.y>=0.||r<ringLimits.x||r>ringLimits.y||c<=0.)return vec4(0.);
 // The first visible ellipsoid root has dot(point,dir) = -sqrt(disc).
 if(hit&&dot(p,dir)>=-sqrt(max(0.,disc)))return vec4(0.);
 vec3 band=ringSample(r,footprint);
 if(band.r<.0001)return vec4(0.);
 float lit=z<=0.?1.:smoothstep(1.-pen,1.+pen,clearance);
 lit*=illumination(p);
 float oblique=1./max(.045,abs(rd.y));
 float alpha=1.-pow(max(.001,1.-band.r),oblique);
 float phase=dot(rd,light);
 float forwardScatter=pow(max(0.,phase),12.);
 float litSide=step(0.,light.y*eye.y);
 float sunAngle=sqrt(abs(light.y));
 // Ice reflects strongly on the sunward face. Backlighting reveals
 // tenuous bands through the dense, much darker inner B ring.
 float reflected=(.61+.42*sunAngle)*(.81-.19*phase);
 float transmittedLight=(.15+.62*(1.-band.r))*(.84+.60*forwardScatter);
 float shade=mix(transmittedLight,reflected,litSide);
 vec3 tint=mix(vec3(.82,.88,1.),vec3(1.05,.94,.79),band.b);
 vec3 col=tint*(.16+.86*band.g)*(.066+lit*shade);
 if(giantType==0)alpha*=.26+.54*forwardScatter;
 if(giantType==3)alpha*=.53+.33*forwardScatter;
 // Fade the unresolved sheet as local ice chunks take over.
 if(giantType==1)alpha*=smoothstep(77.,640.,length(p-eye)*radius);
 alpha*=smoothstep(24000.,230000.,altitude);
 return vec4(col,alpha);
}
