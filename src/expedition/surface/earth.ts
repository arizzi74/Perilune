import * as T from 'three'
import {seeded,TAU} from '../../sim/math'
import {kind,local,site,type Layout,type P,type Point} from './batch'
import type {Lighting} from './material'
import {relay} from './stations'
import {metropolis} from './city'

function house(l:Layout,p:Point,w:number,h:number,d:number,tower=false){
 const {rock:g,rand,height}=l,{x,z}=p,y=height(x,z)
 const plaster=[0xd4c09c,0xcca27b,0xcdb596,0xd3cabb,0xaf8468][Math.floor(rand()*5)]
 const roof=[0x8c4a34,0x69362b,0xb35e41,0x9b523a][Math.floor(rand()*4)]
 const foundation=Math.max(2.1,h*.3)
 g.tint(plaster,1,kind.rock).box(x,y+(h-foundation)*.5,z,w,h+foundation,d)
 const e=y+h,r=e+(tower?w*.92:d*.23),a=w*.54,b=d*.54
 const A:P=[x-a,e,z-b],B:P=[x-a,e,z+b],C:P=[x+a,e,z+b],D:P=[x+a,e,z-b]
 const f:P=[x-a*.68,r,z],k:P=[x+a*.68,r,z]
 if(tower){
  g.tint(0x93755a,1,kind.rock).box(x,e-4,z,w*1.17,.54,d*1.17)
  const point:P=[x,r,z]
  g.tint(roof).tri(A,B,point);g.tri(B,C,point);g.tri(C,D,point);g.tri(D,A,point)
  for(const s of [-1,1]){
   g.tint(0x231e21).box(x+s*w*.5,e-2,z,.17,2.52,1.96)
   g.tint(0x231e21).box(x,e-2,z+s*d*.5,1.96,2.52,.17)
  }
  g.tint(0x434956,1,kind.metal).tube([x,r-.21,z],[x,r+1.93,z],.086,.034)
 }else{
  g.tint(roof).quad(B,C,k,f);g.quad(D,A,f,k);g.tri(C,D,k);g.tri(A,B,f)
  g.tint(plaster).box(x+.23*w,r-.79,z-.12*d,.83,2.76,.81)
  for(const side of [-1,1]){
   for(let j=0;j<3;j++){
    const u=x+(j-1)*w*.29
    g.tint(0x1e363d,1,kind.window).box(u,e-1.42,z+side*d*.5,w*.12,1.67,.164)
   }
  }
 }
 l.field.building(x,z,w,d)
}

function skyline(l:Layout,bearings:number[]){
 const {rock:g,height,rand}=l
 const village=local(l,161,9)
 site(l,'village','Hillside village',village,21)
 for(let i=0;i<19;i++){
  const a=TAU*i/19,d=22+rand()*34
  house(l,{x:village.x+d*Math.cos(a),z:village.z+d*Math.sin(a)},7+rand()*6,4+rand()*5.4,6+rand()*5)
 }
 house(l,village,5.6,21,5.7,true)
 house(l,{x:village.x+9,z:village.z-2},11,10,19)
 // Distant farmsteads occur in hamlets along the hillside contours.
 const settlements=seeded(8261)
 for(let i=0;i<(l.small?20:35);i++){
  const u=(settlements()-.52)*4.3
  const p=local(l,610+settlements()**1.42*2190,0,l.bearing+u)
  const count=3+Math.floor(settlements()*13)
  // Keep the surveyed street layout as the terrain gains detail. The
  // orientation from nearly flat triangles can otherwise swing wildly.
  const orientation=bearings[i]??=Math.atan2(height(p.x+30,p.z)-height(p.x-30,p.z),
   height(p.x,p.z+30)-height(p.x,p.z-30))
  const dx=Math.cos(orientation),dz=-Math.sin(orientation)
  for(let k=0;k<count;k++){
   const across=(k%3-1)*23+settlements()*7,along=Math.floor(k/3)*31+settlements()*9
   const x=p.x+along*dx+across*dz,z=p.z+along*dz-across*dx,y=height(x,z)
   const a=6+settlements()*7,b=4+settlements()*4.1
   l.field.building(x,z,a*2,b*2,orientation)
   const h=5+settlements()**1.3*8,r=.49*b
   const point=(u:number,v:number,t=0):P=>[x+dx*u+dz*v,y+h+t,z+dz*u-dx*v]
   g.tint(0xb69d7f,.73+settlements()*.47,kind.window).box(x,y+(h-7)*.5,z,2*a,h+7,2*b,orientation)
   g.tint(settlements()>.31?0x854531:0x5c4239)
   for(const s of [-1,1]){
    g.quad(point(-a,b*s),point(a,b*s),point(a*.78,0,r),point(-a*.78,0,r))
    g.tri(point(s*a,b),point(s*a,-b),point(s*a*.78,0,r))
   }
  }
 }
}

