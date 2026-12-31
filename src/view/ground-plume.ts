import * as T from 'three'
import type {Flight} from '../sim/flight'
import {clamp,Q,RAD,seeded,smooth,TAU,v,type V} from '../sim/math'
import {solid,type Key} from '../sim/world'
import {isDuneVehicle,type DuneVehicle} from '../sim/vehicles'
import {liftPorts} from '../sim/imperial-hulls'
import {isImperial,worldOf} from '../imperium/orbits'
import {millerSeaNormal} from '../sim/terrain'
import type {Surface} from './surface'
import {groundHeight} from './ground-height'
import {groundProfile} from './ground-profile'
import {ascentExit,descentExit} from '../expedition/fleet/eagle-dimensions'

// Exhaust impingement is a visual approximation. Apollo photogrammetry found
// a typical 1–3° ejection angle. The near-field veil follows that shallow
// trajectory. Individual parcels keep their momentum after engine cutoff.
// https://ntrs.nasa.gov/citations/20120000657
// https://science.nasa.gov/photojournal/curiosity-kicking-up-dust/
const sheetVertex=`
 varying vec2 offset;
 varying float exposure;
 attribute float openSky;
 void main(){
  offset=uv;
  vec4 p=modelViewMatrix*vec4(position,1.);
  exposure=openSky*smoothstep(.15,1.75,-p.z);
  gl_Position=projectionMatrix*p;
 }`
const sheetFragment=`
 varying vec2 offset;
 varying float exposure;
 uniform vec3 dust;
 uniform float power,flow,core,air,flight,wet,cut,day;
 // Noise wraps around the circumference, including the atan seam.
 float hash(vec2 p){
  vec3 q=fract(p.xyx*vec3(.1031,.1030,.0973));
  q+=dot(q,q.yzx+33.33);
  return fract((q.x+q.y)*q.z);
 }
 float field(vec2 p,float width){
  vec2 i=floor(p),u=fract(p);
  u=u*u*(3.-2.*u);
  vec2 a=mod(i,vec2(width,256.)),b=mod(i+1.,vec2(width,256.));
  return mix(mix(hash(a),hash(vec2(b.x,a.y)),u.x),
             mix(hash(vec2(a.x,b.y)),hash(b),u.x),u.y);
 }
 void main(){
  float r=max(length(offset),.0001);
  float veil=(1.-smoothstep(.26,1.,r))*smoothstep(.17*core,.92*core,r);
  if(veil<.001)discard;
  float az=atan(offset.y,offset.x)/6.2831853;
  float phase=r*4.6-flow;
  float lobe=field(vec2(az*13.+r*.37,2.18*r-.25*flow),13.);
  float braid=field(vec2(az*61.+lobe*.76,phase+.58*lobe),61.);
  float grain=field(vec2(az*159.+braid*1.6,phase*1.75),159.);
  float streak=.19+.74*lobe*lobe+.84*braid*braid+.59*grain;
  float gap=smoothstep(cut-.08,cut+.062,r);
  float cloud=veil*streak*gap*exposure*power*(.32-.116*air);
  float glow=exp(-r/max(.072,core));
  vec3 color=dust*(.9+.20*braid)*day+glow*vec3(.14,.20,.27)*flight;
  color=mix(color,vec3(.68,.81,.92)*day,wet*.54);
  gl_FragColor=vec4(color,min(.58,cloud));
 }`
