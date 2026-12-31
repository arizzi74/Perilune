import * as T from 'three'
import {clamp,smooth,v} from '../../sim/math'
import {ports} from './stack-hardware'
import type {StackFrame} from './contract'

// The telemetry reports net thrust. During staging, taper successive
// rings and finally the centre trio, conserving the commanded thrust.
export function engineBanks(out:T.Vector3,f:StackFrame,ship:boolean){
 const throttle=clamp(ship?f.throttle:f.boosterThrottle)
 if(ship||!Number.isFinite(f.hotAt))return out.setScalar(throttle)
 const start=33*throttle
 const centre=clamp(start/3)
 const middle=clamp((start-3)/10)
 const outer=clamp((start-13)/20)
 return out.set(centre,middle,outer)
}

const transparent={transparent:true,depthWrite:false}
const gasVertex=`
 uniform vec3 banks;
 uniform float clock,expansion,clearance;
 varying float flow,brightness,facing,streak;
 varying vec2 coord;
 void main(){
  flow=gl_InstanceID<3?banks.x:(gl_InstanceID<13?banks.y:banks.z);
  float seed=float(gl_InstanceID);
  float power=sqrt(flow);
  float n=sin(38.*clock-seed*.92);
  float t=uv.y;
  float diameter=length(instanceMatrix[0].xyz);
  float lengthLimit=min(clearance,(.14+.86*power)*(1.+n*.042)*mix(12.,22.,expansion)*sqrt(diameter*1.6));
  float lobes=sin(t*22.+.03*clock+n*.107);
  float fan=1.+t*mix(.32,4.35,expansion)-lobes*.101*(1.-expansion);
  // A narrow white disc seals each throat. The cylindrical jet begins
  // at the exit plane and opens up as ambient back-pressure falls.
  vec3 p=position;
  p.xy*=fan*(.86+.14*power);
  p.z*=lengthLimit;
  vec4 mv=modelViewMatrix*instanceMatrix*vec4(p,1.);
  vec3 nrm=normalize(normalMatrix*normal);
  vec3 towards=normalize(mv.xyz);
  float axial=dot(towards,normalize(normalMatrix*vec3(0.,0.,1.)));
  facing=clamp(abs(dot(nrm,towards))/sqrt(max(.001,1.-axial*axial)),0.,1.);
  brightness=power*(.945+.055*n);
  streak=seed*1.37-clock*14.;
  coord=vec2(uv.x,t);
  gl_Position=projectionMatrix*mv;
 }`
const gasFragment=`
 uniform float expansion;
 varying float flow,brightness,facing,streak;
 varying vec2 coord;
 void main(){
  float t=coord.y;
  float cells=cos(t*21.7-.81+.144*sin(streak));
  float filament=sin(streak+coord.x*31.416-9.*t)*sin(12.5664*coord.x-24.*t+streak);
  float core=(1.-smoothstep(.0,.052,t))*.52;
  float b=((.56+.26*cells+.223*filament)*facing*facing+core);
  vec3 c=mix(vec3(.78,.44,1.),vec3(.44,.55,1.),expansion);
  c=mix(c,vec3(1.,.55,.53),(1.-expansion)*smoothstep(.36,1.,t));
  c=mix(c,vec3(1.,.94,.83),core);
  float fall=pow(max(0.,1.-t),2.88+expansion*1.25);
  gl_FragColor=vec4(c,brightness*(core+b*fall*(.54-.25*expansion)));
 }`

// Short-range glow in the camera plane. Its depth follows each nozzle
// rather than a single large corona that shines through the vehicle.
const coronaVertex=`
 uniform vec3 banks;
 varying vec2 p;
 varying float power;
 void main(){
  power=sqrt(gl_InstanceID<3?banks.x:(gl_InstanceID<13?banks.y:banks.z));
  vec4 centre=modelViewMatrix*instanceMatrix*vec4(0.,0.,.068,1.);
  p=position.xy*2.;
  float radius=length((modelViewMatrix*instanceMatrix)[0].xyz);
  centre.xy+=p*radius*3.23;
  gl_Position=projectionMatrix*centre;
 }`