function crown(l:Layout,center:P,width:number,h:number,tone:number,n:number){
 const {rock:g,rand}=l
 const [x,y,z]=center
 const start=g.count
 const base:P=[x,y-h*.51,z],top:P=[x+width*.11,y+h*.89,z-width*.14]
 const rim:P[]=[],cap:P[]=[]
 for(let i=0;i<n;i++){
  const a=TAU*i/n
  const r=width*(.72+rand()*.44)
  const u=Math.cos(a)*r,w=Math.sin(a)*r
  rim.push([x+u,y+h*(rand()-.66)*.42,z+w])
  cap.push([x+u*.72,y+h*(.38+rand()*.41),z+w*.72])
 }
 for(let i=0;i<n;i++){
  const j=(i+1)%n
  g.tint(tone,.34+.21*rand(),kind.leaf).tri(base,rim[i],rim[j])
  g.tint(tone,.62+.45*rand(),kind.leaf).quad(rim[i],cap[i],cap[j],rim[j])
  g.tint(tone,1.09+.32*rand(),kind.leaf).tri(cap[j],cap[i],top)
 }
 // Clusters around the rim break up the silhouette at eye level.
 // Their alpha test comes from the same wind-blown noise as the crown.
 const outer=n>4?(l.small?6:11):0
 for(let i=0;i<outer;i++){
  const a=i*TAU/outer+rand()*.21
  const dx=Math.cos(a),dz=Math.sin(a)
  const cx=x+.83*width*dx,cy=y+h*(rand()-.27)*.73,cz=z+.83*width*dz
  const rx=dz*width*.61,rz=-dx*width*.61,up=h*(.49+.32*rand())
  const tx=width*.43*dx,tz=width*.43*dz
  g.tint(tone,.63+rand()*.66,kind.sprig).quad(
   [cx-rx,cy-up,cz-rz],[cx+rx,cy-up,cz+rz],
   [cx+rx+tx,cy+up,cz+rz+tz],[cx-rx+tx,cy+up,cz-rz+tz])
 }
 g.crown(start,center,width/h)
}
function tree(l:Layout,x:number,z:number,h:number,near:boolean,conifer=false){
 const {rock:g,height,rand}=l
 const y=height(x,z),r=h*(near?.021:.035)
 const tone=(conifer?[0x355033,0x36472a,0x2d4d32,0x334834]:
  [0x657635,0x697b39,0x496b32,0x3f5824,0x59682a,0x77904b])[Math.floor(rand()*(conifer?4:6))]
 const lean=(rand()-.44)*.67
 g.tint(0x5d4332,.76+rand()*.28).tube([x,y-h*.16,z],[x+lean,y+h*.82,z],r,r*.48,near?7:4,false)
 l.field.block(x,z,r*1.27)
 if(conifer){
  const n=near?5:3
  for(let i=0;i<n;i++){
   const k=i/n,center:P=[x+lean*(.17+.77*k),y+h*(.21+k*.72),z]
   crown(l,center,h*(.154-.102*k),h*(.35-.13*k),tone,near?6:4)
  }
 }else if(near){
  const count=l.small?5:8
  for(let i=0;i<count;i++){
   const phase=2.397*i,k=i/count
   const reach=(.22-.10*k)*h
   const point:P=[x+lean*k+Math.cos(phase)*reach,y+h*(.56+.33*k),z+Math.sin(phase)*reach]
   g.tint(0x594631).tube([x+lean*k,y+h*(.23+.46*k),z],point,r*.52,r*.089,5,false)
   crown(l,point,h*(.146+.081*rand()),h*(.16+.14*rand()),tone,6)
  }
  crown(l,[x+lean,y+h*.86,z],h*.27,h*.29,tone,7)
 }else crown(l,[x,y+h*.61,z],h*.315,h*.47,tone,6)
}

