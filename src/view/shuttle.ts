import {Aeroshell} from './aeroshell'
import {Jets} from './jets'
import {Recovery} from './recovery'
import * as T from 'three'
import {palette,Parts,Palette,P,standard} from './model'
import {v,V,TAU,clamp,smooth,seeded} from '../sim/math'
import {Flight} from '../sim/flight'

function fuselage(p:Parts,m:Palette){
 p.hull([[-10.2,.30,-.20,-.57],[-9.73,.79,.22,-.91],[-8.75,1.14,.64,-1.13]],m.heat,m.heat,m.heat)
 p.hull([[-8.76,1.14,.65,-1.13],[-6.3,1.64,1.2,-1.41],[-4.8,1.88,1.39,-1.47],[-1.95,2.1,1.61,-1.52],[2.25,2.07,1.56,-1.43],[4.4,1.83,1.4,-1.36],[5.3,1.66,1.13,-1.21]],m.tile,m.heat,m.band)
 p.hull([[-7.73,.72,.92,.44],[-5.64,1.48,2.02,.58],[-3.65,1.47,2,.77],[-2.08,1.17,1.65,.85]],m.shadow,m.shadow)
 // Multi-pane pressure windows with a titanium frame
 p.hull([[-7.48,.67,1.083,.69],[-5.65,1.425,2.10,.82],[-3.92,1.38,2.066,.80]],m.glass,m.shadow)
 p.hull([[-5.68,1.468,2.14,.69],[-5.51,1.465,2.14,.73]],m.white,m.shadow)
 p.hull([[-4.62,1.435,2.113,.78],[-3.65,1.489,2.115,.79],[-1.68,1.13,1.63,.88]],m.white,m.white,m.dark)
 p.tube([0,1.09,-7.55],[0,2.125,-5.62],.055,m.white)
 p.box([.085,.06,1.31],[0,2.116,-5.1],m.band)
 p.hull([[-2.0,1.27,1.72,1.23],[-.65,1.37,1.99,1.27],[2.7,1.38,1.89,1.25],[4.36,1.12,1.58,1.11]],m.dark,m.black)
 p.box([2.07,.20,3.98],[0,1.91,.54],m.tile,.08,[.034,0,0])
 p.plane(1.73,.45,[0,2.061,-.63],m.logo,[-Math.PI/2+.034,0,0])
 p.box([2.09,.025,.31],[0,2.015,.52],m.stripe,0,[.034,0,0])
 p.box([2.09,.026,.065],[0,2.007,.79],m.shadow,0,[.034,0,0])
 p.tube([0,1.82,1.66],[0,2.09,1.66],.57,m.shadow,28)
 p.rim([0,2.106,1.66],.51,.045,m.steel,[Math.PI/2,0,0])
 p.tube([0,2.08,1.66],[0,2.117,1.66],.395,m.metal,28)
 p.box([2.94,1.75,1.68],[0,-.045,5.25],m.shadow,.21)
 p.box([2.15,.42,.53],[0,1.29,5.07],m.metal,.06)
 p.box([1.98,.311,.39],[0,1.32,5.17],m.black,.05)
 for(let k=0;k<8;k++)p.box([.132,.236,.066],[k*.233-.81,1.317,5.36],m.dark,0,[.1,0,-.19])
 p.box([1.81,.131,.17],[0,1.57,5.04],m.gold,.021)
 for(let k=0;k<3;k++){
  p.box([.38,.13,.06],[(k-1)*.52,.864,5.773],m.metal,.023)
  p.box([.34,.066,.06],[(k-1)*.52,.876,5.789],m.shadow,.019)
 }
 for(const s of [-1,1]){
  const win=(x:number,y:number,z:number):P=>[x*s,y,z]
  const line=(points:P[],size:number,mat:T.Material)=>{
   for(let j=1;j<points.length;j++)p.tube(points[j-1],points[j],size,mat,6)
  }
  for(let k=0;k<3;k++){
   const off=.14*k
   line([win(.62+off,1.78,4.27),win(.64+off,1.72,4.65),win(.64+off,1.43,4.9),win(.68+off,1.33,5.5),win(1.13+off,1.04,5.62),win(1.57+off,.23,5.32)],.04,k===1?m.copper:m.steel)
  }
  line([win(1.25,1.23,3.8),win(1.65,1.33,4.94),win(1.83,.92,5.26),win(2.49,.72,5.43)],.062,m.shadow)
  line([win(1.36,1.25,3.8),win(1.76,1.26,4.94),win(1.97,.91,5.26),win(2.55,.61,5.41)],.038,m.copper)
  for(const z of [-3.35,-1.97,2.1]){
   p.box([.23,.13,.48],[s*1.53,1.38,z],m.dark,.04)
   p.box([.18,.16,.17],[s*1.53,1.39,z-.056],m.stripe,.024)
  }
 }
 p.box([2.71,1.15,.85],[0,1.03,4.4],m.heat,.14)
 p.box([1.66,.35,1.66],[0,1.73,3.55],m.dark,.10)
 for(let i=0;i<8;i++)p.box([1.48,.078,.079],[0,1.928,2.98+i*.157],m.metal,.018,[.31,0,0])
 for(const z of [-3.61,-2.31]){
  p.box([.7,.14,.56],[0,z===-2.31?1.84:2.08,z],m.band,.04)
 }
 for(const s of [-1,1]){
  p.tube([s*.93,1.52,-7.01],[s*1.35,1.76,-5.54],.046,m.band)
  p.tube([s*1.384,1.71,-5.62],[s*1.4,1.62,-4.58],.045,m.band)
  for(let i=0;i<3;i++){
   const z=-2.56+i*1.67
   p.box([.32,.56,1.52],[s*1.986,.23,z],m.white,.052,[0,0,s*-.34])
   p.box([.33,.16,1.38],[s*2.013,.29,z],m.dark,.024,[0,0,s*-.34])
  }
  for(const z of [-1.25,3.3]){
   p.box([.56,.53,1.44],[s*1.45,1.25,z],m.white,.16)
   for(let i=0;i<3;i++)p.tube([s*1.49,1.50,z-.33+i*.335],[s*1.49,1.553,z-.33+i*.335],.13,m.black,12,.143)
  }
  for(let i=0;i<4;i++){
   p.tube([s*(1.12+i*.055),1.83-i*.05,-.2],[s*(1.12+i*.055),1.74-i*.05,2.43],.04,i===2?m.copper:m.steel,8)
  }
  p.box([.205,.34,1.43],[s*1.03,1.51,4.15],m.white,.045,[.16,0,0])
  p.tube([s*1.28,1.24,4.8],[s*1.28,.815,5.93],.087,m.gold)
  p.box([.53,.29,.45],[s*.64,.77,5.91],m.dark,.052)
  for(let i=0;i<3;i++)p.box([.092,.047,.03],[s*(.46+.16*i),.82,6.14],i===0?m.stripe:m.led)
  // Radar and antennae
  p.tube([s*1.23,1.42,3.81],[s*1.45,2.71,4.25],.043,m.steel,8,.014)
  p.tube([s*1.03,-.21,-8.12],[s*1.11,-.21,-9.41],.035,m.metal,8,.025)
 }
}
function wing(p:Parts,m:Palette,s:number){
 const pt=(x:number,z:number,y=0):P=>[s*x,-.29+(.094*x)+y,z]
 p.wing([pt(1.32,-5.61),pt(2.94,-4.67),pt(7.86,3.31),pt(7.87,5.84),pt(6.43,6.37),pt(1.35,5.08)],.46,m.heat,m.shadow,m.heat)
 p.wing([pt(1.4,-5.17,.085),pt(2.87,-4.32,.085),pt(7.68,3.48,.085),pt(7.67,5.63,.085),pt(6.3,6.09,.085),pt(1.45,4.98,.085)],.12,m.tile,m.band,m.dark)
 const layer=(x:number,z:number,y=.1)=>pt(x,z,y)
 p.wing([layer(4.44,-1.69),layer(5.6,.19),layer(5.66,5.57),layer(4.52,5.28)],.02,m.dark,m.shadow,m.dark)
 for(let i=0;i<9;i++){
   const z=.39+.476*i
   p.wing([layer(4.58,z,.127),layer(5.44,z+.17,.127),layer(5.44,z+.28,.127),layer(4.58,z+.115,.127)],.036,m.metal,m.shadow,m.metal)
 }
 p.wing([layer(6.96,2.33),layer(7.36,2.96),layer(7.36,5.72),layer(6.96,5.84)],.02,m.stripe,m.mart,m.dark)
 p.wing([layer(6.62,1.79),layer(6.72,1.93),layer(6.72,5.96),layer(6.62,5.98)],.02,m.heat,m.dark,m.heat)
 for(const x of [6.24,6.49,7.3]){
  p.box([.11,.20,.64],pt(x,5.72,-.03),m.band,.04)
 }
 p.box([.26,.43,2.52],pt(7.84,4.67,-.16),m.dark,.085)
 p.box([.16,.22,1.27],pt(7.91,4.25,-.11),m.white,.046)
 p.ball(pt(7.87,3.32,-.12),.112,s===1?m.green:m.red)
 p.ball(pt(7.84,5.86,-.11),.089,m.lamp)
 // Canted vertical stabilizers
 const side=(x:number,y:number,z:number):P=>[s*(5.72+y*.405+x),y+.22,z]
 const a=side(0,0,1.03),b=side(0,2.9,4.34),c=side(0,2.9,5.74),d=side(0,0,5.98)
 const a1=side(-.16,0,1.03),b1=side(-.10,2.9,4.34),c1=side(-.10,2.9,5.74),d1=side(-.16,0,5.98)
 p.face([a,b,c,d],m.tile,v(s));p.face([a1,b1,c1,d1],m.tile,v(-s))
 p.face([a,b,b1,a1],m.heat,v(0,1,-1));p.face([d,c,c1,d1],m.dark,v(0,0,1))
 p.face([b,c,c1,b1],m.stripe,v(0,1))
 for(const o of [-.175,.012]){
  const ext=v(s*Math.sign(o))
  p.face([side(o,1.94,3.25),side(o,2.9,4.34),side(o,2.9,5.74),side(o,1.94,5.8)],m.heat,ext)
  p.face([side(o,1.47,2.73),side(o,1.80,3.11),side(o,1.80,5.83),side(o,1.47,5.85)],m.stripe,ext)
 }
 p.box([.32,.24,1.14],side(-.09,2.92,5.13),m.heat,.05)
 p.ball(side(-.08,2.93,5.74),.079,s===1?m.green:m.red)
 p.box([.39,.33,3.82],pt(5.71,3.74,.22),m.band,.105)
 // Hinges, flaperon seals, warning panels and insulation seams
 p.wing([layer(5.91,4.98,.128),layer(7.7,4.87,.128),layer(7.7,4.94,.128),layer(5.91,5.045,.128)],.04,m.shadow,m.dark,m.dark)
 for(let k=0;k<5;k++)p.box([.084,.055,.15],pt(6.068+k*.34,5.16-k*.025,.145),m.metal,.016)
 p.box([.85,.042,.56],pt(6.27,3.80,.123),m.band,.006,[0,0,s*.094])
 // The warning plate sits in a shallow rebate in its frame. Preserve
 // the face height while keeping the two back surfaces separate.
 p.box([.745,.016,.466],pt(6.27,3.80,.142),m.white,.005,[0,0,s*.094])
 for(let k=0;k<8;k++)p.box([.067,.07,.224],pt(6.09+k*.072,3.805,.13),k%2?m.shadow:m.stripe,.008,[0,.314,0])
 // Outboard integrated propellant tanks and thermal blankets
 const x=s*3.23
 p.hull([[-4.74,.37,.11,-.68],[-3.91,.80,.69,-.99],[-2.55,1.02,1.01,-1.22],[-2.23,1.07,1.09,-1.28]],m.heat,m.heat,m.shadow,x)
 p.hull([[-4.28,.61,.52,-.82],[-3.28,.884,.93,-1.01],[-2.15,1.09,1.17,-1.30],[3.32,1.225,1.31,-1.34],[4.65,1.15,1.18,-1.21]],m.tile,m.heat,m.band,x)
 p.hull([[-1.95,1.11,1.20,-1.31],[-1.49,1.14,1.218,-1.315]],m.stripe,m.shadow,m.stripe,x)
 p.hull([[2.76,1.23,1.337,-1.345],[3.14,1.24,1.343,-1.345]],m.heat,m.shadow,m.heat,x)
 p.hull([[3.28,1.24,1.344,-1.345],[3.47,1.24,1.331,-1.32]],m.stripe,m.heat,m.stripe,x)
 p.box([1.20,.12,2.01],[x,1.258,.71],m.white,.05,[-.021,0,0])
 p.plane(1.46,.46,[x,1.323,.71],m.id,[-Math.PI/2,-Math.PI*.5,0])
 for(const k of [-1,1]){
  p.tube([x+.77*k,1.01,-1.33],[x+.83*k,1.12,2.62],.052,m.metal)
  for(const z of [-1.25,1.45,2.43])p.box([.132,.124,.25],[x+.81*k,1.089+(z-.7)*.03,z],m.band,.025)
 }
 p.box([1.11,.13,1.11],[x,1.263,4.01],m.shadow,.058)
 for(let j=0;j<6;j++)p.box([1,.076,.073],[x,1.341,3.60+j*.156],m.steel,.018,[.31,0,0])
 p.tube([x,0,4.33],[x,0,5.29],1.09,m.dark,24,1.13)
 p.tube([x,0,4.81],[x,0,5.14],1.133,m.white,24,1.159)
 p.rim([x,0,5.15],1.12,.059,m.metal)
 for(let i=0;i<10;i++){
  const phi=i*TAU/10
  p.tube([x+1.04*Math.cos(phi),1.04*Math.sin(phi),5.15],[x+.65*Math.cos(phi),.65*Math.sin(phi),5.82],.068,i%2?m.metal:m.gold,8)
 }
}

