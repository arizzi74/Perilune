import * as T from 'three'
import type {Flight} from '../sim/flight'
import {v,type V} from '../sim/math'
import {Parts,standard,type P} from './model'
import type {CockpitDisplays} from './cabin-displays'

const sides=[-1,1]
const lit=(color:number)=>new T.MeshBasicMaterial({color,toneMapped:false})
const finish=(color:number,emissive:number,roughness=.46)=>standard(color,.25,roughness,{emissive,side:T.DoubleSide})

export class AuroraBridge{
 readonly group=new T.Group()
 private readonly state=lit(0x67e3e3)
 private readonly scaleLight:T.MeshBasicMaterial[]=Array.from({length:9},()=>lit(0x07363a))
 constructor(private displays:CockpitDisplays){
  const p=new Parts()
  const shell=finish(0xb9cbd1,0x35434c),gaskets=finish(0x26373e,0x07141b)
  const console=finish(0x172b32,0x0d2931),warm=finish(0xc3aa70,0x3e331d)
  const metal=finish(0x566776,0x0e1722,.35),lining=finish(0x1d3035,0x0e171c,.72)
  const aqua=lit(0xa6fff4),gold=lit(0xffd798),base=lit(0x132730)
  // Two swept supports leave a single broad forward view. The shape
  // follows the rising, faceted canopy over the explorer's bow.
  for(const s of sides){
   const pt=(x:number,y:number,z:number):P=>[s*x,y,z]
   const top=[pt(0,.71,-1.69),pt(.89,.67,-1.65),pt(1.59,.48,-1.42),pt(2.18,.39,-.74)]
   const sill=[pt(0,-.7,-1.68),pt(.93,-.7,-1.65),pt(1.74,-.72,-1.45),pt(2.30,-.69,-.74)]
   for(let i=1;i<top.length;i++){
    const a=top[i-1],b=top[i],c=sill[i-1],d=sill[i]
    p.tube(a,b,.055,gaskets,12)
    p.tube([a[0],a[1]+.063,a[2]+.01],[b[0],b[1]+.055,b[2]+.015],.053,shell,12)
    p.tube(c,d,.084,gaskets,12)
    p.face([a,b,[b[0],.77,.5],[a[0],.77,.5]],lining,v(0,-1))
    // Two recessed acoustic panels follow each of the curved window bays.
    // The gasket remains visible beneath them, including the end returns.
    const inset=(u:number,z:number,rise:number):P=>{
     const x=a[0]+u*(b[0]-a[0]),y=a[1]+u*(b[1]-a[1]),d=a[2]+u*(b[2]-a[2])
     return [x,y+z*(.77-y)-rise,d+z*(.5-d)]
    }
    for(let n=0;n<2;n++){
     const x=.017+n*.50
     p.face([inset(x,.08,.042),inset(x+.464,.08,.042),inset(x+.464,.65,.051),inset(x,.65,.051)],metal,v(0,-1))
     p.tube(inset(x,.084,.057),inset(x+.464,.084,.057),.008,gaskets,8)
     p.tube(inset(x+.022,.108,.056),inset(x+.441,.108,.056),.005,n?warm:gaskets,6)
     for(let k=0;k<6;k++){
      const dz=.145+.016*k
      p.tube(inset(x+.092,dz,.056),inset(x+.382,dz,.056),.006,gaskets,6)
     }
     p.tube(inset(x+.061,.272,.059),inset(x+.4,.272,.059),.015,gaskets,8)
     p.tube(inset(x+.086,.272,.075),inset(x+.377,.272,.075),.005,aqua,6)
    }
    p.tube(inset(.99,.058,.071),inset(.99,.91,.071),.026,gaskets,9)
    p.tube(inset(.99,.087,.089),inset(.99,.88,.089),.014,metal,9)
    p.face([c,d,[d[0],-1.6,d[2]],[c[0],-1.6,c[2]]],gaskets,v(0,0,1))
   }
   for(const i of [2,3]){
    const a=top[i],b=sill[i]
    p.tube(a,b,i===2?.077:.105,gaskets,12,.059)
    p.tube([a[0]+s*.035,a[1],a[2]+.035],[b[0]+s*.028,b[1],b[2]+.04],.045,shell,12)
    p.tube([a[0]-s*.041,a[1]-.06,a[2]+.044],[b[0]-s*.059,b[1]+.21,b[2]+.03],.012,aqua,8)
   }
   p.tube(pt(.09,.683,-1.62),pt(.84,.642,-1.58),.012,aqua,10)
   p.tube(pt(.89,.642,-1.59),pt(1.49,.485,-1.405),.012,aqua,10)
   p.tube(pt(0,-.686,-1.613),pt(.87,-.689,-1.591),.012,warm,10)
   p.tube(pt(.98,-.703,-1.587),pt(1.69,-.72,-1.393),.012,warm,10)
   p.face([pt(1.12,-.582,-1.40),pt(2.26,-.643,-.715),pt(2.08,-1.35,-.28),pt(1.04,-1.15,-.93)],console,v(0,1))
   p.tube(pt(1.12,-.582,-1.40),pt(2.26,-.643,-.715),.046,shell,12,.034)
   p.tube(pt(1.14,-.558,-1.36),pt(2.18,-.611,-.729),.012,aqua,10)
   // Sloped, raised side consoles with actual keys, switches and indicator
   // bars. Sit in front of the side wall, clear of the field of view.
   p.box([.9,.26,.061],pt(1.59,-.76,-1.02),gaskets,.023,[-.34,-s*.55,0])
   p.box([.832,.214,.032],pt(1.575,-.747,-.994),lining,.011,[-.34,-s*.55,0])
   for(let i=0;i<8;i++){
    const x=1.284+i*.085,y=-.699-i*.006,z=-1.121+i*.052
    p.box([.065,.081,.039],pt(x,y,z),metal,.004,[-.34,-s*.55,0])
    p.box([.023,.008,.013],pt(x-.008,y+.016,z+.021),i===2?gold:i%3===0?aqua:base,0,[-.34,-s*.55,0])
    p.box([.044,.009,.014],pt(x-.006,y-.011,z+.023),gaskets,0,[-.34,-s*.55,0])
    p.box([.067,.017,.024],pt(x-.032,y-.085,z+.048),i===1||i===4?warm:metal,.006,[-.34,-s*.55,0])
   }
   p.box([.235,.32,.50],pt(1.29,-1.11,-.849),shell,.04,[0,s*.14,0])
   p.box([.132,.105,.43],pt(1.30,-.923,-.84),gaskets,.024)
   p.box([.086,.034,.396],pt(1.30,-.855,-.84),metal,.011)
   for(let j=0;j<7;j++)p.box([.122,.016,.026],pt(1.30,-.835,-.98+.043*j),j===1?warm:gaskets,.004)
   p.box([.215,.145,.081],pt(1.296,-.776,-.72),gaskets,.033,[-.37,0,0])
   p.box([.18,.042,.044],pt(1.296,-.739,-.668),metal,.01)
   p.box([.071,.016,.032],pt(1.274,-.728,-.648),s>0?gold:aqua,.006)
   p.tube(pt(.933,-.63,-1.229),pt(.95,-1.03,-1.046),.022,metal,12)
   p.tube(pt(.99,-.63,-1.249),pt(1.02,-1.026,-1.066),.012,warm,10)
   for(let j=0;j<5;j++){
    const x=.15+.155*j
    p.box([.112,.043,.071],pt(x,-.998,-.947),gaskets,.008,[-.45,0,0])
    p.box([.07,.009,.02],pt(x,-.98,-.907),j===3?gold:metal,.004,[-.45,0,0])
   }
  }
  p.box([2.24,.42,.20],[0,-.884,-1.277],shell,.095,[-.49,0,0])
  p.box([2.10,.44,.17],[0,-.85,-1.228],gaskets,.07,[-.45,0,0])
  p.box([1.98,.389,.072],[0,-.831,-1.169],base,.043,[-.45,0,0])
  p.box([.076,.46,.085],[0,-.82,-1.172],gaskets,.014,[-.45,0,0])
  for(const s of sides)p.tube([s*.029,-.628,-1.211],[s*.029,-1.016,-1.027],.006,warm,9)
  for(let i=0;i<5;i++){
   const y=-.692-.06*i,z=-1.154+.029*i
   p.box([.046,.043,.034],[0,y,z],metal,.006,[-.45,0,0])
   p.box([.021,.009,.018],[0,y+.004,z+.017],i===0?gold:i===2?aqua:base,.002,[-.45,0,0])
  }
  this.displays.mount(p,.933,.335,.50,-.818,-1.121,[-.45,0,0])
  p.box([.89,.044,.058],[0,-.621,-1.261],gaskets,.013,[-.2,0,0])
  for(const [i,lamp] of this.scaleLight.entries())p.box([.069,.016,.022],[(i-4)*.091,-.599,-1.247],lamp,.003)
  p.box([.216,.024,.028],[0,-.564,-1.278],this.state,.006)
  p.box([.408,.065,.132],[0,.677,-1.646],gaskets,.021)
  for(const s of sides)p.box([.116,.016,.06],[s*.084,.642,-1.626],aqua,.007)
  p.box([4.5,.20,3.8],[0,-1.45,-.12],gaskets,.045)
  p.finish(this.group,false)
  for(const part of this.group.children)part.receiveShadow=false
 }
 update(f:Flight,eye:V,aspect:number){
  const portrait=aspect<1
  this.group.position.set(0,portrait?-.22:-.03,0).applyQuaternion(f.s.q).add(eye)
  this.group.quaternion.copy(f.s.q)
  this.group.scale.set(portrait?Math.min(.83,aspect*1.35):1,portrait?1.05:1,1)
  this.displays.update(f,portrait)
  this.state.color.setHex(f.jump?0xffdb9c:f.s.driveHeat>.73?0xffa15c:f.ap?0x9fffc1:0x84e7ee)
  for(const [i,lamp] of this.scaleLight.entries()){
   const level=(i+.55)/this.scaleLight.length
   lamp.color.setHex(level<f.s.driveHeat?(level>.7?0xffa85a:0x5de4dc):0x143439)
  }
 }
}
