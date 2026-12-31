diagnostic(off, derivative_uniformity);

struct DirectionalLight {
 direction: vec4f,
 color: vec4f,
}
struct HemisphereLight {
 direction: vec4f,
 sky: vec4f,
 ground: vec4f,
}
struct LocalLight {
 position: vec4f,
 color: vec4f,
 direction: vec4f,
 cone: vec4f,
}
struct Scene {
 viewProjection: mat4x4f,
 lightViewProjection: mat4x4f,
 cameraRight: vec4f,
 cameraUp: vec4f,
 camera: vec4f,
 shadow: vec4f,
 probeSun: vec4f,
 probeSky: vec4f,
 probePlanet: vec4f,
 probeGround: vec4f,
 probeBinary: vec4f,
 probeState: vec4f,
 ambient: vec4f,
 directional: array<DirectionalLight,4>,
 hemisphere: array<HemisphereLight,2>,
 local: array<LocalLight,6>,
 counts: vec4f,
 fog: vec4f,
 cloud: vec4f,
 vaultAxis: vec4f,
 vaultUp: vec4f,
 vaultOrigin: vec4f,
}
struct UVTransform {
 u: vec4f,
 v: vec4f,
}
struct Draw {
 model: mat4x4f,
 normal: mat4x4f,
 color: vec4f,
 emissive: vec4f,
 properties: vec4f,
 surface: vec4f,
 modes: vec4f,
 sprite: vec4f,
 coordinates: array<UVTransform,8>,
 effects: vec4f,
}
@group(0) @binding(0) var<uniform> scene: Scene;
@group(0) @binding(1) var shadowDepth: texture_depth_2d;
@group(0) @binding(2) var shadowSampler: sampler_comparison;
@group(1) @binding(0) var<uniform> draw: Draw;
@group(2) @binding(0) var albedoMap: texture_2d<f32>;
@group(2) @binding(1) var albedoSampler: sampler;
@group(2) @binding(2) var normalMap: texture_2d<f32>;
@group(2) @binding(3) var normalSampler: sampler;
@group(2) @binding(4) var roughnessMap: texture_2d<f32>;
@group(2) @binding(5) var roughnessSampler: sampler;
@group(2) @binding(6) var metalnessMap: texture_2d<f32>;
@group(2) @binding(7) var metalnessSampler: sampler;
@group(2) @binding(8) var aoMap: texture_2d<f32>;
@group(2) @binding(9) var aoSampler: sampler;
@group(2) @binding(10) var emissiveMap: texture_2d<f32>;
@group(2) @binding(11) var emissiveSampler: sampler;
@group(2) @binding(12) var alphaMap: texture_2d<f32>;
@group(2) @binding(13) var alphaSampler: sampler;
@group(2) @binding(14) var bumpMap: texture_2d<f32>;
@group(2) @binding(15) var bumpSampler: sampler;
@group(2) @binding(16) var tankNoise: texture_2d<f32>;
@group(2) @binding(17) var tankSampler: sampler;

struct Vertex {
 @location(0) point: vec3f,
 @location(1) normal: vec3f,
 @location(2) uv: vec2f,
 @location(3) color: vec4f,
 @location(9) uv1: vec2f,
}
struct Instance {
 @location(4) column0: vec4f,
 @location(5) column1: vec4f,
 @location(6) column2: vec4f,
 @location(7) column3: vec4f,
 @location(8) color: vec3f,
}
struct Varyings {
 @builtin(position) clip: vec4f,
 @location(0) world: vec3f,
 @location(1) normal: vec3f,
 @location(2) local: vec3f,
 @location(3) uv: vec4f,
 @location(4) color: vec4f,
 @location(5) longitudinal: vec3f,
}
struct ShadowVaryings {
 @builtin(position) clip: vec4f,
 @location(0) uv: vec4f,
 @location(1) colorAlpha: f32,
}

fn unit(v: vec3f) -> vec3f {
 return v * inverseSqrt(max(1e-12,dot(v,v)));
}
fn cameraBack() -> vec3f {
 return cross(scene.cameraRight.xyz,scene.cameraUp.xyz);
}
fn mode(bit: u32) -> bool {
 return (u32(draw.modes.x)&bit)!=0u;
}
fn mapped(index: u32) -> bool {
 return (u32(draw.modes.y)&(1u<<index))!=0u;
}
fn mapUV(index: u32,uv: vec4f) -> vec2f {
 let transform=draw.coordinates[index];
 let coords=vec3f(select(uv.xy,uv.zw,transform.u.w==1.),1.);
 return vec2f(dot(coords,transform.u.xyz),dot(coords,transform.v.xyz));
}
fn vertex(point: vec3f,normal: vec3f,input: Vertex,color: vec3f,axis: vec3f) -> Varyings {
 let world=draw.model*vec4f(point,1.);
 let tint=select(vec4f(1.),input.color,mode(2u));
 return Varyings(scene.viewProjection*world,world.xyz,unit((draw.normal*vec4f(normal,0.)).xyz),
  input.point,vec4f(input.uv,input.uv1),tint*vec4f(color,1.),unit((draw.normal*vec4f(axis,0.)).xyz));
}
@vertex fn meshVertex(input: Vertex) -> Varyings {
 return vertex(input.point,input.normal,input,vec3f(1.),vec3f(0.,0.,1.));
}
@vertex fn instanceVertex(input: Vertex,inst: Instance) -> Varyings {
 let transform=mat4x4f(inst.column0,inst.column1,inst.column2,inst.column3);
 let a=inst.column0.xyz;
 let b=inst.column1.xyz;
 let c=inst.column2.xyz;
 let cofactor=mat3x3f(cross(b,c),cross(c,a),cross(a,b));
 let normal=cofactor*input.normal*select(-1.,1.,dot(a,cofactor[0])>=0.);
 return vertex((transform*vec4f(input.point,1.)).xyz,normal,input,inst.color,cofactor[2]);
}
@vertex fn spriteVertex(input: Vertex) -> Varyings {
 let center=draw.model[3];
 var size=vec2f(length(draw.model[0].xyz),length(draw.model[1].xyz));
 if(draw.sprite.w==0. && scene.cameraUp.w>0.) {
  size*=max(0.,(scene.viewProjection*center).w);
 }
 let point=(input.point.xy-draw.sprite.xy+vec2f(.5))*size;
 let cosT=cos(draw.sprite.z);
 let sinT=sin(draw.sprite.z);
 let xy=mat2x2f(vec2f(cosT,sinT),vec2f(-sinT,cosT))*point;
 let world=center.xyz+scene.cameraRight.xyz*xy.x+scene.cameraUp.xyz*xy.y;
 let normal=cross(scene.cameraRight.xyz,scene.cameraUp.xyz);
 return Varyings(scene.viewProjection*vec4f(world,1.),world,normal,input.point,
  vec4f(input.uv,input.uv1),vec4f(1.),normal);
}
@vertex fn shadowVertex(input: Vertex) -> ShadowVaryings {
 let clip=scene.lightViewProjection*draw.model*vec4f(input.point,1.);
 return ShadowVaryings(clip,vec4f(input.uv,input.uv1),select(1.,input.color.a,mode(2u)));
}
@vertex fn shadowInstanceVertex(input: Vertex,inst: Instance) -> ShadowVaryings {
 let transform=mat4x4f(inst.column0,inst.column1,inst.column2,inst.column3);
 let clip=scene.lightViewProjection*draw.model*transform*vec4f(input.point,1.);
 return ShadowVaryings(clip,vec4f(input.uv,input.uv1),select(1.,input.color.a,mode(2u)));
}
@fragment fn shadowFragment(input: ShadowVaryings) {
 if(draw.properties.z<=0.) { return; }
 var alpha=draw.color.a*input.colorAlpha;
 if(mapped(0u)) { alpha*=textureSample(albedoMap,albedoSampler,mapUV(0u,input.uv)).a; }
 if(mapped(6u)) { alpha*=textureSample(alphaMap,alphaSampler,mapUV(6u,input.uv)).g; }
 if(alpha<draw.properties.z) { discard; }
}