const grainVertex=`
 attribute vec4 origin;
 attribute vec4 sweep;
 attribute vec3 style;
 uniform vec3 dust;
 uniform float day,flight,air;
 uniform vec4 spill;
 varying vec2 uvGrain;
 varying vec3 light;
 varying vec3 shape;
 void main(){
  vec3 p=(modelViewMatrix*vec4(origin.xyz,1.)).xyz;
  vec3 trail=mat3(modelViewMatrix)*sweep.xyz;
  vec2 delta=trail.xy-trail.z*p.xy/min(-.1,p.z);
  float projected=length(delta);
  vec2 axis=projected<.00001?vec2(1.,0.):delta/projected;
  // The linear shutter projection becomes singular as a fast parcel
  // crosses the eye plane. Limit the visible portion of that trail and
  // attenuate large, nearby sprites before they can fill the image.
  float depth=max(.001,-p.z);
  float span=min(projected,.18*depth);
  float w=max(sweep.w,-p.z*.00093);
  float radius=w+span;
  float visible=smoothstep(max(.09,1.25*w),max(.96,5.8*w),depth)*radius/(w+projected);
  vec2 corner=position.xy;
  p.xy+=axis*radius*corner.x+vec2(-axis.y,axis.x)*w*corner.y;
  uvGrain=corner;
  shape=vec3(style.xy,origin.w*min(1.,sweep.w/w)*visible);
  float near=exp(-length(origin.xyz-spill.xyz)*spill.w);
  light=dust*day*style.z+near*vec3(.69,.78,.96)*flight*(.29+air*.33);
  gl_Position=projectionMatrix*vec4(p,1.);
 }`
const grainFragment=`
 varying vec2 uvGrain;
 varying vec3 light,shape;
 void main(){
  vec2 p=uvGrain;
  float v=dot(p,p);
  if(v>=1.)discard;
  float profile=1.-v;
  if(shape.x>.5){
   // Soft lobes break up the edges of suspended fines. Ballistic grains
   // use just the smooth elliptical shutter footprint.
   float ridge=sin(7.5*p.x+shape.y+.8*sin(9.*p.y))*sin(8.*p.y-1.6*shape.y);
   profile*=1.+ridge*.27;
  }
  gl_FragColor=vec4(light,shape.z*profile*profile);
 }`

type Jet={exit:V,hit:V,weight:number,outer:boolean}
function bell(x:number,y:number,z:number,weight:number,outer=false):Jet{
 return {exit:v(x,y,z),hit:v(),weight,outer}
}
function nozzles(){
 const shuttle=[bell(-3.23,0,7.48,1),bell(3.23,0,7.48,1),
  bell(-.784,-.178,7.04,.36),bell(.784,-.178,7.04,.36)]
 const starship:Jet[]=[]
 for(const outer of [false,true])for(let i=0;i<3;i++){
  const a=i*TAU/3+(outer?1:-1)*Math.PI*.5,r=outer?2.761:.97
  starship.push(bell(Math.cos(a)*r,Math.sin(a)*r,outer?25.91:25.55,1,outer))
 }
 const lift=(id:DuneVehicle)=>liftPorts(id).map(({x,y,z})=>bell(x,z,-y,1))
 return {shuttle,starship,eagle:[bell(0,0,descentExit,1)],ascent:[bell(0,0,ascentExit,1)],
  ornithopter:lift('ornithopter'),lighter:lift('lighter'),ixian:lift('ixian')}
}
function substrate(id:Key,water:boolean,color:T.Color){
 if(isImperial(id)){
  const w=worldOf(id)
  if(id==='wallach'||w.biome==='ice')return color.setHex(0xcfdcec)
  if(id==='enfeil'||w.biome==='storm'||w.biome==='ocean')return color.setHex(0x91a9b5)
  if(w.biome==='desert')return color.setHex(0xd29356)
  if(w.biome==='industrial')return color.setHex(id==='ix'?0x807b68:0x858585)
  return color.lerp(new T.Color(0x82766c),.76)
 }
 const {kind}=groundProfile(id)
 if(water)return color.setHex(id==='titan'?0xb99969:0xc9e1ef)
 if(id==='moon')return color.setHex(0xd0cec9)
 if(id==='io')return color.setHex(0xf3cb88)
 if(id==='mars'||id==='edmunds')return color.setHex(0xe7a475)
 if(id==='earth')return color.setHex(0xbfa885)
 if(id==='venus'||id==='titan')return color.setHex(0xd19865)
 if(id==='europa'||id==='mann'||kind===21||kind===26||kind===27||kind===29)return color.setHex(0xdbeaf4)
 if(id==='ganymede'||id==='callisto')return color.setHex(0xb4afa9)
 return color.lerp(new T.Color(0xc5b6a5),.62)
}

const transparent={transparent:true,depthWrite:false,depthTest:true,toneMapped:false}
type Parcel={p:V,velocity:V,lifetime:number,age:number,width:number,alpha:number,trail:number,
              soft:boolean,fine:boolean,phase:number,shade:number,drag:number}

