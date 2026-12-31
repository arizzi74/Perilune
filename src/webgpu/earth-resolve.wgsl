// The sky has not been composited with the spacecraft yet. Inspect a sparse
// grid of footprint interiors, then dispatch a single replacement over the
// whole visible Earth only when the original pass has a damaged region.
// Sky and output are the same texture in separate dispatches.
struct Earth {
 eye:vec4f, look:vec4f, right:vec4f, up:vec4f,
 sun:vec4f, tile:vec4f, moon:vec4f, source:vec4f,
 // Altitude and equatorial radius (km), detail switch and flight seconds.
 air:vec4f,
 // Launch camera's east, south, elapsed seconds and coastal weather switch.
 coast:vec4f,
}
@group(0) @binding(0) var<uniform> earth:Earth;
@group(0) @binding(1) var sky:texture_2d<f32>;
@group(0) @binding(2) var<storage,read_write> groupsX:atomic<u32>;
@group(0) @binding(3) var outputSky:texture_storage_2d<rgba16float,write>;
@group(0) @binding(4) var plateSampler:sampler;
@group(0) @binding(5) var periodic:sampler;
@group(0) @binding(6) var landMap:texture_2d<f32>;
@group(0) @binding(7) var weatherMap:texture_2d<f32>;
@group(0) @binding(8) var oceanMap:texture_2d<f32>;
@group(0) @binding(9) var regionMap:texture_2d<f32>;
@group(0) @binding(10) var noiseMap:texture_2d<f32>;
@group(0) @binding(11) var flowMap:texture_2d<f32>;
@group(0) @binding(12) var cells:texture_3d<f32>;
@group(0) @binding(13) var solarDepth:texture_2d<f32>;
@group(0) @binding(14) var billows:texture_3d<f32>;
@group(0) @binding(15) var offsets:texture_2d<f32>;

fn viewRay(id:vec2u,size:vec2u)->vec3f {
 let pixel=(vec2f(id)+.5)/vec2f(size);
 return normalize(earth.look.xyz+(2.*pixel.x-1.)*earth.right.xyz+(1.-2.*pixel.y)*earth.up.xyz);
}
fn flatten()->vec3f {return vec3f(1.,earth.look.w,1.);}
fn intersection(ray:vec3f,height:f32)->f32 {
 let along=-dot(earth.eye.xyz,ray);
 let c=earth.eye.w-height*(2.+height);
 let disc=along*along-dot(ray,ray)*c;
 if(along<=0.||disc<=0.||c<=0.){return -1.;}
 return c/(along+sqrt(disc));
}
fn damaged(id:vec2u)->bool {
 let rgb=textureLoad(sky,id,0).rgb;
 let exponent=bitcast<vec3u>(rgb)&vec3u(0x7f800000u);
 // Even night-side oceans receive ambient light and airglow. Account for
 // exposure reduction during entry. Hot plasma is a separate foreground.
 return any(exponent==vec3u(0x7f800000u))||all(rgb<=vec3f(earth.sun.w*(3./255.)));
}
@compute @workgroup_size(8,8)
fn inspectSurface(@builtin(global_invocation_id) id:vec3u) {
 let size=textureDimensions(sky);
 if(earth.eye.w<=0.||any(id.xy*8u>=size)){return;}
 let pixel=min(id.xy*8u+vec2u(3),size-vec2u(2));
 if(!damaged(pixel)){return;}
 let ray=viewRay(pixel,size)*flatten();
 if(intersection(ray,0.)<=0.){return;}
 // Isolated outliers and the black sky immediately next to the limb
 // must not change the renderer for a whole flight.
 let next=pixel+vec2u(1);
 if(!damaged(next)||!damaged(vec2u(pixel.x,next.y))||!damaged(vec2u(next.x,pixel.y))){return;}
 if(intersection(viewRay(next,size)*flatten(),0.)<=0.){return;}
 atomicStore(&groupsX,(size.x+7u)/8u);
}