export function foothills(l:Layout,bearings:number[]=[]){
 const {rand}=l
 if(l.landmark==='city'){
  metropolis(l)
  if(l.level>=2)return
  for(const s of [-1,1])for(let i=0;i<16;i++){
   const z=-28-13.2*i
   if(s>0&&i>=2&&i<=4)continue
   tree(l,l.x+27*s,l.z+z,5.7+rand()*2.9,true)
  }
  for(let i=0;i<(l.small?102:209);i++){
   const side=i%2?1:-1,x=(31+rand()*47)*side,z=rand()*345-237
   if(Math.abs(z)<18||Math.hypot(x-55,z+63)<21||Math.hypot(x+38,z+72)<7)continue
   tree(l,l.x+x,l.z+z,7+rand()*11,false)
  }
  return
 }
 const station={x:l.x+37,z:l.z-34}
 site(l,'mast','Weather station',station,5)
 relay(l,station)
 if(l.landmark==='alps')return
 const orchard={x:l.x-23,z:l.z-22}
 site(l,'grove','Woodland edge',orchard,9)
 const upland=Math.abs(l.latitude)>1.07||l.height(0,0)>2710
 if(!upland)skyline(l,bearings)
 if(l.level>=2)return
 const n=l.small?36:62
 if(l.height(0,0)>3550||Math.abs(l.latitude)>1.31)return
 for(let i=0;i<n;i++){
  const a=rand()*TAU,d=18+rand()**1.21*97
  const x=i===0?orchard.x:l.x+d*Math.cos(a),z=i===0?orchard.z:l.z+d*Math.sin(a)
  const forward=(x-l.x)*Math.cos(l.bearing)-(z-l.z)*Math.sin(l.bearing)
  const side=(x-l.x)*Math.sin(l.bearing)+(z-l.z)*Math.cos(l.bearing)
  // Keep the near approach and the view from the hatch open.
  if(Math.abs(x-l.x-10)<19&&z-l.z<22&&z-l.z>-48||Math.abs(side)<12&&forward<4&&forward> -98||
    Math.hypot(x-station.x,z-station.z)<10)continue
  tree(l,x,z,4.44+rand()*10.7,true,upland||rand()<.31)
 }
 const stand=l.small?232:431
 for(let i=0;i<stand;i++){
  const a=rand()*TAU,d=115+rand()**1.47*324
  const x=l.x+d*Math.cos(a),z=l.z+d*Math.sin(a)
  if(d<260&&Math.abs(a-l.bearing)<.51)continue
  tree(l,x,z,8.35+rand()*15.9,false,upland||rand()>.72)
 }
}

// Tussocks have articulated, tapered blades. Each wind displacement is
// weighted by height above its own root, which remains fixed to the mesh.
const leafVertex=`
 attribute vec4 rooted;
 attribute vec3 blade;
 uniform float grTime,grWind,grMotion;
 uniform vec3 grSun;
 varying float shade;
 varying float bright;
 varying float ground;
 void main(){
  float phase=rooted.w*23.42;
  vec3 p=position*vec3(.86+blade.x,blade.y,.86+blade.x);
  float ca=cos(phase),sa=sin(phase);
  p.xz=mat2(ca,sa,-sa,ca)*p.xz;
  p+=rooted.xyz;
  float t=grTime*1.78;
  float breeze=sin(t+.42*p.x+.16*p.z)+.49*sin(t*1.79+.33*p.z+phase);
  p.x+=position.y*position.y*(.14+.67*grWind)*grMotion*(.51+breeze);
  p.z+=position.y*position.y*(.17+.34*grWind)*grMotion*sin(t+.72*p.x);
  vec4 cam=modelViewMatrix*vec4(p,1.);
  gl_Position=projectionMatrix*cam;
  shade=.45+.36*rooted.w+.38*blade.z;
  bright=.61+.37*max(0.,dot(grSun,normalize(vec3(ca,.86,sa))));
  ground=clamp(position.y*3.97,.0,1.);
 }`
