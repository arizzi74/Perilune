// The sky is calibrated in display RGB with a little extra headroom for
// point emitters. Hull and terrain are linear, premultiplied by coverage.
// Retain both in 16-bit float until the final exposure and transfer.
struct Lens {
 interval: f32, compensation: f32, metering: f32, scatter: f32,
 levels: f32, msaa: f32, volume: f32, refine: f32,
 outputSize: vec2f,
 grade: f32, thermalTime: f32,
}
@group(0) @binding(0) var sky: texture_2d<f32>;
@group(0) @binding(1) var local: texture_2d<f32>;
@group(0) @binding(2) var linearFilter: sampler;
@group(0) @binding(3) var destination: texture_storage_2d<rgba16float, write>;
@group(0) @binding(4) var pyramid: texture_2d<f32>;
@group(0) @binding(5) var<uniform> lens: Lens;
@group(0) @binding(6) var<storage,read_write> memory: vec4f;
@group(0) @binding(7) var<uniform> pupil: vec4f;

// Only used for a large exported photograph. Composite linear light and
// coverage together before lens effects, tone mapping and display transfer.
override shutterWeight: f32 = 1.;
@fragment
fn accumulate(@builtin(position) p:vec4f)->@location(0) vec4f {
 return textureLoad(local,vec2i(p.xy),0)*shutterWeight;
}

// A failed sample outside the planet must never poison the exposure history.
fn cleanSky(raw:vec3f)->vec3f {
 let exponent=bitcast<vec3u>(raw)&vec3u(0x7f800000u);
 return select(vec3f(0.),raw,all(exponent!=vec3u(0x7f800000u)));
}

fn measure(p:vec2f) -> vec4f {
 let craft=textureSampleLevel(local,linearFilter,p,0.);
 let space=clamp(cleanSky(textureSampleLevel(sky,linearFilter,p,0.).rgb),vec3f(0.),vec3f(18.));
 let luminous=space*(.035+space*(.67+.295*min(space,vec3f(1.))));
 let radiance=min(luminous*(1.-clamp(craft.a,0.,1.))+max(vec3f(0.),craft.rgb),vec3f(30.));
 let luma=dot(radiance,vec3f(.2126,.7152,.0722));
 let peak=max(max(radiance.r,radiance.g),radiance.b);
 return vec4f(radiance*smoothstep(.70,1.72,peak),log(1.+6.*luma));
}
@compute @workgroup_size(8,8)
fn meter(@builtin(global_invocation_id) id:vec3u){
 let size=textureDimensions(destination);
 if(any(id.xy>=size)){return;}
 let p=(vec2f(id.xy)+.5)/vec2f(size);
 let d=vec2f(.96)/vec2f(textureDimensions(local));
 let f=vec2f(d.x,-d.y);
 textureStore(destination,id.xy,.25*(measure(p-d)+measure(p+d)+measure(p-f)+measure(p+f)));
}
@compute @workgroup_size(8,8)
fn reduce(@builtin(global_invocation_id) id:vec3u){
 let size=textureDimensions(destination);
 if(any(id.xy>=size)){return;}
 // A mip is either 2N or 2N+1 texels across. For an odd axis the exact
 // area weights are (1-i/N), 1 and (i+1)/N. Combine the first two with
 // linear filtering, then sample the third separately. This conserves
 // energy even in the final 3-to-1 reduction and along a 1-pixel edge.
 let source=textureDimensions(pyramid);
 let odd=vec2f(source-min(source,2u*size));
 let i=vec2f(id.xy);
 let partial=odd*i/vec2f(size);
 let t=odd*(i+1.)/vec2f(source);
 let a=(2.*i+.5+1./(2.-partial))/vec2f(source);
 let b=(2.*i+2.5)/vec2f(source);
 var sum=textureSampleLevel(pyramid,linearFilter,a,0.);
 if(odd.x>0.){sum=mix(sum,textureSampleLevel(pyramid,linearFilter,vec2f(b.x,a.y),0.),t.x);}
 if(odd.y>0.){
  var row=textureSampleLevel(pyramid,linearFilter,vec2f(a.x,b.y),0.);
  if(odd.x>0.){row=mix(row,textureSampleLevel(pyramid,linearFilter,b,0.),t.x);}
  sum=mix(sum,row,t.y);
 }
 textureStore(destination,id.xy,sum);
}
@compute @workgroup_size(1)
fn adapt(){
 let center=textureSampleLevel(pyramid,linearFilter,vec2f(.5),max(0.,lens.levels-3.)).w;
 let wide=textureSampleLevel(pyramid,linearFilter,vec2f(.5),lens.levels-1.).w;
 let brightness=(exp(mix(wide,center,.35))-1.)/6.;
 let desired=pow(clamp(.164/(.045+brightness),.249,3.8),.32);
 let previous=select(desired,memory.x,bitcast<u32>(memory.x)<0x7f800000u&&memory.x>0.);
 let rate=select(2.08,.69,desired>previous);
 let a=1.-exp(-max(0.,lens.interval)*rate);
 let corrected=select(mix(previous,desired,a),desired,lens.interval<0.);
 memory=vec4f(mix(1.,corrected,lens.metering),brightness,center,1.);
}