function bell(p:Parts,m:Palette,x:number,y:number,z:number,r:number,core:T.Material){
 const pt=(d:number,a=0,w=0):P=>[x+Math.cos(a)*w*r,y+Math.sin(a)*w*r,z+d*r]
 p.tube(pt(-2.01),pt(-1.28),r*.57,m.steel,24,r*.58,true)
 p.tube(pt(-1.89),pt(-1.45),r*.60,m.copper,24,r*.60,true)
 p.rim(pt(-1.8),r*.59,r*.036,m.gold)
 p.rim(pt(-1.54),r*.62,r*.06,m.metal)
 p.tube(pt(-1.54),pt(-1.14),r*.53,m.dark,32,r*.75,true)
 p.tube(pt(-1.14),pt(0),r*.75,m.shadow,36,r,true)
 p.rim(pt(-1.15),r*.744,r*.044,m.copper)
 p.rim(pt(-.90),r*.797,r*.041,m.metal)
 for(let i=0;i<32;i++){
  const a=i/32*TAU
  p.tube(pt(-1.13,a,.745),pt(-.029,a,.991),r*.024,i%4===0?m.steel:m.metal,5,r*.018)
 }
 p.rim(pt(-.34),r*.919,r*.028,m.copper)
 p.rim(pt(-.17),r*.957,r*.032,m.steel)
 p.rim(pt(0),r*.982,r*.049,m.metal)
 p.rim(pt(-.004),r*.923,r*.023,m.dark)
 // Recessed bell and throat. The inner divergent section is a smooth lathe.
 const contour=[[.94,.004],[.905,-.16],[.864,-.32],[.80,-.54],[.72,-.78],[.626,-1.03],[.52,-1.21],[.41,-1.345],[.30,-1.435],[.22,-1.49],[.19,-1.56]]
 const inside=new T.LatheGeometry(contour.map(([w,d])=>new T.Vector2(w*r,d*r)),48)
 inside.rotateX(Math.PI/2)
 p.record(inside,m.liner,[x,y,z])
 p.tube(pt(-1.6),pt(-1.53),r*.20,core,32)
 p.rim(pt(-1.41),r*.31,r*.019,m.shadow)
 p.rim(pt(-.824),r*.687,r*.011,m.metal)
 p.rim(pt(-.322),r*.863,r*.009,m.metal)
 for(let k=0;k<4;k++){
  const a=TAU*(k+.5)/4
  p.tube(pt(-1.42,a,.57),pt(-.4,a,.967),.041*r,m.metal,6)
  p.tube(pt(-1.18,a,.82),pt(-.44,a,.96),.029*r,m.copper,6)
  p.tube(pt(-.41,a,.967),pt(-.36,a,.952),.055*r,m.steel,8)
 }
 for(let i=0;i<18;i++){
  const a=TAU*i/18
  p.tube(pt(-.10,a,.994),pt(-.052,a,1.005),.033*r,i%3?m.metal:m.copper,6)
 }
 p.rim(pt(-.025),r*.951,r*.011,m.copper)
}
function radialSprite(){
 const c=document.createElement('canvas');c.width=c.height=128
 const ctx=c.getContext('2d')!,g=ctx.createRadialGradient(64,64,0,64,64,64)
 for(const [w,a] of [[0,1],[.14,.77],[.36,.32],[.56,.087],[1,0]])g.addColorStop(w,'rgba(255,255,255,'+a+')')
 ctx.fillStyle=g;ctx.fillRect(0,0,128,128)
 return new T.CanvasTexture(c)
}
const exhaustVertex=`
 varying vec2 vUv;
 varying float edge;
 void main(){
  vUv=uv;
  vec4 vp=modelViewMatrix*vec4(position,1.);
  edge=abs(dot(normalize(normalMatrix*normal),normalize(vp.xyz)));
  gl_Position=projectionMatrix*vp;
 }`
