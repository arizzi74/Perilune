import * as T from 'three'
import {type Site} from './site'
import {plumes} from './weather'
import {type P,tau,polar} from './forms'
import vert from '../imperial-vault.vert?raw'
import dome from '../imperial-vault.frag?raw'
import ray from '../imperial-beam.frag?raw'

const u=<A>(value:A)=>({value})
const Y=new T.Vector3(0,1,0)
const wall=0x32383d,ivory=0xffeed9,amber=0xff8a30,steel=0x7d817f
// The sealed plenum is the real ceiling. A translucent display in its
// underside reproduces the sky outside, including the local solar time.
export class MachineVault{
 readonly observer=new T.Vector3()
 readonly conditions=new T.Vector2()
 readonly ducts:T.Mesh[]=[]
 private readonly uniforms
 constructor(readonly site:Site,map:T.Texture,sun:T.Vector3){
  const flags=this.uniforms={eye:u(this.observer),randomMap:u(map),weather:u(this.conditions)}
  const layer=new T.ShaderMaterial({vertexShader:vert,fragmentShader:dome,side:T.DoubleSide,
   uniforms:{...flags,toSun:u(sun),haze:u(new T.Color(0x39505c))}})
  const lathe=new T.LatheGeometry([
   new T.Vector2(112,700),new T.Vector2(3350,700),new T.Vector2(3350,540),
   new T.Vector2(3280,418),new T.Vector2(3340,-235),new T.Vector2(3318,-468),
   new T.Vector2(0,-468)
  ],160)
  const skin=new T.Mesh(lathe,layer)
  skin.name='Cloud glass, basalt vault and buried lake'
  site.group.add(skin)
  const {alloy:m,lamps:l}=site
  // The cut edge of the sky panels shows the scale of the lift throat.
  m.turn(steel,0,0,0,[[701,188],[686,186],[684,179],[684,154],[673,141],[673,127],[687,123],[689,115],[700,115]],112)
  for(const [h,r] of [[682,177],[672,134],[693,275],[695,611],[695,1266]]){
   const far=r>300
   l.turn(far?ivory:amber,0,h,0,[[0,r],[0,r+(far?2.45:.97)]],128)
   if(r>200)m.turn(wall,0,h+8,0,[[0,r+5],[-7,r+5],[-7,r-5],[0,r-5]],144)
  }
  for(let i=0;i<32;i++){
   const a=tau*i/32
   m.turn(wall,0,0,0,[[698,224],[691,203],[685,189],[675,161],[679,147]],4,1,false,a,.098)
   if(i%2===0){
    m.rod(wall,polar(a,186,681),polar(a,275,698),4.3,1.8,6)
    l.rod(ivory,polar(a,189,676),polar(a,265,695),.59,.67,6)
   }
  }
  // Lit work shafts and suspended dust share the same world coordinates
  // as the gantries, rather than following the observer's screen.
  this.light([719,695,-499],[-274,-265,-800],35,209,0xccedff,.29)
  this.light([575,695,-435],[-418,-269,-736],18,52,ivory,.23)
  this.light([-861,695,-537],[-450,-381,-501],65,194,0xb7e6ff,.28)
  this.light([-539,695,708],[-501,-133,154],44,207,0xa0e4ff,.37)
  this.light([334,695,843],[441,-105,529],25,96,0xffdb94,.28)
  for(const side of [-1,1]){
   this.light([side*455,606,-556],[side*156,29,-909],9,62,ivory,.64)
   this.light([side*301,377,-819],[side*92,-147,-739],12,98,amber,.52)
   this.light([side*116,54,-528],[side*153,-205,-333],6,41,0xffbc6d,.52)
   this.light([side*33,19,-335],[side*41,7,-158],2,28,0xffc06c,.39)
  }
  this.light([-516,88,-2320],[204,88,-528],63,203,0xffa048,.31)
  plumes(site,[[312,-195,-629],[-364,-183,-778],[113,-265,-641],[-766,-198,573],[577,-162,275]],0xadb9b8,89,329,109,.165)
  plumes(site,[[-179,6,-351],[233,4,-434],[91,145,410],[176,1,153],[-325,-9,-112]],0x86a2a3,27,84,59,.16)
  plumes(site,[[202,450,-459],[-523,375,-703],[488,402,-583],[-173,536,533]],0x85a9bc,118,35,435,.132)
 }
 private light(origin:P,target:P,near:number,far:number,tint:number,power:number){
  const start=new T.Vector3(...origin),direction=new T.Vector3(...target).sub(start)
  const height=direction.length()
  direction.normalize()
  const color=new T.Color(tint)
  const mat=new T.ShaderMaterial({vertexShader:vert,fragmentShader:ray,depthWrite:false,
   transparent:true,blending:T.AdditiveBlending,side:T.FrontSide,uniforms:{...this.uniforms,
    emission:u(color),mountPoint:u(start),beamAxis:u(direction),cone:u(new T.Vector4(height,near,far,power))}})
  const shape=new T.CylinderGeometry(far,near,height,15)
  shape.translate(0,height*.5,0)
  shape.applyQuaternion(new T.Quaternion().setFromUnitVectors(Y,direction))
  shape.translate(...origin)
  const beam=new T.Mesh(shape,mat)
  beam.name='Dust in work light';beam.renderOrder=4
  this.site.group.add(beam)
  this.ducts.push(beam)
 }
 update(time:number,eye:T.Vector3,low:boolean,day:number){
  this.observer.copy(eye)
  this.conditions.set(this.site.reduced?.matches?0:time,day)
  this.ducts.forEach((beam,i)=>{beam.visible=!low||i===0||i===2||i===5||i===9||i===13})
 }
}
