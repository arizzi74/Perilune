struct Flight {
 viewProjection: mat4x4f,
 eye: vec4f,
 across: vec4f,
 downstream: vec4f,
 side: vec4f,
 source: vec4f,
 optics: vec4f,
 emission: vec4u,
}
struct Parcel {
 point: vec4f,
 motion: vec4f,
 light: vec4f,
}
@group(0) @binding(0) var<uniform> flight: Flight;
@group(0) @binding(1) var<storage,read_write> parcels: array<Parcel>;
@group(0) @binding(2) var<storage,read> visible: array<Parcel>;

const tau=6.28318530718;
fn random(seed: u32) -> f32 {
 var bits=seed*747796405u+2891336453u;
 bits=((bits>>((bits>>28u)+4u))^bits)*277803737u;
 return f32((bits>>22u)^bits)*2.3283064365386963e-10;
}
fn normalized(v: vec3f) -> vec3f {
 return v*inverseSqrt(max(1e-10,dot(v,v)));
}
fn fresh(seed: u32) -> Parcel {
 let angle=tau*random(seed+41u);
 let radius=.66+.44*random(seed+71u);
 let density=flight.optics.y;
 let axis=flight.downstream.xyz;
 let plane=cos(angle)*flight.across.xyz+sin(angle)*flight.side.xyz;
 var origin=axis*flight.source.x;
 var spread=vec3f(0.);
 var brisk=1.;
 if(flight.optics.z>=1.) {
  let aligned=angle+.13*sin(angle*5.);
  let major=cos(aligned)*flight.across.xyz;
  let minor=sin(aligned)*flight.side.xyz;
  origin+=radius*(major*flight.source.y+minor*flight.source.z);
  origin+=axis*(random(seed+11u)-.5)*flight.source.z*.47;
  spread=plane*(8.+15.*density);
 }else if(flight.optics.w>.5) {
  // Match the low-pressure outer bank and dense-air inner engine grouping.
  let outer=random(seed+93u)>.47+.5*density;
  let placed=tau*f32((seed+11u)%3u)/3.+select(-tau*.25,tau*.25,outer);
  let arm=select(.97,2.761,outer);
  origin+=arm*(cos(placed)*flight.across.xyz+sin(placed)*flight.side.xyz);
  origin+=plane*radius*flight.source.y;
  spread=plane*(6.+29.*(1.-density));
 }else{
  let nozzle=seed%4u;
  let middle=nozzle<2u;
  let x=select(-1.,1.,nozzle%2u==0u)*select(3.23,.784,middle);
  origin+=x*flight.across.xyz-select(0.,.178,middle)*flight.side.xyz;
  origin+=plane*radius*flight.source.y;
  spread=plane*(5.+13.*(1.-density));
  brisk=select(1.,.79,middle);
 }
 let speed=flight.downstream.w*(.69+.38*random(seed+25u))*brisk;
 let life=.51+.55*random(seed+137u);
 let width=flight.source.w*(.57+.82*random(seed+194u));
 let radiance=flight.optics.x*(.52+.6*random(seed+207u));
 let phase=random(seed+313u)*tau;
 return Parcel(vec4f(origin,0.),vec4f(axis*speed+spread,life),vec4f(radiance,width,flight.optics.z,phase));
}
@compute @workgroup_size(64)
fn advance(@builtin(global_invocation_id) index: vec3u) {
 let slot=index.x;
 let capacity=flight.emission.w;
 if(slot>=capacity) { return; }
 let dt=flight.eye.w;
 let offset=(slot+capacity-flight.emission.x)%capacity;
 var p=parcels[slot];
 var step=dt;
 if(offset<flight.emission.y) {
  p=fresh(flight.emission.z+offset);
  // Spread parcels through their arrival interval to avoid rows at low FPS.
  step=dt*(1.-(f32(offset)+.5)/f32(flight.emission.y));
 }
 if(p.motion.w<=0.) { return; }
 let age=p.point.w+step;
 if(age>=p.motion.w) {
  parcels[slot].motion.w=0.;
  return;
 }
 let flow=normalized(p.motion.xyz);
 let turn=flow*0.68+vec3f(.43,.18,.77);
 let drift=cross(flow,turn);
 let roll=sin(p.light.w+age*7.7);
 let shake=p.light.y*(8.+11.*age);
 let velocity=p.motion.xyz*exp(-step*(.29+age*.38))+drift*(roll*shake*step);
 p.point=vec4f(p.point.xyz+.5*(p.motion.xyz+velocity)*step,age);
 p.motion=vec4f(velocity,p.motion.w);
 parcels[slot]=p;
}

struct Fragment {
 @builtin(position) clip: vec4f,
 @location(0) uv: vec2f,
 @location(1) cooled: vec3f,
}
@vertex fn ribbon(@builtin(vertex_index) n: u32,@builtin(instance_index) index: u32) -> Fragment {
 let p=visible[index];
 if(p.motion.w<=0.) { return Fragment(vec4f(2.,2.,2.,1.),vec2f(0.),vec3f(0.)); }
 let corners=array<vec2f,6>(vec2f(-1.,-1.),vec2f(1.,-1.),vec2f(-1.,1.),vec2f(-1.,1.),vec2f(1.,-1.),vec2f(1.,1.));
 let corner=corners[n];
 let position=p.point.xyz;
 let age=p.point.w;
 let cooling=age/p.motion.w;
 let flow=normalized(p.motion.xyz);
 let view=normalized(flight.eye.xyz-position);
 let normal=cross(flow,view);
 let side=normalized(select(flight.across.xyz,normal,dot(normal,normal)>.001));
 let width=p.light.y*(.69+cooling*1.38);
 let axial=flow*(width*1.25+length(p.motion.xyz)*(.013+.019*cooling));
 let vertex=position+side*(corner.y*width)+axial*corner.x;
 let luminosity=p.light.x*smoothstep(.002,.047,age)*(1.-smoothstep(.2,1.,cooling));
 return Fragment(flight.viewProjection*vec4f(vertex,1.),corner,vec3f(luminosity,p.light.z,cooling));
}
@fragment fn scattering(input: Fragment) -> @location(0) vec4f {
 let xy=input.uv;
 let fade=(1.-smoothstep(.35,1.,abs(xy.x)))*(1.-smoothstep(.37,1.,abs(xy.y)));
 let shaft=exp(-xy.y*xy.y*6.4);
 let direction=input.cooled.y;
 let age=input.cooled.z;
 let energy=input.cooled.x*fade*shaft;
 let warm=mix(vec3f(1.,.47,.115),vec3f(.72,.107,.027),age);
 let ion=mix(vec3f(.17,.43,1.),vec3f(.83,.37,.11),direction);
 let entry=mix(warm,vec3f(.48,.40,.91),clamp(direction-1.,0.,1.));
 let tint=select(ion,entry,direction>=1.);
 return vec4f(tint*energy*.115,0.);
}