export class GroundPlume{
 readonly group=new T.Group()
 private readonly small=!!globalThis.matchMedia?.('(pointer:coarse)').matches||globalThis.innerWidth<740
 private readonly reduced=globalThis.matchMedia?.('(prefers-reduced-motion: reduce)')
 private readonly rings=this.small?9:13
 private readonly sectors=this.small?40:64
 private readonly blocked=new Float32Array(this.sectors)
 private readonly capacity=this.small?196:372
 private readonly channels={
  dust:{value:new T.Color()},day:{value:1},power:{value:0},flight:{value:0},
  flow:{value:0},core:{value:0},cut:{value:0},air:{value:0},wet:{value:0},spill:{value:new T.Vector4()}
 }
 private readonly sheet=new T.Mesh(new T.BufferGeometry(),new T.ShaderMaterial({
  ...transparent,uniforms:this.channels,side:T.DoubleSide,forceSinglePass:true,
  vertexShader:sheetVertex,fragmentShader:sheetFragment
 }))
 private readonly grains=new T.Mesh(new T.InstancedBufferGeometry(),new T.ShaderMaterial({
  ...transparent,uniforms:this.channels,vertexShader:grainVertex,fragmentShader:grainFragment
 }))
 private readonly particles:Parcel[]=[]
 private readonly jets=nozzles()
 private random=seeded(1914)
 private grid?:T.PlaneGeometry
 private sample?:ReturnType<typeof groundHeight>
 private basis=new T.Matrix4()
 private floorOffset=v()
 private reference=new Q()
 private inverse=new Q()
 private nozzleFrame=new Q()
 private shift=v()
 private transport=new Q()
 private previous=v()
 private hit=v()
 private impact=v()
 private ray=v()
 private normal=v()
 private gravity=v()
 private flow=v()
 private wind=v()
 private temp=v()
 private axis=v()
 private lastBody?:Key
 private craft?:Flight['s']
 private lastFlight=-1
 private time=-1
 private clock=-1
 private extent=1
 private radius=1
 private velocity=1
 private energy=0
 private vacuum=0
 private next=0
 private carry=0
 private spent=0

 constructor(private surface?:Surface){
  this.group.name='Exhaust and surface interaction'
  this.group.visible=false
  const mesh=this.sheet.geometry,n=this.sectors,m=this.rings
  const uv:number[]=[],triangles:number[]=[]
  for(let i=0;i<=m;i++){
   const r=.002+.998*(i/m)**1.42
   for(let j=0;j<n;j++){
    const a=TAU*j/n,k=i*n+j,l=i*n+(j+1)%n
    uv.push(r*Math.cos(a),r*Math.sin(a))
    if(i<m)triangles.push(k,k+n,l,l,k+n,l+n)
   }
  }
  const dynamic=(length:number,size:number)=>new T.BufferAttribute(new Float32Array(length*size),size).setUsage(T.DynamicDrawUsage)
  const count=n*(m+1)
  mesh.setAttribute('position',dynamic(count,3))
  mesh.setAttribute('openSky',dynamic(count,1))
  mesh.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  mesh.setIndex(triangles)
  const g=this.grains.geometry
  g.setAttribute('position',new T.Float32BufferAttribute([-1,-1,0,1,-1,0,1,1,0,-1,1,0],3))
  g.setIndex([0,1,2,0,2,3])
  for(const [name,size] of [['origin',4],['sweep',4],['style',3]] as const){
   const buffer=new T.InstancedBufferAttribute(new Float32Array(this.capacity*size),size)
   g.setAttribute(name,buffer.setUsage(T.DynamicDrawUsage))
  }
  g.instanceCount=0
  for(let i=0;i<this.capacity;i++)this.particles.push({p:v(),velocity:v(),age:0,lifetime:0,width:0,
   alpha:0,trail:0,soft:false,fine:false,phase:0,shade:0,drag:0})
  this.sheet.frustumCulled=this.grains.frustumCulled=false
  this.sheet.renderOrder=-2;this.grains.renderOrder=-1
  this.sheet.name='Near-surface ejecta sheet';this.grains.name='Ballistic grains and suspended fines'
  this.group.add(this.sheet,this.grains)
 }

