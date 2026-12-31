import * as T from 'three'
import {TAU,v} from '../../sim/math'
import type {P} from '../model'
import {Yard,type Finish} from './metal'

// The courier's navigation instrument is built into two counter-rotating
// annuli. A fixed crescent of overlapping shields surrounds the outer race.
export class Courier{
 private races=[new T.Group(),new T.Group()]
 constructor(root:T.Group,p:Yard,m:Finish){
  p.loft([[-24,.47,.44,-.64],[-20.11,1.81,1.84,-1.69],[-13.53,4.27,3.54,-2.62,.45],
   [-9.8,5.25,4.15,-3.11,.57],[2.67,6.53,4.14,-3.49,.62],
   [9.58,5.88,3.61,-2.9],[20.41,5.52,2.38,-2.33],[22.61,4.97,1.97,-1.67]],
   m.shell,m.flank,m.ash,m.shell)
  p.loft([[-10.6,2.84,4.55,2.8,.89],[.67,3.69,4.55,2.75,.868],
   [7.56,2.111,4.11,2.77,.68],[13.17,.54,3.56,1.47]],m.flank,m.ash,m.ash,m.pale)
  const bridge=p.loft([[-19.32,1.498,2.18,.52,.57],[-15.581,2.251,3.576,.833,.65],
   [-12.29,2.97,4.502,2.04,.69],[-10.61,2.91,4.523,2.32,.81]],m.glass,m.glass,m.flank,m.glass)
  for(const [i,ring] of bridge.entries())for(const j of [0,1,7]){
   p.tube(ring[j],ring[j+1]??ring[0],.059,m.brass,8)
   if(i>0)p.tube(bridge[i-1][j],ring[j],.041,m.iron,8)
  }
  for(const s of [-1,1]){
   const pt=(x:number,y:number,z:number):P=>[s*x,y,z]
   p.tube(pt(.273,.541,-23.511),pt(2.51,2.72,-15.08),.09,m.brass,10,.21)
   p.tube(pt(2.53,2.72,-15.16),pt(4.01,2.11,-9.489),.196,m.edge,10,.235)
   p.tube(pt(2.01,-1.355,-18.48),pt(5.487,-1.44,-5.51),.21,m.iron,12)
   p.tube(pt(.146,.12,-23.733),pt(1.587,-.61,-20.56),.052,m.amber,8)
   // Upper and lower keels support the annulus and the landing lattice.
   for(const a of [-1,1]){
    p.loft([[a*8.74-3.81,1.04,1.11,-1.46,.63,4.27*s],[a*8.74-.711,5.25,1.612,-3.112,.77,7.088*s],
     [a*8.74+1.42,5.18,1.36,-2.64,.78,7.12*s],[a*8.74+3.81,1.42,.16,-1.91,.73,4.93*s]],m.shell,m.flank,m.ash,m.pale)
    p.tube(pt(4.5,-.51,7.29*a),pt(13.13,-.17,8.48*a),.4,m.brass,12,.25)
    p.tube(pt(3.43,.97,9.413*a),pt(12.81,.59,8.761*a),.38,m.dark,12,.21)
    p.tube(pt(8.13,-.516,6.6*a),pt(8.6,-1.25,5.41*a),.987,m.ash,12)
   }
   for(let j=0;j<20;j++){
    const z=-9.44+j*.778
    p.tube(pt(3.33,3.157,z),pt(4.36+j*.047,2.494,z+.252),.05,j%6?m.iron:m.brass,6)
   }
   // The two swept whiskers stand clear of the airstream aft.
   p.wing([pt(3.5,2.352,11.44),pt(5.83,5.224,20.44),pt(5.59,4.774,21.96),pt(3.36,1.998,19.147)],.19,m.shell,m.brass,m.flank)
   p.tube(pt(3.36,2.288,11.324),pt(5.83,5.224,20.44),.145,m.brass,9,.087)
   p.tube(pt(5.83,5.224,20.44),pt(5.59,4.774,21.96),.102,m.amber,8)
  }
  const horizontal:P=[Math.PI*.5,0,0]
  for(const [r,h] of [[11.19,.34],[13.22,.264],[15.48,.613],[17.71,.536]])p.rim([0,0,0],r,h,m.iron,horizontal,120)
  // Tangentially bevelled ceramic housings. Radial faces are kept
  // separate to preserve a dark gap around each moving bearing.
  for(let i=0;i<36;i++){
   const angle=TAU*(i+.5)/36,step=TAU/36
   if(Math.abs(Math.sin(angle))<.297)continue
   const slice=(a:number)=>{
    const rim=(r:number,y:number):P=>[Math.sin(a)*r,y,Math.cos(a)*r]
    return [rim(15.27,.966),rim(17.075,1.426),rim(18.5,.684),rim(18.4,-.562),rim(16.663,-1.334),rim(15.11,-.782)]
   }
   const a=slice(angle-step*.478),b=slice(angle+step*.478)
   const crease=[m.flank,i%6===1?m.brass:m.shell,m.flank,m.ash,m.iron,m.dark]
   for(let j=0;j<a.length;j++){
    const k=(j+1)%a.length
    const n=v(Math.sin(angle),0,Math.cos(angle)).multiplyScalar(j===0||j===5?-1:1)
    n.y=j<2?2:j<3?0:j<5?-2:0
    p.face([a[j],a[k],b[k],b[j]],crease[j],n)
   }
   p.face(a,m.dark,v(-Math.cos(angle),0,Math.sin(angle)))
   p.face(b,m.dark,v(Math.cos(angle),0,-Math.sin(angle)))
   p.tube(a[1],b[1],.049,m.edge,8)
   if(i%3===0)p.tube(a[2],b[2],.067,i%9===0?m.amber:m.brass,8)
  }
  for(const [j,g] of this.races.entries()){
   const track=new Yard(11.25),r=j?14.34:12.22
   track.rim([0,0,0],r,.276,m.brass,horizontal,120)
   track.rim([0,0,0],r-.389,.062,m.amber,horizontal,120)
   for(let i=0;i<60;i++){
    const a=TAU*i/60,x=Math.sin(a)*r,z=Math.cos(a)*r
    track.box([.785,.85,i%5?.21:.414],[x,.073,z],i%5?m.iron:m.edge,0,[0,a,0])
    if(!(i%5))track.box([.619,.098,.308],[x,.52,z],m.amber,0,[0,a,0])
   }
   g.name='Ixian navigation race '+(j+1)
   track.finish(g);root.add(g)
  }
 }
 update(clock:number,drive:number){
  for(const [i,g] of this.races.entries()){
   g.rotation.y=clock*(i?-.135:.194)
   g.position.y=(i?1:-1)*(.16+.96*drive)
  }
 }
}