const coronaFragment=`
 varying vec2 p;
 varying float power;
 void main(){
  float r=dot(p,p);
  gl_FragColor=vec4(.92,.74,1.,power*(.088*exp(-r*5.)+.56*exp(-r*17.)));
 }`

// A closed frustum bounds the luminous merged jet. March only the small
// segment inside this frustum. Ray length and radiance vary continuously
// between an axial engine view and a broadside view. Noise is sampled in
// vehicle coordinates, so the shock train stays attached during a pan.
const volumeVertex=`
 uniform float head,slope,extent;
 varying vec3 entry;
 void main(){
  float z=(position.z+1.)*extent;
  entry=vec3(position.xy*(head+z*slope),z);
  gl_Position=projectionMatrix*modelViewMatrix*vec4(entry,1.);
 }`
const volumeFragment=`
 uniform sampler2D field;
 uniform float head,slope,extent,power,clock,expansion,ship;
 uniform vec3 eye;
 varying vec3 entry;
 void main(){
  vec3 d=normalize(entry-eye);
  float r=head+entry.z*slope;
  float dr=d.z*slope;
  float a=dot(d.xy,d.xy)-dr*dr;
  float b=dot(d.xy,entry.xy)-dr*r;
  float c=min(0.,dot(entry.xy,entry.xy)-r*r);
  float farCap=(d.z<0.?entry.z:extent-entry.z)/max(abs(d.z),.00001);
  float distanceIn=max(0.,farCap);
  // From a booster camera the ray may enter through the far cap and
  // exit the wall even when the quadratic opens downward. Taking only
  // a>0 left a dark arc at the cone angle. Use the stable root when
  // the ray is almost parallel to the wall.
  float discr=b*b-a*c;
  if(b>0.&&discr>=0.)distanceIn=min(distanceIn,-c/(b+sqrt(discr)));
  else if(a>.00001)distanceIn=min(distanceIn,(sqrt(max(0.,discr))-b)/a);
  float stepLength=distanceIn/float(STEPS);
  vec3 sampleAt=entry+d*(.5*stepLength);
  vec3 rgb=vec3(0.);
  float transmittance=1.;
  float tick=clock*.222;
  float rare=max(expansion,ship*.76);
  for(int i=0;i<STEPS;i++){
   float z=sampleAt.z;
   float t=clamp(z/extent,0.,1.);
   float w=head+z*slope;
   vec2 xy=sampleAt.xy/w;
   vec2 u=vec2(dot(xy,vec2(.382,-.273))+z*.004,z*.012-tick);
   vec4 layer=texture2D(field,u);
   vec4 thin=texture2D(field,vec2(xy.y*.593+layer.y*.093,z*.015-tick*1.43+xy.x*.193));
   float roll=dot(layer,vec4(.41,.27,.21,.11))-.5;
   float edge=dot(thin,vec4(.32,.33,.23,.12))-.5;
   xy+=vec2(roll,edge)*(.21+.46*t);
   float radial=length(xy);
   float cell=z/(head+.024*z)*(1.49-.55*expansion)+.4*roll;
   float phase=cos(cell*3.14);
   float width=.63-.19*t+.043*phase*(1.-rare)+(.53*roll+.42*edge)*(.59+t);
   float x=radial/max(.18,width);
   float flare=exp(-x*x*1.46);
   float shock=pow(max(0.,-phase),4.)*(1.-rare);
   float mixIn=smoothstep(.04,head*(1.9+rare),z);
   float attenuation=1.-smoothstep(.42+roll*.19,1.,t);
   float intensity=max(.032,1.+roll*1.97+edge*1.74);
   float nx=xy.x/max(radial,.001);
   float clover=nx*(4.*nx*nx-3.);
   float fan=2.*clover*clover-1.;
   float filaments=1.+rare*(.16+.19*(1.-t))*fan*smoothstep(.03,.24,radial);
   float emissivity=power*mixIn*attenuation*intensity*filaments*flare*(1.-smoothstep(.68,.977,radial));
   emissivity*=mix(.426,.236,rare)*(1.+.47*shock)/(1.+z*(.025+rare*.126));
   float absorb=1.-exp(-emissivity*stepLength);
   vec3 tint=mix(vec3(.73,.163,.527),vec3(.111,.176,.98),rare);
   tint=mix(tint,vec3(1.8,.268,.067),smoothstep(.08,.52,t+.22*roll)*(1.-rare));
   float centre=clamp(flare*(.76+.34*shock+.56*edge)+.07*mixIn,0.,1.);
   vec3 white=mix(vec3(3.83,1.87,1.35),vec3(.71,.69,2.14),rare);
   tint=mix(tint,white,centre*(1.-.78*t));
   rgb+=tint*absorb*transmittance;
   transmittance*=1.-absorb;
   sampleAt+=d*stepLength;
  }
  float alpha=1.-transmittance;
  gl_FragColor=vec4(rgb/max(.001,alpha),alpha);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
 }`