fn baseColor(input: Varyings) -> vec4f {
 var base=draw.color*input.color;
 if(mapped(0u)) { base*=textureSample(albedoMap,albedoSampler,mapUV(0u,input.uv)); }
 if(mapped(6u)) { base.a*=textureSample(alphaMap,alphaSampler,mapUV(6u,input.uv)).g; }
 if(base.a<draw.properties.z) { discard; }
 if(mode(32u)) { base.a=1.; }
 return base;
}
fn outputColor(rgb: vec3f,alpha: f32,world: vec3f,display: bool) -> vec4f {
 var positive=max(vec3f(0.),rgb);
 if(scene.fog.w>0. && mode(256u)) {
  let depth=max(0.,dot(scene.camera.xyz-world,cameraBack()));
  let optical=scene.fog.w*depth;
  positive=mix(positive,scene.fog.xyz,1.-exp(-optical*optical));
 }
 // A scene inside an aperture is composited into the display-space sky.
 // The normal linear hull continues through the full film pass.
 if(mode(1024u)){
  let s=positive*1.65;
  positive=saturate(s*(s+.02458)/(s*(.98373*s+.43295)+.23808));
 }
 if(display || mode(1024u)) {
  positive=select(1.055*pow(positive,vec3f(1./2.4))-.055,12.92*positive,positive<=vec3f(.0031308));
 }
 return vec4f(select(positive,positive*alpha,mode(8u)),alpha);
}
@fragment fn basicFragment(input: Varyings) -> @location(0) vec4f {
 let base=baseColor(input);
 return outputColor(base.rgb,base.a,input.world,false);
}
// Panels with an unorm canvas bypass the flight film pass. Transfer the
// stock material's linear color before blending it with display-space art.
@fragment fn basicDisplayFragment(input: Varyings) -> @location(0) vec4f {
 let base=baseColor(input);
 return outputColor(base.rgb,base.a,input.world,true);
}

fn surfaceNormal(input: Varyings,front: bool) -> vec3f {
 let dx=dpdx(input.world);
 let dy=-dpdy(input.world);
 let face=select(-1.,1.,front);
 // WebGPU fragment Y increases toward the bottom of the framebuffer.
 let geometric=unit(cross(dx,dy));
 var n=unit(input.normal)*face;
 if(mode(16u)||dot(n,n)<.5) { n=geometric; }
 if(mapped(1u)) {
  let uv=mapUV(1u,input.uv);
  var mapN=textureSample(normalMap,normalSampler,uv).xyz*2.-1.;
  if(mode(128u)) {
   n=unit((draw.normal*vec4f(mapN,0.)).xyz)*face;
  }else{
   let du=dpdx(uv);
   let dv=-dpdy(uv);
   let r1=cross(dy,n);
   let r2=cross(n,dx);
   let tangent=r1*du.x+r2*dv.x;
   let bitangent=r1*du.y+r2*dv.y;
   let scale=inverseSqrt(max(1e-10,max(dot(tangent,tangent),dot(bitangent,bitangent))));
   mapN=vec3f(mapN.xy*draw.surface.xy,mapN.z);
   n=unit((tangent*mapN.x+bitangent*mapN.y)*scale+n*mapN.z);
  }
 }else if(mapped(7u)&&draw.effects.z!=0.) {
  let uv=mapUV(7u,input.uv);
  let h=textureSample(bumpMap,bumpSampler,uv).r;
  let hx=textureSample(bumpMap,bumpSampler,uv+dpdx(uv)).r-h;
  let hy=textureSample(bumpMap,bumpSampler,uv-dpdy(uv)).r-h;
  let r1=cross(dy,n);
  let r2=cross(n,dx);
  let determinant=dot(dx,r1)*face;
  let gradient=sign(determinant)*(r1*hx+r2*hy)*draw.effects.z;
  if(abs(determinant)>1e-10) { n=unit(n-gradient/abs(determinant)); }
 }
 return n;
}

