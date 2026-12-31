// Radial null equation for Schwarzschild r measured in Schwarzschild
// radii, u=1/r and b=L/E. One GPU invocation follows one impact parameter.
// Tabulate u(phi) across three half turns, then continue to the first
// escape or four complete half turns for the far stellar background.
//
// Squaring the coordinate on each side of the critical value concentrates
// independent rays near the unstable photon orbit. Keep the two branches
// disjoint during interpolation so the shadow never leaks into the sky.
struct Observer {inverseRadius:f32, _padding0:f32, _padding1:f32, _padding2:f32}
@group(0) @binding(0) var<uniform> observer:Observer;
@group(0) @binding(1) var paths:texture_storage_2d<r32float,write>;
const pi=3.141592653589793;
const critical=2.598076211353316;
const boundary=critical/(critical+4.);

fn curvature(u:f32)->f32{
 return u*(1.5*u-1.);
}

@compute @workgroup_size(64)
fn geodesics(@builtin(global_invocation_id) id:vec3u){
 let shape=textureDimensions(paths);
 if(id.x>=shape.x){return;}
 let s=2.*(f32(id.x)+.5)/f32(shape.x)-1.;
 let x=boundary+select(-boundary,1.-boundary,s>0.)*s*s;
 let reciprocal=(1.-x)/(4.*x);
 let steps=shape.y-2u;
 let h=3.*pi/f32(steps);
 var u=observer.inverseRadius;
 var du=sqrt(max(0.,reciprocal*reciprocal-u*u*(1.-u)));
 var angle=-1.;
 var complete=false;
 textureStore(paths,vec2u(id.x,0u),vec4f(u));
 let end=(steps*4u)/3u;
 for(var j=1u;j<=end;j++){
  var output=u;
  if(!complete){
   // Fourth order in swept angle. du is signed and naturally crosses a
   // periapsis, unlike a square-root-only form of the radial equation.
   let a=curvature(u);
   let k=du+.5*h*a;
   let b=curvature(u+.5*h*du);
   let l=du+.5*h*b;
   let c=curvature(u+.5*h*k);
   let m=du+h*c;
   let d=curvature(u+h*l);
   let next=u+(h/6.)*(du+2.*(k+l)+m);
   du+=(h/6.)*(a+2.*(b+c)+d);
   output=min(1.,next);
   if(next<=0.){
    angle=h*(f32(j-1u)+u/max(1.e-20,u-next));
    u=-.02;
    complete=true;
   }else if(next>=1.){
    u=1.;
    complete=true;
   }else{
    u=next;
   }
  }
  if(j<=steps){textureStore(paths,vec2u(id.x,j),vec4f(output));}
  if(j>=steps && complete){break;}
 }
 textureStore(paths,vec2u(id.x,steps+1u),vec4f(angle));
}