 private frame(f:Flight){
  const {s,d}=f,terrain=this.surface
  const mesh=terrain?.ground.geometry
  // Match the exact triangles, including the small leveled landing site.
  // Optional fallback for previews that have no Surface instance.
  if(!d.water&&terrain?.group.visible&&terrain.body===d.id&&mesh instanceof T.PlaneGeometry){
   this.group.quaternion.copy(terrain.group.quaternion)
   this.inverse.copy(this.group.quaternion).invert()
   this.floorOffset.copy(terrain.group.position).applyQuaternion(this.inverse)
   if(this.grid!==mesh){this.grid=mesh;this.sample=groundHeight(mesh)}
  }else{
   this.grid=undefined;this.sample=undefined
   const n=d.id==='miller'?millerSeaNormal(d.n,f.e.axes(d.id),d.surfaceRate):d.n
   const east=this.temp.copy(d.east).addScaledVector(n,-d.east.dot(n)).normalize()
   const south=this.axis.crossVectors(east,n)
   this.group.quaternion.setFromRotationMatrix(this.basis.makeBasis(east,n,south))
   this.inverse.copy(this.group.quaternion).invert()
   this.floorOffset.set(0,-(d.height+d.contact)*n.dot(d.n),0)
  }
  this.nozzleFrame.multiplyQuaternions(this.inverse,s.q)
  this.gravity.copy(d.n).applyQuaternion(this.inverse).multiplyScalar(-d.gravity)
  this.wind.subVectors(d.rel,d.flow).applyQuaternion(this.inverse).clampLength(0,22)
 }
 private ground(x:number,z:number){
  const p=this.floorOffset
  return p.y+(this.sample?this.sample(x-p.x,z-p.z):0)
 }
 private nozzles(f:Flight){
  if(isDuneVehicle(f.s.vehicle))return this.jets[f.s.vehicle]
  if(f.s.vehicle==='eagle')return f.s.descent?this.jets.ascent:this.jets.eagle
  return f.s.vehicle==='starship'?this.jets.starship:this.jets.shuttle
 }
 private intersection(f:Flight){
  const {d,s}=f,upper=s.vehicle==='starship',jetSet=this.nozzles(f)
  const air=smooth(d.air.pressure,100,46000)
  this.vacuum=upper?(1-air)*smooth(s.burn,.15,.45):0
  const burn=clamp(s.burn)
  if(burn<.00015)return 0
  this.axis.set(0,0,1).applyQuaternion(this.nozzleFrame)
  if(this.axis.y>-.15)return 0
  const limit=upper?109:61
  let weight=0,height=0
  // Keep the last valid source for the outgoing wave when a burn turns
  // away from the ground or the jet clears the limb of a small asteroid.
  const impact=this.impact.setScalar(0)
  for(const jet of jetSet){
   const w=jet.weight*(jet.outer?this.vacuum:1)
   if(!w)continue
   const origin=this.temp.copy(jet.exit).applyQuaternion(this.nozzleFrame)
   const vector=this.ray.copy(this.axis)
   if(upper&&!jet.outer){
    vector.set(-.06*f.axes.y*burn,.06*f.axes.x*burn,1).normalize().applyQuaternion(this.nozzleFrame)
   }
   jet.hit.copy(origin)
   let distance=0
   for(let j=0;j<3;j++){
    const ground=this.ground(jet.hit.x,jet.hit.z)
    distance=clamp((ground-origin.y)/vector.y,0,limit*1.1)
    jet.hit.copy(origin).addScaledVector(vector,distance)
   }
   impact.addScaledVector(jet.hit,w);weight+=w;height+=w*distance
  }
  impact.divideScalar(weight)
  height/=weight
  if(height>=limit)return 0
  const {x,z}=impact
  // patchAxis stops at 0.57 radii. Beyond it, triangle extrapolation can
  // put an apparent impact in free space on the smallest bodies.
  const offset=Math.max(Math.abs(x-this.floorOffset.x),Math.abs(z-this.floorOffset.z))
  const support=1-smooth(offset,d.b.r*.34,d.b.r*.48)
  if(!support)return 0
  const normal=this.temp.set(this.ground(x-.6,z)-this.ground(x+.6,z),1.2,
                              this.ground(x,z-.6)-this.ground(x,z+.6)).normalize()
  const cosine=clamp(-this.axis.dot(normal))
  if(cosine<.18)return 0
  this.hit.set(x,this.ground(x,z),z)
  this.normal.copy(normal)
  this.flow.copy(this.axis).addScaledVector(this.normal,cosine)
  // Momentum per illuminated area, with expansion moderated by back
  // pressure and an additional incidence factor for oblique impingement.
  let spread=0
  for(const jet of jetSet){
   const w=jet.weight*(jet.outer?this.vacuum:1)
   spread+=w*((jet.hit.x-x)**2+(jet.hit.z-z)**2)
  }
  const radius=Math.sqrt(1.65+spread/weight)+height*(.295-.141*air)
  const pressure=burn*s.spec.thrust*cosine*cosine/(Math.PI*radius*radius)
  const resistance=(d.water?1800:260+540*Math.sqrt(d.gravity/1.625))*(1+.35*air)
  const intensity=Math.sqrt(pressure/(pressure+resistance))
  const strength=intensity*(1-smooth(height,limit*.42,limit))*smooth(cosine,.18,.77)
  const massScale=clamp(Math.cbrt(burn*s.spec.thrust/1e5),.23,4)
  const size=(9+21*massScale)*(d.water?.41:1-.23*air)
  this.extent=Math.min(d.b.r*.24,(d.b.r*.56-offset)/(1+this.flow.length()),Math.max(8,size+height*.41))
  this.radius=Math.min(this.extent*.63,radius)
  this.velocity=(33+57*intensity+massScale*9)*(d.water?.21:1-.47*this.channels.air.value)
  return strength*support*(d.water?.35:1)
 }