fn periodic(x: f32,period: f32) -> f32 { return x-period*floor(x/period); }
fn carrierEmission(station: vec3f,color: vec3f) -> vec3f {
 let bay=vec3f(abs(station.x)-213.,station.yz);
 if(any(bay<vec3f(-34.6,-17.1,-433.))||any(bay>=vec3f(53.,10.1,472.))) { return vec3f(0.); }
 let passage=max(abs(periodic(bay.z+379.,26.)-13.)-8.,0.);
 let lamp=max(abs(periodic(bay.z+411.25,20.5)-10.25)-6.9,0.);
 let amber=vec3f(bay.x+34.,bay.y-3.,passage*2.);
 let white=vec3f(abs(bay.x)-15.,bay.y-8.86,lamp*3.);
 let blue=vec3f(abs(bay.x)-22.,bay.y+16.45,lamp*3.);
 var ports=min(min(abs(bay.z+277.)-42.,abs(bay.z-282.)-44.),min(abs(bay.z+126.)-49.,abs(bay.z-127.)-49.));
 if(station.x>0.) { ports=min(ports,abs(bay.z)-20.); }
 let mouth=vec3f(bay.x-48.,min(abs(bay.y-5.6),abs(bay.y+14.5)),max(ports,0.));
 let spill=vec3f(.06,.12,.19)+vec3f(3.2,1.36,.41)/(1.+dot(amber,amber)*.041)
  +vec3f(.91,1.65,2.4)/(1.+dot(white,white)*.0076)+vec3f(.12,.49,1.61)/(1.+dot(blue,blue)*.057)
  +vec3f(.69,1.44,2.56)/(1.+dot(mouth,mouth)*.043);
 return (color+.074)*spill*(1.-smoothstep(49.,53.,abs(bay.x)));
}
fn cabinFinish(at: vec3f,light: vec3f) -> vec3f {
 let corridor=step(5.35,at.z)*(1.-step(17.,at.z));
 var width=1.55;
 if(at.z<5.35) { width=6.14; }
 else if(at.z<17.) { width=1.48; }
 else if(at.z<44.) { width=12.47; }
 let wall=abs(abs(at.x)-width);
 let edge=select(wall,abs(at.y),abs(at.y)>.03);
 let rail=abs(abs(at.x)-width*.85);
 let slot=abs(fract((at.z-5.50)/1.424+.5)-.5);
 let bounce=exp(-rail*4.)*(.60+.40*cos(at.z*2.7));
 return light*(.37+.63*smoothstep(.01,.63,edge))+vec3f(.014,.028,.052)*bounce
  +vec3f(.024,.045,.07)*corridor*exp(-slot*6.)*smoothstep(.08,.38,wall);
}
struct Surface {
 base: vec3f,
 normal: vec3f,
 emissive: vec3f,
 roughness: f32,
 metalness: f32,
 ao: f32,
 reflection: vec3f,
 tangent: vec3f,
 anisotropy: f32,
}

// Filter the fine tooling and material grain below the pixel footprint.
fn finishWave(phase: f32) -> f32 {
 let footprint=fwidth(phase);
 return cos(phase)*(1.-smoothstep(.76,3.8,footprint));
}
fn finishTangent(input: Varyings,n: vec3f) -> vec3f {
 let px=dpdx(input.world);
 let py=dpdy(input.world);
 let tx=dpdx(input.uv.xy);
 let ty=dpdy(input.uv.xy);
 let det=tx.x*ty.y-tx.y*ty.x;
 let alongU=px*ty.y-py*tx.y;
 let axial=input.longitudinal-n*dot(n,input.longitudinal);
 let fallback=select(cross(n,scene.cameraRight.xyz),axial,dot(axial,axial)>.003);
 let tangent=select(fallback,alongU,abs(det)>1e-10);
 return unit(tangent-dot(tangent,n)*n);
}
fn explorerFinish(input: Varyings,source: Surface,detail: u32) -> Surface {
 var s=source;
 let p=input.local;
 let v=select(cameraBack(),unit(scene.camera.xyz-input.world),scene.cameraUp.w>0.);
 let facing=clamp(dot(v,s.normal),0.,1.);
 let edge=(1.-facing)*(1.-facing);
 let waviness=finishWave(dot(p,vec3f(.22,.39,.18))+.57*sin(.61*p.y));
 let flakes=.44*finishWave(dot(p,vec3f(37.1,14.4,28.2)))+
  .34*finishWave(dot(p,vec3f(16.6,42.5,-25.5)))+.22*finishWave(dot(p,vec3f(-34.5,26.6,18.43)));
 if(detail==8u||detail==12u) {
  // Embedded ceramic flakes tint the specular lobe at shallow angles.
  let phase=5.8*facing+.36*waviness;
  let enamel=.5+.5*cos(vec3f(phase)+vec3f(2.2,3.1,4.35));
  let strength=select(.34,.18,detail==12u);
  let conduction=select(vec3f(.79,.90,1.14),vec3f(.85,.96,1.09),detail==12u);
  s.reflection=mix(vec3f(1.),conduction+.28*enamel,strength*(.32+.68*edge));
  let metallicShade=smoothstep(.04,.40,s.base.r+s.base.g+s.base.b);
  s.base*=1.+(.014*waviness+.042*flakes)*metallicShade;
  s.roughness=clamp(s.roughness+.025*waviness+.031*flakes,.15,.68);
  s.tangent=finishTangent(input,s.normal);
  s.anisotropy=select(.18,.12,detail==12u);
 }else if(detail==9u||detail==10u) {
  let tangent=finishTangent(input,s.normal);
  let brush=.59*finishWave(dot(p,vec3f(8.76,35.9,.61)))+
   .41*finishWave(dot(p,vec3f(3.43,-21.6,4.17)));
  let oxide=waviness*waviness*(.73+.27*flakes);
  let warm=detail==10u;
  let patina=select(vec3f(.88,.95,1.04),vec3f(.91,.70,.53),warm);
  s.base*=mix(vec3f(1.),patina,oxide*.24)*(1.+.037*brush+.026*flakes);
  s.reflection=mix(vec3f(1.),select(vec3f(.93,1.02,1.12),vec3f(1.11,.96,.81),warm),.33+.36*edge);
  s.tangent=tangent;
  s.anisotropy=select(.63,.48,warm);
  let across=unit(cross(s.normal,tangent));
  s.normal=unit(s.normal+tangent*(flakes*.013)+across*(brush*.029));
  s.roughness=clamp(s.roughness+.07*brush+.045*oxide,.20,.64);
 }else if(detail==11u) {
  // A blue-violet coating leaves the interior dark and catches a cool rim.
  s.base*=mix(vec3f(1.03,1.08,1.13),vec3f(.78,.97,1.28),edge);
  s.reflection=mix(vec3f(.76,.88,1.10),vec3f(.66,.88,1.46),edge);
  s.roughness=clamp(s.roughness+.017*waviness,.17,.28);
  s.emissive+=vec3f(.006,.013,.024)*(.17+.75*facing);
 }else if(detail==13u) {
  let rib=finishWave(dot(p,vec3f(19.2,3.8,6.43)))*finishWave(dot(p,vec3f(2.42,20.4,14.7)));
  s.base*=1.+.073*rib+.034*waviness;
  s.reflection=vec3f(.84,.91,1.05);
  s.roughness=clamp(s.roughness+.08*rib,.39,.67);
 }
 return s;
}