const leafFragment=`
 uniform float grDay,grWind;
 varying float shade;
 varying float bright;
 varying float ground;
 void main(){
  vec3 tip=mix(vec3(.124,.232,.057),vec3(.678,.589,.279),clamp((shade-.38)*.94,.0,1.));
  vec3 color=mix(vec3(.106,.151,.059),tip,ground);
  gl_FragColor=vec4(color*(.29+1.31*grDay)*(.44+.68*bright)*(1.-.18*grWind),1.);
 }`
export function meadow(l:Layout,u:Lighting){
 const g=new T.InstancedBufferGeometry()
 const rand=seeded(61079)
 const vertices:number[]=[],roots:number[]=[],seed:number[]=[]
 const blades=l.small?6:8
 for(let i=0;i<blades;i++){
  const x=(rand()-.5)*.492,z=(rand()-.5)*.44
  const a=rand()*TAU,w=.012+.014*rand(),h=.139+rand()*.23
  const r=w*Math.cos(a),s=w*Math.sin(a)
  vertices.push(x-r,-.033,z-s,x+r,-.033,z+s,x+h*Math.sin(a)*.33,h,z+h*Math.cos(a)*.33)
 }
 const count=l.small?3880:7810
 let cx=0,cz=0,patch=0
 for(let i=0;i<count;i++){
  if(i%9===0){
   const a=rand()*TAU,d=7.6+rand()**1.74*81
   cx=l.x+d*Math.cos(a);cz=l.z+d*Math.sin(a);patch=rand()
  }
  const a=rand()*TAU,d=rand()**.62*(.54+patch*1.2)
  const x=cx+d*Math.cos(a),z=cz+d*Math.sin(a)
  if(x*x+z*z<44)continue
  if(l.landmark==='city'&&(Math.abs(x)<22||Math.abs(z)<17))continue
  roots.push(x,l.height(x,z),z,rand())
  seed.push(rand(),.58+rand()*.84+patch*.47,.49*patch+.51*rand())
 }
 g.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
 g.setAttribute('rooted',new T.InstancedBufferAttribute(new Float32Array(roots),4))
 g.setAttribute('blade',new T.InstancedBufferAttribute(new Float32Array(seed),3))
 g.instanceCount=roots.length/4
 const material=new T.ShaderMaterial({uniforms:u,vertexShader:leafVertex,fragmentShader:leafFragment,side:T.DoubleSide})
 const mesh=new T.Mesh(g,material)
 mesh.name='Wind in meadow grass';mesh.frustumCulled=false
 return mesh
}