// Independent, explicit-level shading. No quad derivatives or samples from
// the damaged image are used to reconstruct Earth.
fn globe(p:vec3f)->vec2f {
 let n=normalize(p);
 let x=select(n.x,1.e-7,abs(n.x)<1.e-7);
 return vec2f(.5+atan2(n.z,x)*.15915494,.5+asin(clamp(n.y,-1.,1.))*.31830989);
}
fn plate(map:texture_2d<f32>,uv:vec2f,span:vec2f)->vec4f {
 let texels=span*vec2f(textureDimensions(map));
 let level=min(f32(textureNumLevels(map)-1u),log2(max(1.,max(texels.x,texels.y))));
 return textureSampleLevel(map,plateSampler,vec2f(fract(uv.x),clamp(uv.y,.001,.999)),level);
}
fn regional(uv:vec2f,span:vec2f)->vec4f {
 let local=vec2f(fract(uv.x-earth.tile.x),uv.y-earth.tile.y)*vec2f(6.,3.);
 let edge=abs(local-.5);
 let weight=earth.tile.z*(1.-smoothstep(.41,.498,max(edge.x,edge.y)));
 if(weight<=0.){return vec4f(0.);}
 let tex=plate(regionMap,local,span*vec2f(6.,3.));
 return vec4f(tex.rgb,weight);
}
fn atlas(uv:vec2f,span:vec2f)->f32 {
 let base=plate(weatherMap,uv,span).r;
 if(earth.tile.z<=0.){return base;}
 let local=vec2f(fract(uv.x-earth.tile.x),uv.y-earth.tile.y)*vec2f(6.,3.);
 let edge=abs(local-.5);
 let weight=earth.tile.z*(1.-smoothstep(.41,.498,max(edge.x,edge.y)));
 if(weight<=0.){return base;}
 let cloud=plate(regionMap,local,span*vec2f(6.,3.)).a;
 return mix(base,saturate((cloud-.156863)*1.187),weight);
}
fn noise(point:vec2f,span:f32)->f32 {
 return textureSampleLevel(noiseMap,periodic,fract(point/256.),clamp(log2(max(1.,span)),0.,8.)).x;
}
fn volumeNoise(point:vec3f)->f32 {
 let i=floor(point);
 let f=smoothstep(vec3f(0.),vec3f(1.),fract(point));
 let p=i.xy+f.xy+vec2f(37.,17.)*i.z;
 return mix(noise(p+.5,1.),noise(p+vec2f(37.5,17.5),1.),f.z);
}
fn turbulence(uv:vec2f,span:vec2f,scale:f32,offset:f32)->f32 {
 let p=uv*scale+offset;
 let size=scale*max(span.x,.52*span.y);
 let warp=textureSampleLevel(noiseMap,periodic,fract(p*vec2f(.0006,.0003)),max(0.,log2(max(1.,size*.154)))).gb;
 let a=p*vec2f(1.,.52)+4.*warp;
 let rotate=mat2x2f(1.63,-1.31,1.31,1.63);
 let b=rotate*a;
 let c=rotate*b;
 let d=rotate*c;
 return .5*noise(a,size)+.25*noise(b,size*2.09)+.14*noise(c,size*4.37)+.075*noise(d,size*9.13)+.035*noise(rotate*d,size*19.08);
}
fn cloudDetail(uv:vec2f,span:vec2f)->f32 {
 let cover=atlas(uv,span);
 if(earth.air.z<.5){
  let q=uv*vec2f(7823.,3947.);
  let size=max(7823.*span.x,3947.*span.y);
  let cell=noise(q,size);
  let tuft=noise(q*4.3+cell*.71,size*4.3);
  let ripple=noise(q*13.9+tuft*1.6,size*13.9);
  return saturate(cover+(.49*cell+.35*tuft+.25*ripple-.53)*(1.-smoothstep(270.,1750.,earth.air.x))*smoothstep(0.,.28,cover));
 }
 let f=turbulence(uv,span,26400.,0.);
 let tuft=turbulence(uv,span,78200.,f*1.6);
 let cell=turbulence(uv,span,8700.,f*1.4);
 let detail=.81*(f-.5)+.69*(tuft-.52)+.63*(cell-.44);
 return saturate(cover+detail*min(1.,.51+2.*cover)*smoothstep(.004,.19,cover)+.17*smoothstep(.64,.81,tuft)*smoothstep(.4,.69,cell));
}
fn jet(phi:f32)->f32 {
 let a=(abs(phi)-.72)*4.3;
 let b=(abs(phi)-1.34)*6.;
 return -9.-5.*cos(phi*13.)+43.*exp(-a*a)-12.*exp(-b*b);
}
fn swirl(uv:vec2f,center:vec2f,axes:vec2f,phase:f32)->vec2f {
 let p=(fract(uv-center+.5)-.5)/axes;
 let r=length(p);
 if(r>=1.08){return uv;}
 let angle=mix(phase,.31*sin(phase)+.076*sin(phase*2.+7.*r),smoothstep(.46,1.03,r));
 let q=mat2x2f(cos(angle),sin(angle),-sin(angle),cos(angle))*p;
 return uv+(q-p)*axes*(1.-smoothstep(.24,1.15,r*r));
}
fn drift(uv:vec2f,age:f32)->vec2f {
 let t=earth.tile.w;
 let phi=3.14159265*(uv.y-.5);
 let u=vec2f(cos(6.2831853*uv.x),sin(6.2831853*uv.x));
 let eddy=textureSampleLevel(noiseMap,periodic,u*.024+vec2f(phi*.093,t*.002),0.).gb-.5;
 let wave=sin(phi*16.+u.y*4.+t*.81);
 let wind=vec2f((jet(phi)+eddy.x*12.)*.002156/max(.22,cos(phi)),(.57*wave+eddy.y)*.019);
 let a=uv-wind*age+vec2f(.00067*cos(t*5.2+phi*14.),.0012*sin(t*4.6+u.x*13.));
 let b=swirl(a,vec2f(.713,.676),vec2f(.046,.068),-t*1.94);
 let c=swirl(b,vec2f(.294,.634),vec2f(.031,.061),-t*2.83);
 return swirl(c,vec2f(.842,.331),vec2f(.041,.065),t*2.22);
}
fn clouds(pc:vec2f,shadow:vec2f,offset:vec2f,span:vec2f,age:f32)->vec3f {
 let uv=drift(pc,age);
 let ahead=.64*atlas(uv+.4*offset,span)+.3*atlas(uv+1.34*offset,span);
 return vec3f(cloudDetail(uv,span),atlas(drift(shadow,age),span),ahead);
}
// Match the secondary jet and its displaced shadow in weather.frag.
fn cirrusPair(top:vec2f,offset:vec2f,span:vec2f,age:f32)->vec2f {
 let phi=3.14159265*(top.y-.5);
 let theta=6.2831853*top.x;
 let wave=sin(21.*phi+3.3*sin(theta)+7.7*cos(theta)+earth.tile.w*3.024);
 let speed=jet(phi);
 let jump=clamp(speed*.16,-1.,1.)*7.+.55*speed;
 let high=top-vec2f((speed+jump)*.002156/max(.24,cos(phi)),.009*wave)*age+vec2f(.0038*wave,.0015);
 return vec2f(atlas(high,span),atlas(high+1.87*offset,span));
}
fn advected(uv:vec2f)->vec3f {
 let f=textureSampleLevel(flowMap,plateSampler,vec2f(fract(uv.x),saturate(uv.y)),0.);
 return (2.*f.xyz-1.)*f.a;
}
fn adjustCloud(cover:f32,tracer:f32)->f32 {
 let edge=smoothstep(.018,.19,cover)*(1.-smoothstep(.76,1.,cover));
 return saturate(cover+.24*tracer*edge);
}
fn sunVisibility(hit:vec3f)->f32 {
 if(earth.moon.w<=0.){return 1.;}
 let point=hit/flatten();
 let axis=normalize(earth.sun.xyz-earth.source.y*point);
 let offset=earth.moon.xyz-point;
 let depth=dot(offset,axis);
 if(depth<=0.){return 1.;}
 let spread=max(.00001,depth*earth.source.x);
 return smoothstep(earth.moon.w-spread,earth.moon.w+spread,length(offset-depth*axis));
}
// Integrate the sunward transmission table along the actual ray. A
// surface seen through hundreds of kilometres of air should converge
// toward the same sky colour as a ray just above the horizon.
fn airLight(ground:vec3f,view:vec3f,path:f32,visibility:f32)->vec3f {
 let h=max(0.,earth.air.x);
 let n=normalize(earth.eye.xyz/flatten());
 let elev=dot(view,n);
 let sunH=dot(n,earth.sun.xyz);
 let day=visibility*smoothstep(-.125,.13,sunH);
 let ca=clamp(dot(view,earth.sun.xyz),-1.,1.);
 let phaseR=.0596831*(1.+ca*ca);
 let phaseM=.0286479/pow(max(.04,1.64-1.6*ca),1.5);
 let rv=6371.+h;
 let bias=clamp(elev*8.,-1.,1.)*.92;
 var through=vec3f(1.);
 var skyLight=vec3f(0.);
 var start=0.;
 for(var i=1;i<=10;i++){
  let u=f32(i)*.1;
  let stop=path*u*(1.-bias*(1.-u));
  let t=.5*(start+stop);
  let ds=stop-start;
  start=stop;
  let r=sqrt(max(1.,rv*rv+t*(2.*rv*elev+t)));
  let alt=max(0.,r-6371.);
  let solar=clamp((rv*sunH+t*ca)/r,-1.,1.);
  let ray=vec3f(.005802,.013558,.0331)*exp(-alt*.125);
  let dust=exp(-min(70.,alt/1.2));
  let ozone=max(0.,1.-abs(alt-25.)/15.);
  let ext=ray+.008396*dust+ozone*vec3f(.000650,.001881,.000085);
  let attenuation=exp(-.5*ds*ext);
  let uv=vec2f(.5+.5*sign(solar)*sqrt(abs(solar)),sqrt(saturate(alt/106.)));
  let trans=textureSampleLevel(solarDepth,plateSampler,(uv*vec2f(383.,95.)+.5)/vec2f(384.,96.),0.).rgb;
  let light=trans*trans*visibility*(phaseR*ray+.003996*phaseM*dust)+vec3f(.009,.013,.024)*day*(ray+.003996*dust);
  through*=attenuation;
  skyLight+=ds*through*light;
  through*=attenuation;
 }
 let glow=vec3f(.00046,.00174,.0023)*exp(-6.*abs(elev))*(1.-day);
 let haze=1.-exp(-skyLight*vec3f(12.6,13.8,15.2))+vec3f(.00021,.00058,.0013)*(1.-through)+glow;
 return sqrt(max(vec3f(0.),haze+ground*ground*through));
}
// Match the launch window's shallow cumulus, aerosol band and clear pad.
fn coastalClouds(under:vec3f,view:vec3f,path:f32,n:vec3f,visibility:f32,jitter:vec4f)->vec3f {
 let h=earth.air.x;
 if(h>=23.){return under;}
 let east=normalize(vec3f(-n.z,1.e-7,n.x));
 let south=cross(east,n);
 let ray=vec3f(dot(view,east),dot(view,south),dot(view,n));
 let light=earth.sun.xyz;
 let sun=vec3f(dot(light,east),dot(light,south),dot(light,n));
 let day=visibility*smoothstep(-.088,.14,sun.z);
 let dusk=1.-smoothstep(.045,.41,sun.z);
 let mist=(vec3f(.83,.88,.938)*day+vec3f(.018,.026,.049))*mix(vec3f(1.),vec3f(1.35,.86,.625),dusk);
 let skyColour=mix(under,mist,.54*exp(-19.*abs(ray.z)-.235*h));
 if(h<1.01){return skyColour;}
 let a=max(0.,(h-4.8)/max(.01,-ray.z));
 let b=min(path,(h-.96)/max(.001,-ray.z));
 if(b<=a){return skyColour;}
 let time=earth.coast.z;
 let wind=vec2f(4.87,-1.23)*time*.001;
 let lengthKm=b-a;
 let steps=select(16,24,earth.air.z>.5)+select(0,6,lengthKm>16.);
 let stride=lengthKm/f32(steps);
 let bias=.54*smoothstep(7.,32.,lengthKm);
 let side=smoothstep(-.2,.7,dot(sun,ray));
 var through=1.;
 var rgb=vec3f(0.);
 for(var i=0;i<steps;i++){
  let q=(f32(i)+.5+.49*jitter[i&3])/f32(steps);
  let t=a+lengthKm*q*(1.+bias*(q-1.));
  let z=h+t*ray.z+t*t*(1.-ray.z*ray.z)*.00007848;
  if(z<1.01||z>4.8){continue;}
  let ground=earth.coast.xy+ray.xy*t;
  let xy=ground-wind-vec2f(.24*z,.084*sin(z*1.6));
  let p=vec3f(xy,z)+vec3f(3.21,6.51,-1.47);
  let coastalArea=volumeNoise(vec3f(p.xy*.108,.17));
  let base=p*.383+vec3f(.23*coastalArea,.46*coastalArea,-time*.001);
  let mass=volumeNoise(base);
  let uv=p*.116+mass*.039;
  let loft=textureSampleLevel(cells,periodic,uv,clamp(stride*.39-.27,0.,1.5)).rg;
  let cushion=.44*coastalArea+.32*mass+.24*loft.x;
  let bottom=1.36+.32*(mass-.5)+.19*(loft.g-.5);
  let lid=bottom+.23+3.01*smoothstep(.42,.78,cushion);
  let rise=smoothstep(bottom-.23,bottom+.24,z);
  let weight=rise*(1.-smoothstep(lid-.46,lid+.19,z))*smoothstep(1.75,4.7,length(ground));
  if(weight<.003||cushion<.354){continue;}
  let wisps=textureSampleLevel(cells,periodic,p.yzx*.46+loft.x*.056+time*.00023,clamp(t*.042-.48,0.,2.8)).rg;
  let body=cushion+.129*(loft.y-.5)+dot(vec2f(.119,.078),wisps-.5);
  let density=weight*smoothstep(.496,.649,body);
  if(density<.001){continue;}
  let high=smoothstep(bottom,lid+.01,z);
  let cover=textureSampleLevel(cells,periodic,uv+sun*.048,.5).rg;
  let nearby=saturate(body*1.4+dot(cover-loft,vec2f(.88,.16))-.34);
  let shadow=saturate(.46+nearby*.81+(volumeNoise(base+sun*.51)-mass)*1.31-.53*high-.18*rise);
  let lit=mix(vec3f(1.055,1.036,.993),vec3f(.394,.488,.614),shadow)*(.86+.25*high+.085*wisps.y);
  let scatter=vec3f(.32,.259,.166)*pow(max(.0001,dot(sun,ray)),8.)*(1.-shadow)*(1.-shadow)+.047*side;
  let tint=(lit+scatter)*mix(vec3f(1.),vec3f(1.28,.764,.567),dusk)*day+vec3f(.018,.025,.048)*(1.-day);
  let cloud=mix(tint,mix(mist,skyColour,.42),1.-exp(-.021*t));
  let opacity=through*(1.-exp(-density*stride*(1.+bias*(2.*q-1.))*2.15));
  rgb+=opacity*cloud;
  through-=opacity;
  if(through<.012){break;}
 }
 return mix(skyColour,skyColour*through+rgb,1.-smoothstep(8.,23.,h));
}
// In the last kilometres keep the same body-fixed cloud coordinates,
// moving wind and sampling offsets as the terrestrial flight view.
fn lowClouds(under:vec3f,view:vec3f,path:f32,visibility:f32,id:vec2u)->vec3f {
 let h=max(0.,earth.air.x);
 if(h>=29.){return under;}
 let n=normalize(earth.eye.xyz/flatten());
 let jitter=textureLoad(offsets,id%textureDimensions(offsets),0)-.5;
 if(earth.coast.w>.5){return coastalClouds(under,view,path,n,visibility,jitter);}
 if(h<.49){return under;}
 let slope=-dot(n,view);
 let first=max(0.,(h-10.)/max(slope,.02));
 var last=min(path,first+min(130.,10./max(slope,.075)));
 if(slope>.035){last=min(last,(h-.4)/slope+1.);}
 if(last<=first){return under;}
 let steps=select(15,25,earth.air.z>.5)+select(0,5,last-first>47.);
 let stepKm=(last-first)/f32(steps);
 let bias=.72*smoothstep(14.,106.,last-first)*(1.-smoothstep(2.,11.,h));
 let here=globe(n);
 let age=earth.tile.w/1.14;
 let a=fract(age+.5)-.5;
 let coverA=plate(weatherMap,drift(here,1.14*a),vec2f(0.)).r;
 let coverB=plate(weatherMap,drift(here,1.14*(fract(age)-.5)),vec2f(0.)).r;
 let flow=advected(here);
 let coverage=adjustCloud(mix(coverA,coverB,smoothstep(.15,.35,abs(a))),flow.x+.24*flow.y);
 let sun=earth.sun.xyz;
 let day=visibility*smoothstep(-.12,.2,dot(n,sun));
 let east=normalize(vec3f(-n.z,.000001,n.x));
 let driftKm=east*jet(asin(clamp(n.y,-1.,1.)))*earth.air.w*.001;
 let center=n*(earth.air.y+h)-driftKm;
 var rgb=vec3f(0.);
 var through=1.;
 for(var i=0;i<steps;i++){
  let shift=fract(jitter[i&3]+f32(i)*.618034)-.5;
  let phase=(f32(i)+.5+mix(.28,.52,smoothstep(.64,3.8,stepKm))*shift)/f32(steps);
  let t=first+(last-first)*phase*(1.+bias*(phase-1.));
  let ds=stepKm*(1.+bias*(2.*phase-1.));
  let z=h+t*(-slope+.5*t*(1.-slope*slope)/6371.);
  if(z<.49||z>10.){continue;}
  var p=(center+t*view)*.16;
  p.y+=.19*sin(earth.air.w*.0014+p.x*.42);
  let cell=volumeNoise(p*.44);
  let mass=volumeNoise(p*1.12+cell*.61);
  let bubble=volumeNoise(p*3.48+mass*1.9+vec3f(.0005,.0015,0.)*earth.air.w);
  let coord=p*.251+vec3f(.047*mass,.024*bubble,.02*cell);
  let plume=textureSampleLevel(cells,periodic,coord,clamp((ds-.92)*.27,0.,1.75)).rg;
  let wisps=textureSampleLevel(cells,periodic,4.*coord.zxy+.061*bubble,clamp(t*.022,0.,3.)).g;
  let nativeWeight=1.-smoothstep(27.,116.,t);
  let level=clamp(log2(max(1.,ds*2.7)),0.,4.);
  let local=1.48*coord+vec3f(.37,.13,.61);
  let tufts=textureSampleLevel(billows,periodic,local,level)-.5;
  let massMix=.398*cell+.21*mass+.098*bubble+dot(plume,vec2f(.169,.085))+.04*wisps;
  let chaos=massMix+nativeWeight*dot(tufts.rgb,vec3f(.148,-.123,.067));
  let lid=2.1+6.*smoothstep(.29,.82,cell)+2.4*(mass-.48)+dot(plume-.5,vec2f(1.17,.83))+nativeWeight*dot(tufts.rb,vec2f(1.12,.39));
  let bottom=.96+(bubble-.45)*.38;
  let layer=smoothstep(bottom,bottom+.72,z)*(1.-smoothstep(lid-1.31,lid+.58,z));
  let density=layer*saturate((chaos-.558+.15*coverage)*7.1);
  if(density<.001){continue;}
  let shadow=textureSampleLevel(cells,periodic,coord+.063*sun,0.).rg;
  let occlusion=1.24*(cell-volumeNoise(p*.44+sun*.174))+1.05*(mass-volumeNoise(p*1.12+cell*.61+sun*.37));
  let shadeBase=saturate(.50+occlusion+.22*(bubble-.5)+.49*(z/max(.49,lid)-.61)+dot(plume-shadow,vec2f(.79,.23))+.14*(wisps-.5));
  let relief=textureSampleLevel(billows,periodic,local+.088*sun,level+.21)-.5;
  let shade=saturate(shadeBase+nativeWeight*(dot(tufts.rg-relief.rg,vec2f(.81,-.39))-.17*relief.a+.09*tufts.b));
  let lit=mix(vec3f(.257,.326,.403),vec3f(1.,.983,.95),shade)*(.86+.262*wisps);
  let cloud=mix(lit,vec3f(.761,.839,.94),1.-exp(-t*.016))*(.052+.99*day);
  let opacity=through*(1.-exp(-density*ds*1.47));
  rgb+=opacity*cloud;
  through-=opacity;
  if(through<.01){break;}
 }
 return mix(under,under*through+rgb,1.-smoothstep(9.,29.,h));
}