fn details(input: Varyings,source: Surface) -> Surface {
 var s=source;
 let plate=input.uv.xy;
 let detail=u32(draw.modes.z);
 if(detail==1u) {
  let band=(plate.y-25.87)/1.825;
  let sheet=fract(sin(floor(band)*84.172+7.13)*763.392);
  let join=(fract(band+.5)-.5)*1.825;
  let dy=max(.002,fwidth(plate.y));
  let dx=max(.002,fwidth(plate.x));
  let weld=1.-smoothstep(.012,.036+dy*.45,abs(join));
  let stitch=1.-smoothstep(.004,.016+dx*.5,abs(plate.x-10.4*(sheet-.5)));
  let patina=exp(-19.*abs(join));
  let brush=sin(plate.y*151.+sin(plate.x*2.7))*.023*(1.-smoothstep(.01,.08,dy));
  let ripple=sin(plate.x*3.1+sheet*11.+plate.y*.34)*sin(band*3.14159265);
  s.base*=.875+.185*sheet+brush+.031*ripple;
  s.base*=1.-.41*weld*min(1.,.092/dy)-.32*stitch*min(1.,.053/dx);
  s.base*=mix(vec3f(1.),vec3f(.95,.83,.73),patina);
  let around=cross(input.longitudinal,s.normal);
  let axial=cross(s.normal,around);
  let curl=sin(join*45.)*patina*.099*min(1.,.07/dy);
  let scallop=.022*sin(band*6.2831853)+.016*ripple+.029*(sheet-.5);
  s.normal=unit(s.normal+around*(.009*ripple+.008*sin(plate.x*8.))+axial*(curl+scallop));
  s.roughness=clamp(s.roughness+.115*(sheet-.5)+.095*patina+.062*stitch,.19,.53);
  if(draw.effects.x>0.) {
   let rime=textureSample(tankNoise,tankSampler,plate*vec2f(.0707355,.033));
   let grain=textureSample(tankNoise,tankSampler,plate*vec2f(.565884,.25));
   let speck=dot(grain,vec4f(.17,.28,.22,.33))-.48;
   let mottling=dot(rime,vec4f(.43,.29,.19,.09))-.5;
   let station=plate.y+mottling*.35+.112*speck;
   let upper=draw.effects.x==1.;
   let shipBand=smoothstep(2.84,3.35,station)*(1.-smoothstep(20.3,20.77,station))*step(plate.x,10.);
   let boosterBand=smoothstep(-28.94,-28.61,station)*(1.-smoothstep(30.48,30.77,station))*step(plate.x,29.);
   let oxide=select(boosterBand,shipBand,upper);
   let thickness=draw.effects.y-select(.192,.365,upper)+mottling*.84+.42*speck-.22*patina-.12*stitch;
   let edge=select(.085*(1.-smoothstep(-5.4,-5.27,station)),.08*smoothstep(3.,4.,abs(plate.x)),upper);
   let frost=oxide*smoothstep(.05,.98,thickness-edge)*smoothstep(0.,.26,draw.effects.y);
   let fine=.97-.21*patina-.135*stitch+.196*mottling+.237*speck+.095*(sheet-.5);
   s.base=mix(s.base,vec3f(.701,.756,.791)*fine,frost);
   s.metalness=mix(s.metalness,.015,frost);
   s.roughness=mix(s.roughness,.79+.11*speck,frost);
   if(!upper) {
    let braced=smoothstep(-7.3,-4.8,plate.y)*(1.-smoothstep(31.3,32.1,plate.y));
    let rib=abs(fract(plate.x*4.52707+.5)-.5);
    let seam=(1.-smoothstep(.035,.078+dx,rib))*min(1.,.04/dx);
    s.base*=1.-braced*(1.-frost)*(.091*seam+.04*cos(28.44*plate.x)*min(1.,.09/dx));
    s.base*=mix(vec3f(1.),vec3f(.47,.37,.31),smoothstep(30.8,34.4,plate.y));
   }
  }
 }else if(detail==2u) {
  let q=plate/.303;
  let sz=vec2f(1.,1.7320508);
  let a=(fract(q/sz)-.5)*sz;
  let b=(fract(q/sz+.5)-.5)*sz;
  let c=select(b,a,dot(a,a)<dot(b,b));
  let id=floor((q-c)*vec2f(2.,1.1547005)+.5);
  let ceramic=fract(sin(dot(fract(id/173.)*173.,vec2f(41.193,12.731)))*791.982);
  let w=max(.001,max(fwidth(q.x),fwidth(q.y)));
  let visible=1.-smoothstep(.46,1.35,w);
  let wall=max(abs(c.x),dot(abs(c),vec2f(.5,.8660254)));
  let gap=smoothstep(.467-w*.4,.493+w*.4,wall)*min(1.,.154/w);
  let chamfer=exp(-abs(wall-.437)*65.)*min(1.,.14/w);
  s.base*=1.+visible*(.34*(ceramic-.5)-.88*gap+chamfer*(.32+.44*c.y));
  let nose=exp(-.235*(plate.y+26.));
  var hot=.078+.82*nose+.29*smoothstep(4.7,7.4,abs(plate.x));
  hot+=.083*exp(-.41*abs(plate.x))+.117*smoothstep(22.,26.,plate.y);
  if(plate.x>10.) {
   let leading=max(0.,plate.y-1.6*(plate.x-16.));
   hot=.096+.68*exp(-1.3*leading)+.22*smoothstep(18.5,20.,plate.y);
  }
  s.emissive*=hot*(1.+visible*(1.12*gap+.45*(ceramic-.5)));
 }else if(detail==3u) {
  let d=plate.y;
  let ribs=sin(plate.x*603.18579)*min(1.,.008/max(.0001,fwidth(plate.x)));
  let seam=pow(max(0.,cos(d*37.6991)),17.);
  s.base*=mix(vec3f(.073,.056,.043),vec3f(.88,.96,1.12),smoothstep(.04,1.,d));
  s.base*=1.+ribs*.19-.25*seam;
  s.emissive*=(1.-d)*(1.-d)+.07;
 }else if(detail==4u) {
  s.emissive+=carrierEmission(input.local,s.base);
 }else if(detail==6u) {
  // The staggered rows match the ceramic sheet map. The larger sheets
  // have variable surface polish and a second set of recessed fasteners.
  let grid=plate*4.;
  let fw=max(vec2f(.0004),fwidth(grid));
  let p=vec2f(grid.x+.5*fract(floor(grid.y)*.5)*2.,grid.y);
  let tile=floor(p);
  let local=fract(p)-.5;
  let hash=fract(vec3f(tile.x,tile.y,tile.x)*vec3f(.1031,.1030,.0973));
  let seed=hash+dot(hash,hash.yzx+33.33);
  let selectPanel=fract((seed.x+seed.y)*seed.z);
  let wear=selectPanel-.5;
  let ridge=.5-abs(local);
  let broad=min(1.,.51/max(fw.x,fw.y));
  let edge=(1.-smoothstep(vec2f(.008),.041+.42*fw,ridge))*min(vec2f(1.),.18/fw);
  let join=max(edge.x,edge.y);
  let panel=abs(local+vec2f(.04,.016))-vec2f(.279,.196);
  let seam=abs(max(panel.x,panel.y));
  let density=max(fw.x,fw.y);
  let service=select(0.,(1.-smoothstep(.004,.024+.36*density,seam))*min(1.,.12/density),selectPanel>.71);
  let groove=clamp(.65*join+.67*service,0.,.9);
  let channels=cos(31.4159*grid.x)*min(1.,.043/fw.x);
  let face=cos(6.28318*local.x)*cos(6.28318*local.y);
  s.base*=1.+broad*(.261*wear-.043*channels-.053*face-groove);
  s.roughness=clamp(s.roughness+.18*wear+.17*groove-.051*face*broad,.19,.68);
  s.ao=1.-groove*.67;
  // Taper minute relief at grazing angles to prevent camera-pan sparkle.
  let side=unit(cross(s.normal,input.longitudinal));
  let axial=cross(side,s.normal);
  let bevel=sign(local)*edge;
  let arc=sin(local*6.28318);
  let relief=(broad*.019)*arc+.083*bevel;
  s.normal=unit(s.normal+side*relief.x+axial*relief.y);
 }else if(detail==7u) {
  // Angle-dependent, thin-film colours on the laminated vessel. Local
  // coordinates keep the growth bands attached as the sail spars unfold.
  let alt=abs(input.local.x)*.066+input.local.z*.037;
  let view=unit(scene.camera.xyz-input.world);
  let incidence=abs(dot(view,s.normal));
  let crest=sin(alt*2.7+.61*sin(.171*input.local.z));
  let phase=incidence*8.6+.81*crest+3.24;
  let film=.5+.5*cos(vec3f(phase)+vec3f(0.,3.91,1.63));
  let band=abs(fract(alt*1.7+.5)-.5);
  let fw=max(.0004,fwidth(alt*1.7));
  let seam=(1.-smoothstep(.007,.032+fw*.43,band))*min(1.,.18/fw);
  let wing=smoothstep(18.,50.,abs(input.local.x));
  s.base*=mix(vec3f(1.),.66+.77*film,.28+.52*wing)*(1.-.53*seam);
  s.roughness=clamp(s.roughness+.033*crest+.19*seam,.22,.71);
  let fresnel=pow(1.-clamp(incidence,0.,1.),2.);
  s.emissive+=mix(vec3f(.011,.005,.014),vec3f(.1,.045,.163),wing)
   *(.43+film+1.4*seam)*(.18+.82*fresnel);
 }else if(detail>=8u&&detail<=13u) {
  s=explorerFinish(input,s,detail);
 }
 return s;
}