// Distant stands follow the relief all the way to the skyline. A small
// crossed-canopy mesh per tree avoids thousands of independent draws.
export function forest(l:Layout,u:Lighting){
 const rand=seeded(92213)
 const trunk:number[]=[],choice:number[]=[],pos:number[]=[],uv:number[]=[]
 const g=new T.InstancedBufferGeometry()
 for(let i=0;i<3;i++){
  const a=i*Math.PI*.5,dx=Math.cos(a),dz=Math.sin(a)
  for(const [x,y] of [[-1,0],[1,0],[-1,1],[-1,1],[1,0],[1,1]]){
   if(i===2)pos.push(x,.709,2*y-1)
   else pos.push(x*dx,y,x*dz)
   uv.push(x,y)
  }
 }
 const groups=l.small?78:133
 for(let b=0;b<groups;b++){
  const a=rand()*TAU,r=323+rand()**1.67*1060
  const p=local(l,r,0,a)
  const species=rand(),range=54+rand()*133
  const count=36+Math.floor(range*.53)
  for(let i=0;i<count;i++){
   const k=i*2.39+rand()*.83,d=range*rand()**.67
   const x=p.x+Math.cos(k)*d,z=p.z+Math.sin(k)*d
   // Exclusions belong to the survey origin. Moving one tree across
   // the cutoff would otherwise reseed all subsequent stands.
   if(Math.hypot(x-l.x,z-l.z)<265)continue
   const h=(9+rand()*17)*(.89+.14*Math.sin(a))
   l.field.block(x,z,h*.023)
   trunk.push(x,l.height(x,z)-h*.093,z,h)
   choice.push(rand(),rand(),species>.57||Math.abs(l.latitude)>1.02?1:0)
  }
 }
 g.setAttribute('position',new T.Float32BufferAttribute(pos,3))
 g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
 g.setAttribute('rooted',new T.InstancedBufferAttribute(new Float32Array(trunk),4))
 g.setAttribute('variety',new T.InstancedBufferAttribute(new Float32Array(choice),3))
 g.instanceCount=trunk.length/4
 const vertexShader=`
  attribute vec4 rooted;
  attribute vec3 variety;
  uniform vec3 grSun;
  varying vec2 leaf;
  varying vec4 plant;
  varying vec3 fog;
  varying float top;
  void main(){
   vec3 p=position;
   float a=3.14*variety.x,ca=cos(a),sa=sin(a);
   p.xz=mat2(ca,sa,-sa,ca)*p.xz;
   top=step(.02,p.y)*step(p.y,.92);
   p.xz*=mix(.523,.273,variety.z);
   p.y+=top*(.09*variety.x-.28*variety.z);
   vec4 cam=modelViewMatrix*vec4(p*rooted.w+rooted.xyz,1.);
   gl_Position=projectionMatrix*cam;
   leaf=uv;
   plant=vec4(variety,dot(grSun,normalize(vec3(p.x,.29,p.z))));
   fog=cam.xyz;
  }`
 const fragmentShader=`
  varying vec2 leaf;
  varying vec4 plant;
  varying vec3 fog;
  varying float top;
  uniform sampler2D grNoise;
  uniform float grDay,grFlash,grFade;
  uniform vec3 grHaze;
  uniform vec4 grFog;
  void main(){
   if(grFade<.995&&fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))>grFade)discard;
   vec2 t=leaf+plant.xy*9.;
   float n=texture2D(grNoise,t*.0193).r;
   float branches=texture2D(grNoise,t*.06321).g;
   float bark=texture2D(grNoise,t*vec2(.176,.099)).b;
   float edge=.157*(n-.5)+.172*(branches-.5)+.081*(bark-.5);
   float roundTop=length((leaf-vec2(.0,.61))*vec2(.47,1.11))-.401;
   float tier=.051*sin(leaf.y*49.+plant.x*4.+n);
   float evergreen=max(.113-leaf.y,abs(leaf.x)*.44+leaf.y*.586-.568+tier);
   float tree=mix(mix(roundTop,evergreen,plant.z),length((leaf-.5*vec2(0.,1.))*vec2(.45,.94))-.401,top);
   bool wood=top<.5&&abs(leaf.x)<.039&&leaf.y<.56;
   if(!wood&&tree>edge)discard;
   float sun=.36+.37*plant.w+.44*leaf.y+.31*n+.12*top;
   vec3 pine=vec3(.096,.178,.121),oak=vec3(.185,.276,.119);
   vec3 c=mix(oak,pine,plant.z)*(.74+.52*plant.x)*(.78+.46*branches);
   if(wood&&tree>edge)c=vec3(.113,.084,.052);
   vec3 color=c*sun*(.16+.84*grDay+.18*grFlash);
   float haze=1.-exp(-length(fog)*grFog.w*1.27);
   gl_FragColor=vec4(mix(color,grHaze,haze),1.);
  }`
 const mat=new T.ShaderMaterial({uniforms:u,vertexShader,fragmentShader,side:T.DoubleSide})
 const mesh=new T.Mesh(g,mat)
 mesh.frustumCulled=false;mesh.name='Wooded slopes'
 return mesh
}