const exhaustFragment=`
 uniform float flame;
 uniform float time;
 uniform float plume;
 varying vec2 vUv;
 varying float edge;
 void main(){
   float z=1.-vUv.y;
   float wisps=sin(vUv.x*62.83+z*2.+time*4.)*.057+sin(vUv.x*150.8-time*14.)*.076;
   float cells=sin(z*22.-time*2.)*.13+.88;
   float val=(cells+wisps)*pow(1.-z,2.1)*pow(edge,.45)*flame;
   vec3 col=mix(vec3(.123,.36,.95),vec3(.85,.96,1.),exp(-z*12.)*.96);
   col=mix(col,vec3(1.,.51,.19),plume*.67);
   gl_FragColor=vec4(col,val);
 }`
function legs(p:Parts,m:Palette){
 for(let i=0;i<4;i++){
  const angle=i*TAU/4+TAU/8
  const to=(r:number,z:number,a=angle):P=>[r*Math.cos(a),r*Math.sin(a),z]
  const foot=to(6.7,9.55)
  p.tube(to(2.71,4.36),to(5.45,7.92),.186,m.white)
  p.tube(to(5.45,7.92),foot,.129,m.steel)
  p.tube(to(5.39,7.83),to(5.7,8.24),.225,m.gold)
  p.tube(to(2.54,5.55,angle+.33),to(5.39,7.83),.071,m.metal)
  p.tube(to(2.54,5.55,angle-.33),to(5.39,7.83),.071,m.metal)
  p.ball(foot,.22,m.dark)
  p.tube(to(6.7,9.54),to(6.7,9.8),.37,m.shadow,12,.84)
  p.rim(to(6.7,9.73),.72,.071,m.gold)
 }
}
export class Shuttle{
 group=new T.Group()
 hull=new T.Group()
 main=new T.Group()
 landing=new T.Group()
 shield:Aeroshell
 recovery=new Recovery(this.hull)
 jets:Jets
 engines:{jet:T.Mesh,halo:T.Sprite,r:number}[]=[]
 lights:T.Sprite[]=[]
 core=new T.MeshBasicMaterial({color:0x274358})
 flames=new T.ShaderMaterial({vertexShader:exhaustVertex,fragmentShader:exhaustFragment,uniforms:{flame:{value:0},time:{value:0},plume:{value:0}},transparent:true,side:T.DoubleSide,depthWrite:false,blending:T.AdditiveBlending})
 constructor(){
  const m=palette(),p=new Parts(),glow=radialSprite()
  fuselage(p,m)
  for(const s of [-1,1]){
   wing(p,m,s)
   for(const [pos,color] of [[[7.87*s,.33,3.32],s===1?0x25ff9b:0xff1521],[[7.83*s,.4,5.98],0xb8e6ff],[[6.815*s,3.147,5.82],s===1?0x1cfb9f:0xff3021]] as [P,number][]){
    const spr=new T.Sprite(new T.SpriteMaterial({map:glow,color,transparent:true,depthWrite:false,blending:T.AdditiveBlending,toneMapped:false}))
    spr.position.set(...pos);spr.scale.setScalar(1.05);this.hull.add(spr);this.lights.push(spr)
   }
  }
  for(const [x,y,z,r] of [[-3.23,0,7.48,1.22],[3.23,0,7.48,1.22],[-.784,-.178,7.04,.73],[.784,-.178,7.04,.73]]){
   bell(p,m,x,y,z,r,this.core)
   const jet=new T.Mesh(new T.CylinderGeometry(.70,1.45,1,32,1,true),this.flames)
   jet.position.set(x,y,z);jet.rotation.x=-Math.PI*.5
   jet.geometry.translate(0,-.5,0)
   const halo=new T.Sprite(new T.SpriteMaterial({color:0x58a7ff,map:glow,transparent:true,depthWrite:false,blending:T.AdditiveBlending,toneMapped:false}))
   halo.position.set(x,y,z+.08)
   this.hull.add(jet,halo)
   this.engines.push({jet,halo,r})
  }
  p.finish(this.main)
  this.jets=new Jets(this.hull,p,m)
  legs(p,m);p.finish(this.landing)
  this.shield=new Aeroshell(p,m)
  this.hull.add(this.main,this.landing,this.shield.group)
  this.group.add(this.hull,this.recovery.group)
 }
 async contactLighting(){
  try{
   const res=await fetch(import.meta.env.BASE_URL+'maps/pl01.ao')
   if(!res.ok)return
   const occlusion=new Uint8Array(await res.arrayBuffer())
   const attributes=this.main.children.map(obj=>(obj as T.Mesh).geometry.attributes.color).filter(Boolean)
   if(occlusion.length!==attributes.reduce((n,a)=>n+a.count,0))return
   let i=0
   for(const color of attributes){
    for(let k=0;k<color.count;k++){
     const a=occlusion[i++]/255
     color.setXYZ(k,a,a,a)
    }
    color.needsUpdate=true
   }
  }catch{ /* Direct lights and shadow maps still work without the occlusion bake. */ }
 }
 update(f:Flight,first:boolean,target=false){
  const s=f.s
  this.group.visible=!target
  this.hull.visible=!first
  this.hull.quaternion.copy(s.q)
  this.landing.visible=s.gear>.015;this.landing.scale.set(.36+.64*s.gear,.36+.64*s.gear,.56+.44*s.gear)
  this.shield.update(s.shield,s.skin)
  this.recovery.update(f)
  this.jets.update(f)
  this.hull.position.setScalar(0)
  const firing=Math.sqrt(s.burn)
  const flare=clamp(firing*1.4)
  const heat=clamp(s.heat/1.1e6)
  this.core.color.setRGB(.003+flare,.005+flare*1.7,.01+flare*2.7)
  const flicker=1+.046*Math.cos(f.clock*62)+.025*Math.cos(f.clock*115)
  this.flames.uniforms.flame.value=firing*1.28
  this.flames.uniforms.time.value=f.clock
  this.flames.uniforms.plume.value=clamp(f.d.air.pressure/22000)
  for(const {jet,halo,r} of this.engines){
   jet.visible=s.burn>.004;jet.scale.set(r,(firing*10.4+.12)*r*flicker,r)
   halo.material.opacity=(.103+flare*1.34)*(1-heat)
   halo.scale.setScalar((3.38+flare*4.85)*r*flicker)
  }
  this.lights.forEach((s,i)=>s.material.opacity=i%3===1?((f.clock%1.45)<.12?1:.13):.81)
 }
}