 private veil(f:Flight){
  const {d}=f,wet=d.water
  const geom=this.sheet.geometry,{uv,position,openSky}=geom.attributes
  const n=this.normal,h=this.hit,wind=this.flow
  const slope=Math.min(1.3,1/Math.max(.35,n.y))
  this.blocked.fill(0)
  for(let i=0;i<uv.count;i++){
   const u=uv.getX(i),v=uv.getY(i),r=Math.hypot(u,v)*this.extent
   const lean=(u*wind.x+v*wind.z)*this.extent*.65
   const x=h.x+u*this.extent+wind.x*(r*.37+lean)
   const z=h.z+v*this.extent+wind.z*(r*.37+lean)
   const floor=this.ground(x,z)
   const tangent=h.y-((x-h.x)*n.x+(z-h.z)*n.z)*slope
   const angle=wet?.112:.038+this.channels.air.value*.047
   const height=tangent+r*angle-.5*d.gravity*(r/this.velocity)**2
   // Hills interrupt the outgoing sheet. It cannot emerge on a distant
   // ridge or wrap upward over a cliff.
   const j=i%this.sectors
   this.blocked[j]=Math.max(this.blocked[j],smooth(floor-height,.01,.76+r*.026))
   openSky.setX(i,(1-this.blocked[j])*(1-smooth(height-floor,2+r*.17,6+r*.30)))
   position.setXYZ(i,x,Math.max(floor+.018,height)+(wet?.15:.044),z)
  }
  position.needsUpdate=openSky.needsUpdate=true
  this.channels.core.value=this.radius/this.extent
 }