@vertex
fn triangle(@builtin(vertex_index) n:u32)->@builtin(position) vec4f{
 let points=array<vec2f,3>(vec2f(-1.,-1.),vec2f(3.,-1.),vec2f(-1.,3.));
 return vec4f(points[n],0.,1.);
}

fn aces(x:vec3f)->vec3f{
 let m=mat3x3f(vec3f(.59719,.07600,.02840),vec3f(.35458,.90834,.13383),vec3f(.04823,.01566,.83777));
 let v=mat3x3f(vec3f(1.60475,-.10208,-.00327),vec3f(-.53108,1.10813,-.07276),vec3f(-.07367,-.00605,1.07602));
 let s=m*(x*1.73333333);
 let a=s*(s+.0245786)-.000090537;
 let b=s*(.983729*s+.432951)+.238081;
 return saturate(v*(a/b));
}
fn linear(c:vec3f)->vec3f{
 let v=saturate(c);
 return select(pow((v+.055)/1.055,vec3f(2.4)),v/12.92,v<=vec3f(.04045));
}
fn srgb(c:vec3f)->vec3f{
 let v=max(vec3f(0.),c);
 return select(1.055*pow(v,vec3f(.41666667))-.055,12.92*v,v<=vec3f(.0031308));
}
fn foreground(p:vec2f)->vec4f{
 return textureSampleLevel(local,linearFilter,p,0.);
}
fn density(c:vec4f)->f32{
 return .6*c.a+min(1.5,dot(c.rgb,vec3f(.23,.66,.11)));
}
// Separable Catmull-Rom interpolation at the final display resolution.
// Hardware linear filtering combines the two positive lobes per axis.
fn reconstruct(p:vec2f,d:vec2f)->vec4f{
 let ij=floor(p/d-.5)+.5;
 let t=p/d-ij;
 let g=1.-t;
 let lo=-.5*t*g*g;
 let hi=-.5*t*t*g;
 let mid=1.-lo-hi;
 let w=t*(.5+t*(2.-1.5*t));
 let a=(ij-1.)*d;
 let b=(ij+w/mid)*d;
 let e=(ij+2.)*d;
 var sum=foreground(b)*(mid.x*mid.y);
 sum+=(foreground(vec2f(a.x,b.y))*lo.x+foreground(vec2f(e.x,b.y))*hi.x)*mid.y;
 sum+=(foreground(vec2f(b.x,a.y))*lo.y+foreground(vec2f(b.x,e.y))*hi.y)*mid.x;
 // The four outer corner products contribute at most 1/64.
 // Restore unit gain to keep broad surfaces at a constant exposure.
 sum/=1.-(lo.x+hi.x)*(lo.y+hi.y);
 let w1=foreground(ij*d);
 let w2=foreground((ij+vec2f(1.,0.))*d);
 let w3=foreground((ij+vec2f(0.,1.))*d);
 let w4=foreground((ij+vec2f(1.))*d);
 let lower=min(min(w1,w2),min(w3,w4));
 let upper=max(max(w1,w2),max(w3,w4));
 return clamp(sum,lower,upper);
}
fn resolveHull(p:vec2f,d:vec2f)->vec4f {
 let c=foreground(p);
 if(lens.refine>.5&&any(c>vec4f(.00001))){return reconstruct(p,d);}
 if(lens.msaa>.5){return c;}
 let a=d*.71;
 let b=vec2f(a.x,-a.y);
 let l=vec4f(density(foreground(p-a)),density(foreground(p+b)),density(foreground(p-b)),density(foreground(p+a)));
 let high=max(max(l.x,l.y),max(l.z,l.w));
 let low=min(min(l.x,l.y),min(l.z,l.w));
 if(high-low<max(.09,.16*high)){return c;}
 let edge=vec2f(l.x+l.y-l.z-l.w,l.z+l.x-l.w-l.y);
 let s=d*.88*edge/(max(abs(edge.x),abs(edge.y))+.058);
 return mix(c,.5*(foreground(p-s)+foreground(p+s)),.49);
}
fn background(p:vec2f)->vec3f{
 return textureSampleLevel(sky,linearFilter,p,0.).rgb;
}
fn resolveSky(p:vec2f)->vec3f {
 let center=background(p);
 if(lens.volume<.5){return center;}
 // A compact bilateral reconstruction keeps the horizons and bolts sharp
 // while filtering the stochastic samples in the optically thick layers.
 let a=.65/vec2f(textureDimensions(sky));
 let b=vec2f(a.x,-a.y);
 let box=.25*(background(p-a)+background(p+a)+background(p-b)+background(p+b));
 let contrast=length(center-box);
 return mix(center,box,.47*(1.-smoothstep(.028,.21,contrast)));
}
fn halo(p:vec2f,lod:f32)->vec3f{
 return textureSampleLevel(pyramid,linearFilter,p,lod).rgb;
}
@fragment fn present(@builtin(position) pos:vec4f)->@location(0) vec4f {
 let d=1./vec2f(textureDimensions(local));
 var p=d*pos.xy;
 if(lens.outputSize.x>0.){p=pos.xy/lens.outputSize;}
 // Heat refraction belongs to the distant landscape. Keep the centre
 // (airframe and glass) optically steady and limit offsets to 0.8 pixels.
 if(lens.grade==1.&&lens.thermalTime>=0.){
  let t=lens.thermalTime;
  let plume=sin(p.x*86.+sin(49.*p.y+t)+t*1.52)*.49+sin(p.x*211.+79.*p.y+t*2.7)*.278;
  let zone=smoothstep(.15,.256,p.y)*(1.-smoothstep(.54,.91,p.y))*smoothstep(.16,.42,length((p-.5)*vec2f(1.7,1.4)));
  let displacement=vec2f(plume,sin(p.x*99.+plume+p.y*91.+t*1.36)*.48);
  p+=d*displacement*zone;
 }
 let craft=resolveHull(p,d);
 let mask=saturate(craft.a);
 let ev=pupil.x*lens.compensation;
 let far=linear(cleanSky(resolveSky(p)));
 let skyEV=far*ev/(1.+(ev-1.)*max(far.x,max(far.y,far.z)));
 let body=aces(clamp(craft.rgb,vec3f(0.),vec3f(80.))*ev/max(.18,mask));
 var color=skyEV*(1.-mask)+body*max(.18,mask);
 if(lens.scatter>0.){
  let air=.032*halo(p,.1)+.041*halo(p,1.15)+.045*halo(p,2.4)+.037*halo(p,3.75)+.023*halo(p,5.);
  color+=air*(ev*lens.scatter)/(1.+air*ev);
 }
 if(lens.grade>.5){
  let y=dot(color,vec3f(.225,.689,.086));
  let corner=(p-.5)*vec2f(1.25,1.02);
  let edge=1.-.204*dot(corner,corner);
  let edgeLight=vec3f(.0024,.0028,.0032);
  if(lens.grade==2.){
   // Broad infrared highlights over a deep, silver monochrome toe.
   let ir=dot(color,vec3f(.34,.59,.07));
   color=vec3f(clamp((ir-.046)*1.147+.026,.001,1.));
  }else if(lens.grade==1.){
   color=mix(vec3f(y),color,vec3f(.87,.86,.873));
   color=color*vec3f(1.065,1.002,.948)+vec3f(.003,.004,.006);
  }else if(lens.grade==3.){
   color=mix(vec3f(y),color,.876)*vec3f(.91,.993,1.092);
  }
  color=pow(max(color*edge,vec3f(.0)),vec3f(1.046))+edgeLight;
 }
 let noise=fract(52.982*.999*fract(dot(pos.xy,vec2f(.06711056,.00583715))))-.5;
 return vec4f(saturate(srgb(color)+noise/320.),1.);
}