const pi=3.14159265359;
fn fresnel(f0: vec3f,cosine: f32) -> vec3f {
 return f0+(1.-f0)*pow(1.-clamp(cosine,0.,1.),5.);
}
fn specular(ndl: f32,ndv: f32,ndh: f32,vdh: f32,roughness: f32,f0: vec3f) -> vec3f {
 let alpha=roughness*roughness;
 let a2=alpha*alpha;
 let d=ndh*ndh*(a2-1.)+1.;
 let distribution=a2/max(1e-7,pi*d*d);
 let gv=ndl*sqrt(ndv*ndv*(1.-a2)+a2);
 let gl=ndv*sqrt(ndl*ndl*(1.-a2)+a2);
 return distribution*(.5/max(1e-6,gv+gl))*fresnel(f0,vdh);
}
fn brushedSpecular(s: Surface,v: vec3f,l: vec3f,h: vec3f,ndl: f32,ndv: f32,ndh: f32,vdh: f32,f0: vec3f) -> vec3f {
 let tangent=unit(s.tangent-s.normal*dot(s.normal,s.tangent));
 let across=cross(s.normal,tangent);
 let alpha=s.roughness*s.roughness;
 let aspect=sqrt(1.-.85*s.anisotropy);
 let widths=vec2f(alpha*aspect,alpha/aspect);
 let coords=vec3f(dot(tangent,h)/widths.x,dot(across,h)/widths.y,ndh);
 let d=dot(coords,coords);
 let distribution=1./max(1e-7,pi*widths.x*widths.y*d*d);
 let gv=ndl*length(vec3f(dot(tangent,v)*widths.x,dot(across,v)*widths.y,ndv));
 let gl=ndv*length(vec3f(dot(tangent,l)*widths.x,dot(across,l)*widths.y,ndl));
 return distribution*(.5/max(1e-6,gv+gl))*fresnel(f0,vdh);
}
fn brdf(s: Surface,v: vec3f,l: vec3f,irradiance: vec3f) -> vec3f {
 let ndl=max(0.,dot(s.normal,l));
 let ndv=max(1e-4,dot(s.normal,v));
 let h=unit(l+v);
 let ndh=max(0.,dot(s.normal,h));
 let vdh=max(0.,dot(v,h));
 let f0=mix(vec3f(.04),s.base,s.metalness)*s.reflection;
 let diffuse=s.base*((1.-s.metalness)/pi);
 var gloss: vec3f;
 if(s.anisotropy>.01&&dot(s.tangent,s.tangent)>.1) {
  gloss=brushedSpecular(s,v,l,h,ndl,ndv,ndh,vdh,f0);
 }else {
  gloss=specular(ndl,ndv,ndh,vdh,s.roughness,f0);
 }
 let direct=diffuse+gloss;
 if(draw.surface.w<=0.) { return ndl*irradiance*direct; }
 let coat=specular(ndl,ndv,ndh,vdh,max(.0525,draw.modes.w),vec3f(.04))*draw.surface.w;
 return ndl*irradiance*(direct*(1.-draw.surface.w*fresnel(vec3f(.04),ndv))+coat);
}
fn shadowAt(world: vec3f,n: vec3f) -> f32 {
 if(scene.shadow.w==0. || !mode(4u)) { return 1.; }
 let clip=scene.lightViewProjection*vec4f(world+n*scene.shadow.y,1.);
 let projected=clip.xyz/max(1e-6,clip.w);
 let uv=projected.xy*vec2f(.5,-.5)+.5;
 if(clip.w<=0.||projected.z<=0.||projected.z>=1.||any(uv<vec2f(0.))||any(uv>vec2f(1.))) { return 1.; }
 let depth=projected.z+scene.shadow.x;
 let texel=max(.5,scene.shadow.z)/vec2f(textureDimensions(shadowDepth));
 var light=0.;
 for(var y=-1;y<=1;y+=1) {
  for(var x=-1;x<=1;x+=1) {
   let offset=vec2f(f32(x),f32(y))*texel;
   light+=textureSampleCompareLevel(shadowDepth,shadowSampler,uv+offset,depth);
  }
 }
 return light/9.;
}
fn attenuation(distance: f32,limit: f32,decay: f32) -> f32 {
 let loss=1./max(.01,pow(distance,decay));
 if(limit<=0.) { return loss; }
 let q=distance/limit;
 let factor=max(0.,1.-q*q*q*q);
 return loss*factor*factor;
}