 private spawn(a:Parcel,f:Flight){
  const upper=f.s.vehicle==='starship',wet=f.d.water,air=this.channels.air.value,rand=this.random
  const jets=this.nozzles(f)
  const pick=rand()
  const nozzle=jets.length===1?jets[0]:upper?jets[(pick<1/(1+this.vacuum)?0:3)+Math.floor(rand()*3)]:
   isDuneVehicle(f.s.vehicle)?jets[Math.floor(pick*jets.length)]:jets[(pick<1/1.36?0:2)+Math.floor(rand()*2)]
  a.fine=!wet&&rand()<air*.46
  a.soft=a.fine||rand()<(wet?.32:.54)
  a.phase=rand()*TAU
  a.shade=.73+rand()*.41
  const angle=rand()*TAU,dx=Math.cos(angle),dz=Math.sin(angle)
  const core=Math.max(.56,this.radius*(.22+rand()*.55))
  a.p.copy(nozzle.hit)
  a.p.x+=dx*core;a.p.z+=dz*core
  a.p.y=this.ground(a.p.x,a.p.z)+(wet?.16:.054)
  // Neighboring jets merge into one radial outflow. The projected thrust
  // component favors the downrange side during a sideways correction.
  const out=a.velocity.set(dx+(a.p.x-this.hit.x)/this.radius,.0,dz+(a.p.z-this.hit.z)/this.radius)
  out.addScaledVector(this.flow,.84).addScaledVector(this.normal,-out.dot(this.normal)).normalize()
  if(a.fine){
   const speed=(.11+.42*rand())*this.velocity
   a.velocity.multiplyScalar(speed).addScaledVector(this.normal,2.4+rand()*speed*.53)
   a.lifetime=1.42+rand()*2.13
   a.drag=.82+rand()*.71
   a.width=(1.03+rand()*1.34)*(upper?2.45:1.55)
   a.trail=.039
   a.alpha=.132+.166*rand()
   a.shade*=.92
  }else{
   const speed=this.velocity*(.41+.84*rand())
   const lift=wet?.12+rand()*.42:(1.1+rand()*2.03)*RAD+air*rand()*.129
   a.velocity.multiplyScalar(speed).addScaledVector(this.normal,lift*speed)
   a.lifetime=clamp(this.extent*(.73+.54*rand())/speed,.15,wet?.66:1.19)
   a.drag=air*.61
   a.width=(a.soft?.15+rand()*.53:.013+rand()*.052)*(upper?1.52:1)
   a.trail=a.soft?.036+.048*rand():.002+.011*rand()
   a.alpha=a.soft?.057+rand()*.121:.17+rand()*.32
  }
  a.age=0
  a.alpha*=this.energy*(wet?.77:1)*(this.small?1.31:1)
 }
 private advance(a:Parcel,dt:number){
  // Analytic linear drag with a gravitational term. Near the bed, suspended
  // grains are entrained in a rising, expanding gas flow. Larger grains on
  // an airless body follow a ballistic arc.
  const u=a.velocity
  if(a.drag<.001){
   a.p.addScaledVector(u,dt).addScaledVector(this.gravity,.5*dt*dt)
   u.addScaledVector(this.gravity,dt)
  }else{
   const decay=Math.exp(-a.drag*dt),drift=(1-decay)/a.drag
   const target=this.temp.copy(this.wind).addScaledVector(this.gravity,1/a.drag)
   if(a.fine){
    const lift=1-smooth(a.age,0,a.lifetime*.92)
    target.addScaledVector(this.gravity,-lift*.92/a.drag)
    target.y+=lift
   }
   a.p.addScaledVector(u,drift).addScaledVector(target,dt-drift)
   u.multiplyScalar(decay).addScaledVector(target,1-decay)
  }
  a.age+=dt
 }
 private parcels(f:Flight,dt:number,strength:number,initial:boolean){
  const g=this.grains.geometry,{origin,sweep,style}=g.attributes
  let count=0
  for(const a of this.particles){
   if(a.age>=a.lifetime)continue
   a.p.applyQuaternion(this.transport).add(this.shift)
   a.velocity.applyQuaternion(this.transport)
   this.advance(a,dt)
  }
  if(strength>.001){
   const reduced=this.reduced?.matches
   const interval=f.d.water?.41:.41+this.channels.air.value*.99
   const density=(reduced?.45:1)*(.46+.54*strength)
   this.carry+=this.capacity*density*(initial?1:dt/interval)
   const births=Math.min(this.capacity,Math.floor(this.carry))
   this.carry-=Math.floor(this.carry)
   for(let i=0;i<births;i++){
    const a=this.particles[this.next]
    this.next=(this.next+1)%this.capacity
    this.spawn(a,f)
    this.advance(a,this.random()*(initial?a.lifetime:Math.min(dt,a.lifetime)))
   }
  }
  for(const a of this.particles){
   if(a.age>=a.lifetime)continue
   const p=a.p,h=p.y-this.ground(p.x,p.z)
   if(h<(f.d.water?-.3:-.015)){a.age=a.lifetime;continue}
   const age=a.age/a.lifetime
   const alpha=a.alpha*smooth(age,0,.074)*(1-smooth(age,.28,1))
   if(alpha<.001)continue
   const width=a.width*(a.fine?.55+age*1.78:a.soft?.66+age*.88:1)
   origin.setXYZW(count,p.x,p.y,p.z,alpha)
   sweep.setXYZW(count,a.velocity.x*a.trail,a.velocity.y*a.trail,a.velocity.z*a.trail,width)
   style.setXYZ(count,+a.soft,a.phase,a.shade)
   count++
  }
  g.instanceCount=count
  this.grains.visible=count>0
  if(count)origin.needsUpdate=sweep.needsUpdate=style.needsUpdate=true
 }
 private reset(){
  this.carry=this.energy=this.next=this.spent=0
  this.random=seeded(1914)
  this.channels.flow.value=0
  this.group.visible=false
  for(const a of this.particles)a.age=a.lifetime
 }