fn earthColour(view:vec3f,ray:vec3f,distance:f32,id:vec2u)->vec3f {
 let point=earth.eye.xyz+distance*ray;
 let normal=normalize(point*flatten());
 let glancing=clamp(-dot(normal,view),.045,1.);
 let uv=globe(point);
 let width=distance*max(earth.right.w,earth.up.w)/sqrt(glancing);
 let span=width*vec2f(.15915494/max(.07,length(point.xz)),.31830989);
 let mask=plate(oceanMap,uv,span).rg;
 let detail=regional(uv,span);
 let albedo=mix(plate(landMap,uv,span).rgb,detail.rgb,detail.a);
 let water=smoothstep(.26,.8,mask.r);
 let land=mix(albedo,vec3f(.014,.028,.095),water*(1.-smoothstep(.05,.13,albedo.g))*.83);
 let sea=vec3f(.011,.064,.148)+land*vec3f(.47,.67,.73);
 let terrain=mix(land*vec3f(1.04,1.1,1.14),sea,water);
 let sun=earth.sun.xyz;
 let mu=dot(normal,sun);
 let visibility=sunVisibility(point);
 let day=visibility*smoothstep(-.105,.27,mu);
 let sunlight=mix(vec3f(1.,.48,.21),vec3f(1.,.99,1.),smoothstep(-.10,.26,mu));
 let lights=vec3f(1.,.56,.205)*2.1*pow(max(.0000001,mask.g),.85)*(1.-smoothstep(-.17,.08,mu));
 let path=distance*earth.air.y;
 let h=earth.air.x;
 let above=smoothstep(8.5,27.,h);
 let deck=intersection(ray,.00097);
 var weather=vec3f(0.);
 var cloudSun=mu;
 if(deck>0.){
  let cloudN=normalize(earth.eye.xyz+deck*ray);
  cloudSun=dot(cloudN,sun);
  let pc=globe(cloudN);
  let shadow=globe(point+sun*.00106/max(mu,.14));
  let offset=fract(globe(cloudN+sun*.0035)-pc+.5)-.5;
  let age=earth.tile.w/1.14;
  let a=fract(age+.5)-.5;
  let b=fract(age)-.5;
  let blend=smoothstep(.15,.35,abs(a));
  let cloudSpan=span*deck/distance;
  let ageA=1.14*select(a,b,blend>.5);
  let ageB=1.14*select(b,a,blend>.5);
  weather=clouds(pc,shadow,offset,cloudSpan,ageA);
  let other=min(blend,1.-blend);
  if(other>.001){weather=mix(weather,clouds(pc,shadow,offset,cloudSpan,ageB),other);}
  var thin=vec2f(0.);
  let high=intersection(ray,.00187);
  if(high>0.){
   let top=globe(earth.eye.xyz+high*ray);
   let displacement=fract(shadow-pc+.5)-.5;
   thin=cirrusPair(top,displacement,cloudSpan,ageA);
   if(other>.001){thin=mix(thin,cirrusPair(top,displacement,cloudSpan,ageB),other);}
   weather.x+=.234*smoothstep(.16,.76,thin.x)*(1.-weather.x);
  }
  let relief=1.-smoothstep(27.,152.,width*earth.air.y);
  let air=advected(pc)*relief;
  let shade=advected(shadow)*relief;
  weather.x=adjustCloud(weather.x,air.x+.21*air.y);
  weather.x+=.14*smoothstep(.14,.66,air.z)*smoothstep(.03,.38,thin.x)*(1.-weather.x);
  weather.y=adjustCloud(weather.y,shade.x+.17*shade.y)+.114*adjustCloud(thin.y,shade.z);
 }
 let shade=smoothstep(.03,.67,weather.y);
 let reflection=saturate(dot(normal,(sun-view)/max(.0001,length(sun-view))));
 let glint=.55*exp(-min(70.,104.*(1.-reflection)))+.5*exp(-min(70.,920.*(1.-reflection)));
 let diffuse=terrain*(.63+.59*sqrt(saturate(mu)));
 let specular=sunlight*vec3f(1.,.89,.71)*glint*water*(1.38-glancing);
 let surface=(diffuse+specular)*sunlight*day*(1.-.68*shade)+terrain*.038+lights+vec3f(.008,.015,.029)*(1.-day);
 let bright=saturate(.71+.94*weather.x-weather.z);
 let tint=sunlight*(.52+.70*bright)*(.69+.44*sqrt(saturate(cloudSun)));
 let paint=mix(vec3f(.029,.039,.066),tint,visibility*smoothstep(-.13,.22,cloudSun))+.18*lights;
 let density=1.-exp(-3.85*pow(max(1.e-7,weather.x),1.39));
 let colour=mix(surface,paint,density*above);
 let horizon=1.-glancing;
 let haze=mix(vec3f(.156,.409,.81),vec3f(.39,.73,1.04),smoothstep(.59,.98,horizon));
 let terminator=visibility*smoothstep(-.21,.19,mu);
 let air=mix(vec3f(.011,.026,.057),haze,terminator)+vec3f(.30,.051,.003)*(1.-smoothstep(0.,.16,abs(mu+.052)))*horizon;
 let upper=smoothstep(27.,98.,h);
 var scene=mix(colour,air,(1.-exp(-.108*min(1.,path/20.)/glancing))*upper);
 scene+=vec3f(.15,.26,.34)*pow(max(.0001,horizon),14.)*terminator*upper;
 if(h<98.){
  let skyLight=airLight(scene,view,path,visibility);
  scene=mix(scene,lowClouds(skyLight,view,path,visibility,id),1.-upper);
 }
 return saturate(earth.sun.w*scene);
}
@compute @workgroup_size(8,8)
fn restoreSurface(@builtin(global_invocation_id) id:vec3u) {
 let size=textureDimensions(outputSky);
 if(earth.eye.w<=0.||any(id.xy>=size)){return;}
 let view=viewRay(id.xy,size);
 let ray=view*flatten();
 let distance=intersection(ray,0.);
 if(distance<=0.){return;}
 let rgb=earthColour(view,ray,distance,id.xy);
 textureStore(outputSky,id.xy,vec4f(rgb,1.));
}