function duct(n:number,caps:boolean){
 const g=new T.CylinderGeometry(1,1,1,n,caps?1:12,!caps)
 g.translate(0,.5,0);g.rotateX(Math.PI*.5)
 return g
}

export function plume(parent:T.Group,field:T.Texture,ship:boolean,mobile:boolean){
 const exit=ship?25.93:35.5,table=ports(ship)
 const u={banks:{value:v()},clock:{value:0},expansion:{value:0},clearance:{value:0},
  head:{value:4},slope:{value:0},extent:{value:1},power:{value:0},eye:{value:v()},
  field:{value:field},ship:{value:ship?1:0}}
 const gases=new T.ShaderMaterial({...transparent,uniforms:u,blending:T.AdditiveBlending,
  vertexShader:gasVertex,fragmentShader:gasFragment,toneMapped:false})
 const glow=new T.ShaderMaterial({...transparent,uniforms:u,blending:T.AdditiveBlending,
  vertexShader:coronaVertex,fragmentShader:coronaFragment,toneMapped:false})
 const flame=new T.ShaderMaterial({...transparent,uniforms:u,defines:{STEPS:mobile?5:9},
  vertexShader:volumeVertex,fragmentShader:volumeFragment})
 const jets=new T.InstancedMesh(duct(mobile?8:12,false),gases,table.length)
 const flares=new T.InstancedMesh(new T.PlaneGeometry(),glow,table.length)
 const mat=new T.Matrix4(),inv=new T.Quaternion(),offset=v()
 table.forEach(({p,r},i)=>{
  mat.makeScale(r,r,1).setPosition(...p)
  jets.setMatrixAt(i,mat);flares.setMatrixAt(i,mat)
 })
 jets.count=flares.count=0
 const column=new T.Mesh(duct(20,true).translate(0,0,-1),flame)
 column.position.z=exit
 column.name='Expanding plume';jets.name='Chamber jets';flares.name='Nozzle glare'
 for(const obj of [jets,column,flares]){
  obj.visible=false;obj.frustumCulled=false;obj.renderOrder=obj===column?3:4
  parent.add(obj)
 }
 function update(f:StackFrame,separation:number){
  const throttle=clamp(ship?f.throttle:f.boosterThrottle)
  const on=throttle>.00005
  if(jets.visible!==on){
   jets.visible=flares.visible=on
   jets.count=flares.count=on?table.length:0
   jets.boundingBox=flares.boundingBox=null
  }
  if(!on){column.visible=false;return}
  const rare=smooth(ship?f.alt:f.boosterAlt,1300,37500)
  const power=Math.sqrt(throttle)
  const clearance=ship?Math.max(.22,separation+.4):Math.max(1,f.boosterAlt-exit)
  const width=engineBanks(u.banks.value,f,ship)
  u.expansion.value=rare
  u.clock.value=f.time
  u.clearance.value=clearance
  u.head.value=ship?5.7:2.16+1.53*width.y+2.01*width.z
  u.slope.value=ship?.73:.113+.662*rare
  u.extent.value=Math.min(clearance,(ship?107:159+rare*54)*power)
  u.power.value=power*(ship?.79:1)
  column.visible=u.extent.value>1.3
  offset.copy(f.camera.position).sub(parent.position).applyQuaternion(inv.copy(parent.quaternion).invert())
  u.eye.value.copy(offset).sub(column.position)
 }
 return update
}