// Analytic convolution of the projected stellar disk and central bulge.
// This is evaluated in world space even for surfaces outside the camera.
// A broader lobe spreads flux rather than brightening a rough panel.
fn deepLight(ray: vec3f,blur: f32) -> vec3f {
 let center=scene.probePlanet.xyz;
 let delta=ray-center;
 let minor=scene.probeGround.xyz;
 let r=max(.00001,scene.probePlanet.w);
 let b=r*scene.probeSky.w;
 let dx2=max(0.,dot(delta,delta)-dot(delta,minor)*dot(delta,minor));
 let y=dot(delta,minor);
 let spread=.004+blur*.72;
 let lobe=spread*spread;
 let axes=vec2f(r*r,b*b)*.325+vec2f(lobe);
 let light=exp(-dx2/axes.x-y*y/axes.y)*(.325*r*b)*inverseSqrt(axes.x*axes.y);
 let core=r*r*.024;
 let peak=exp(-dot(delta,delta)/(core+lobe))*core/(core+lobe);
 var incoming=vec3f(.009,.014,.032)+scene.probeSky.xyz*(light*2.7)+vec3f(1.,.729,.437)*(peak*8.6);
 // Local reflection of the illuminated annulus. Project the reflection ray
 // onto its plane, using an angular footprint at grazing incidence.
 if(scene.probeState.y==3.) {
  let axis=scene.probeSun.xyz;
  let p=scene.probeBinary.xyz;
  let cosine=dot(ray,axis);
  let forward=-dot(p,axis)*sign(cosine);
  let distance=forward/max(.0001,abs(cosine));
  if(distance>0. && abs(cosine)>.0001){
   let hit=p+distance*ray;
   let radius=length(hit);
   let sigma=.109+spread*distance/max(.23,abs(cosine));
   let ring=(radius-.834)/sigma;
   let hub=radius/(sigma+.061);
   let transfer=.109/sigma;
   let lightBand=mix(vec3f(1.,.73,.42),vec3f(.22,1.,1.43),scene.probeBinary.w);
   incoming+=transfer*(lightBand*3.1*exp(-ring*ring)+vec3f(.74,1.3,1.41)*3.6*exp(-hub*hub)*transfer);
  }
 }
 return incoming;
}