 update(f:Flight):void{
  const {s,d}=f
  if(s.vehicle==='galactica'||f.jump||s.destroyed||!solid(d.id)||d.height>180||d.height< -2){
   if(this.group.visible)this.reset()
   this.craft=undefined;this.grid=undefined;this.sample=undefined
   return
  }
  // Simulation time fixes the footprint to a rotating
  // surface through camera changes, fast-forward, touchdown and liftoff.
  const dt=f.time-this.time
  let reset=this.craft!==s||f.startCount!==this.lastFlight||d.id!==this.lastBody||
   dt<0||dt>3.7||f.clock<this.clock||this.channels.wet.value!==+d.water
  if(!reset&&dt===0&&f.clock===this.clock)return
  this.frame(f)
  if(!reset){
   this.transport.setFromAxisAngle(d.b.pole,d.b.spin*dt)
   this.shift.copy(this.previous).applyQuaternion(this.transport).sub(s.p).applyQuaternion(this.inverse)
   if(this.shift.length()>180+dt*d.airspeed)reset=true
   this.transport.multiply(this.reference).premultiply(this.inverse)
  }
  if(reset){
   this.reset()
   substrate(d.id,d.water,this.channels.dust.value.set(d.b.color)).convertLinearToSRGB()
   this.transport.identity();this.shift.setScalar(0)
  }
  this.lastFlight=f.startCount;this.lastBody=d.id;this.craft=s
  this.time=f.time;this.clock=f.clock
  this.previous.copy(s.p);this.reference.copy(this.group.quaternion)
  const u=this.channels
  u.wet.value=+d.water
  u.air.value=d.water?0:smooth(Math.log1p(d.air.pressure),Math.log1p(3),Math.log1p(420))
  const elapsed=reset?0:Math.max(0,dt)
  this.hit.applyQuaternion(this.transport).add(this.shift)
  this.normal.applyQuaternion(this.transport);this.flow.applyQuaternion(this.transport)
  const strength=this.intersection(f)
  if(strength>0){
   this.energy=reset?strength:this.energy+(strength-this.energy)*(1-Math.exp(-elapsed*(strength>this.energy?15:6)))
   this.spent=0
  }else{
   this.spent+=elapsed
   this.energy*=Math.exp(-elapsed*5.7)
  }
  if(!this.group.visible&&strength<.001)return
  u.flight.value=Math.sqrt(clamp(s.burn))
  const daylight=smooth(f.e.sunDir(d.id).dot(d.n),-.15,.42)
  u.day.value=.33+.67*daylight
  u.power.value=this.energy
  u.spill.value.set(this.hit.x,this.hit.y,this.hit.z,s.vehicle==='starship'?.073:.14)
  u.flow.value=(u.flow.value+elapsed*Math.min(9,2.8*this.velocity/this.extent)*(this.reduced?.matches ? .27 : 1))%2048
  u.cut.value=this.spent*this.velocity/this.extent
  this.sheet.visible=this.energy>.005&&u.cut.value<1
  if(this.sheet.visible)this.veil(f)
  this.parcels(f,elapsed,strength,reset)
  this.group.visible=this.sheet.visible||this.grains.visible
 }
}