// Reflect the inside of the liner on the travelling ship. Intersect a
// finite unit cylinder in the shared bore frame. The ribs stay in place
// during rolls and during the change of orbital reference at its centre.
fn vaultLight(ray: vec3f,roughness: f32) -> vec3f {
 let axis=scene.vaultAxis.xyz;
 let up=scene.vaultUp.xyz;
 let origin=scene.vaultOrigin.xyz;
 let r=vec3f(dot(ray,cross(up,axis)),dot(ray,up),dot(ray,axis));
 let a=max(.00001,dot(r.xy,r.xy));
 let b=dot(origin.xy,r.xy);
 let t=(sqrt(max(0.,b*b+a*(1.-dot(origin.xy,origin.xy))))-b)/a;
 let p=origin+t*r;
 let blur=roughness*roughness;
 let z=abs(p.z);
 let wall=1.-smoothstep(2.72-.4*blur,2.85+.5*blur,z);
 let day=vec3f(.041,.062,.105);
 if(wall<.001){return day;}
 let collar=min(abs(z-.91),min(abs(z-1.49),abs(z-2.16)));
 let width=.026+.49*blur;
 let glow=exp(-collar*collar/(width*width))*.097/width;
 let sky=smoothstep(-.8,.78,p.y);
 let metal=mix(vec3f(.094,.057,.032),vec3f(.061,.098,.16),sky);
 // Twelve longitudinal guide lanes. Evaluate cos(12*angle) without
 // branch cuts where the azimuth wraps, then convolve each highlight.
 let doubleAngle=p.x*p.x-p.y*p.y;
 let six=doubleAngle*(4.*doubleAngle*doubleAngle-3.);
 let laneWidth=.032+.89*blur;
 let lane=exp(-2.*six*six/laneWidth)*.135/laneWidth;
 let pulse=.5+.5*cos(p.z*7.2454+scene.vaultUp.w);
 let warm=vec3f(1.,.51,.18)*lane*(.41+.6*pulse*pulse);
 return mix(day,metal+warm+vec3f(1.34,.99,.63)*glow,wall);
}
fn probe(ray: vec3f,roughness: f32) -> vec3f {
 if(scene.vaultAxis.w>=1.){return vaultLight(ray,roughness);}
 if(scene.probeState.y>1.5) { return deepLight(ray,roughness*roughness); }
 if(scene.probeState.y==0.) {
  // The hangar and other standalone stages share a broad overhead panel.
  let top=smoothstep(-.4,.43,ray.y);
  let strip=exp(-abs(ray.y-.36)/(max(.05,roughness*.44)));
  return mix(vec3f(.043,.058,.084),vec3f(.31,.38,.48),top)+strip*vec3f(.34,.37,.45);
 }
 let blur=roughness*roughness;
 let up=scene.probePlanet.xyz;
 let height=dot(ray,up);
 let angle=max(.008,scene.probeSun.w);
 let eclipse=scene.probeState.x;
 let jovian=scene.probeState.zw;
 let sun=scene.probeSun.xyz;
 let radius=scene.probePlanet.w;
 let rim=sqrt(max(0.,1.-radius*radius));
 let horizon=exp(-abs(height+rim)/(max(.076,blur*.55)));
 let day=smoothstep(-.2,.25,dot(up,sun));
 let skyDensity=scene.probeSky.w*(.08+.87*eclipse*(.08+.92*day));
 var radiance=vec3f(.012,.019,.032)+scene.probeSky.xyz*skyDensity*(.54+.77*horizon);
 let coverage=(1.-smoothstep(-.009-blur*.55,.009+blur*.55,height+rim))*smoothstep(.003,.018,radius);
 if(coverage>0.) {
  let depth=-height-sqrt(max(0.,height*height+radius*radius-1.));
  let planetN=unit(up+ray*depth);
  let lighting=max(0.,dot(planetN,sun));
  let limb=smoothstep(.35,1.,1.+dot(ray,planetN));
  var ground=scene.probeGround.xyz*(.036+1.6*lighting*eclipse);
  if(scene.probeGround.w==2.) {
   let cloud=.32+.16*sin(planetN.x*11.+planetN.y*8.)*cos(planetN.z*8.3-planetN.x*3.);
   let earth=mix(scene.probeGround.xyz,vec3f(.51,.63,.77),cloud);
   ground=mix(earth*(.032+1.38*lighting*eclipse),scene.probeSky.xyz*(.08+.94*lighting),limb*.62);
  }else if(scene.probeGround.w==1.) {
   let streak=.87+.13*cos(planetN.y*31.+sin(planetN.x*11.)*1.7);
   ground=mix(ground*streak,scene.probeGround.xyz*(.12+.42*eclipse),scene.probeSky.w);
  }else if(scene.probeGround.w==3.) {
   ground=scene.probeGround.xyz*(3.+2.*max(0.,-dot(ray,planetN)));
  }
  if(jovian.x>0.) {
   let heat=max(0.,jovian.x-1.);
   let tinting=mix(vec3f(1.,.128,.036),vec3f(1.,.616,.287),heat);
   ground=mix(ground,vec3f(.014,.009,.009),min(1.,jovian.x));
   ground=mix(ground,tinting*(3.+max(0.,-dot(ray,planetN))*2.),heat*heat);
  }else if(jovian.y>0.) {
   let fill=max(0.,dot(planetN,scene.probeBinary.xyz))*scene.probeBinary.w;
   ground+=scene.probeGround.xyz*vec3f(1.,.616,.287)*(.52*fill);
  }
  radiance=mix(radiance,ground,coverage);
 }
 // Convolve compact sources with the reflection lobe at the current roughness.
 let width=angle+.045+blur*.79;
 let separation=length(ray-sun);
 let disk=1.-smoothstep(.45*width,1.4*width,separation);
 let intensity=3.5*(angle+.022)/(width+.035);
 let key=scene.directional[0].color.rgb;
 let peak=max(key.r,max(key.g,key.b));
 let sunTint=mix(vec3f(1.,.91,.79),key/max(.001,peak),.7*smoothstep(.015,.2,peak));
 radiance+=sunTint*eclipse*(intensity*disk+.075*exp(-separation*5.));
 if(scene.probeBinary.w>0.&&jovian.x==0.) {
  let spread=.041+blur*.47;
  let separation2=max(0.,length(ray-scene.probeBinary.xyz)-jovian.y)/spread;
  let visible=select(1.,1.-coverage,jovian.y>0.);
  radiance+=vec3f(.87,.64,.44)*exp(-separation2*separation2)*scene.probeBinary.w*(.11+.045/spread)*visible;
 }
 if(scene.vaultAxis.w>0.){
  radiance=mix(radiance,vaultLight(ray,roughness),scene.vaultAxis.w);
 }
 return radiance;
}
fn environmentBRDF(f0: vec3f,roughness: f32,ndv: f32) -> vec3f {
 // Split-sum fit for the integrated GGX distribution and visibility.
 let r=roughness*vec4f(-1.,-.0275,-.572,.022)+vec4f(1.,.0425,1.04,-.04);
 let a004=min(r.x*r.x,exp2(-9.28*ndv))*r.x+r.y;
 let ab=vec2f(-1.04,1.04)*a004+r.zw;
 return max(vec3f(0.),f0*ab.x+ab.y);
}
fn imageBased(s: Surface,v: vec3f) -> vec3f {
 let strength=scene.camera.w*draw.surface.z;
 if(strength<=0.) { return vec3f(0.); }
 let r=unit(mix(reflect(-v,s.normal),s.normal,s.roughness*s.roughness*.7));
 let ndv=clamp(dot(s.normal,v),0.,1.);
 let f0=mix(vec3f(.04),s.base,s.metalness)*s.reflection;
 let indirect=probe(r,s.roughness)*environmentBRDF(f0,s.roughness,ndv);
 let diffuse=probe(s.normal,1.)*(s.base*(1.-s.metalness))*.46;
 let aoSpec=clamp(pow(ndv+s.ao,exp2(-16.*s.roughness-1.))-1.+s.ao,0.,1.);
 return (diffuse*s.ao+indirect*aoSpec)*strength;
}
fn cloudBounce(world: vec3f,normal: vec3f) -> vec3f {
 // The same angular response and foreground extinction used by the GLSL
 // shell finish, expressed here in world space with the planetary zenith.
 let toEye=scene.camera.xyz-world;
 let grazing=1.-clamp(abs(dot(normal,unit(toEye))),0.,1.);
 let hemi=clamp(.53+.47*dot(normal,scene.probePlanet.xyz),0.,1.);
 let fresnel=.026+.51*grazing*grazing*grazing;
 let mist=min(.014,.00017*length(toEye));
 return scene.cloud.rgb*((.16+.84*hemi)*fresnel+mist)+vec3f(.21,.036,.004)*scene.cloud.w;
}
@fragment fn meshFragment(input: Varyings,@builtin(front_facing) front: bool) -> @location(0) vec4f {
 let base=baseColor(input);
 if(!mode(1u)) { return outputColor(base.rgb,base.a,input.world,false); }
 var surface=Surface(base.rgb,surfaceNormal(input,front),draw.emissive.xyz*draw.emissive.w,
  draw.properties.x,draw.properties.y,1.,vec3f(1.),vec3f(0.),0.);
 if(mapped(2u)) { surface.roughness*=textureSample(roughnessMap,roughnessSampler,mapUV(2u,input.uv)).g; }
 if(mapped(3u)) { surface.metalness*=textureSample(metalnessMap,metalnessSampler,mapUV(3u,input.uv)).b; }
 if(mapped(4u)) { surface.ao=clamp(mix(1.,textureSample(aoMap,aoSampler,mapUV(4u,input.uv)).r,draw.properties.w),0.,1.); }
 if(mapped(5u)) { surface.emissive*=textureSample(emissiveMap,emissiveSampler,mapUV(5u,input.uv)).rgb; }
 if(draw.modes.z>0.) { surface=details(input,surface); }
 let variation=max(abs(dpdx(input.normal)),abs(dpdy(input.normal)));
 surface.roughness=clamp(max(surface.roughness,.0525)+max(variation.x,max(variation.y,variation.z)),.0525,1.);
 surface.metalness=clamp(surface.metalness,0.,1.);
 let view=select(cameraBack(),unit(scene.camera.xyz-input.world),scene.cameraUp.w>0.);
 var light=surface.emissive+imageBased(surface,view);
 var ambient=scene.ambient.xyz;
 for(var i=0u;i<u32(scene.counts.y);i+=1u) {
  let hemi=scene.hemisphere[i];
  let amount=dot(surface.normal,hemi.direction.xyz)*.5+.5;
  ambient+=mix(hemi.ground.rgb,hemi.sky.rgb,amount);
 }
 light+=ambient*surface.base*(surface.ao*(1.-surface.metalness)/pi);
 for(var i=0u;i<u32(scene.counts.x);i+=1u) {
  let source=scene.directional[i];
  var exposure=1.;
  if(source.direction.w>.5) { exposure=shadowAt(input.world,surface.normal); }
  light+=brdf(surface,view,source.direction.xyz,exposure*source.color.rgb);
 }
 for(var i=0u;i<u32(scene.counts.z);i+=1u) {
  let source=scene.local[i];
  let offset=source.position.xyz-input.world;
  let distance=max(1e-5,length(offset));
  let direction=offset/distance;
  var exposure=attenuation(distance,source.position.w,source.color.w);
  if(source.direction.w>=-1.) {
   let theta=dot(direction,source.direction.xyz);
   let cone=clamp((theta-source.direction.w)/max(.00001,source.cone.x-source.direction.w),0.,1.);
   exposure*=cone*cone*(3.-2.*cone);
  }
  light+=brdf(surface,view,direction,exposure*source.color.rgb);
 }
 if(draw.modes.z==5.) { light=cabinFinish(input.local,light); }
 if(mode(512u)&&scene.cloud.r>.00001) { light+=cloudBounce(input.world,surface.normal); }
 return outputColor(light,base.a,input.world,false);
}
