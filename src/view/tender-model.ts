import * as T from 'three'
import {Parts,standard,decalMap} from './model'
import {TAU} from '../sim/math'

// The cargo pods are separable. The pressure hull, engines and the four
// pairs of saddle clamps all share one continuous central keel.
export function tugMaterials(){
 const glow=(color:number)=>new T.MeshBasicMaterial({color,toneMapped:false})
 return {
  ivory:standard(0xe6e1d4,.32,.49,{emissive:0x100f0d}),
  black:standard(0x171f29,.58,.41,{emissive:0x010409}),
  gunmetal:standard(0x52606c,.68,.39,{emissive:0x040608}),
  silver:standard(0xb4bdc4,.75,.32,{emissive:0x040606}),
  heat:standard(0xab6438,.59,.56),
  safety:standard(0xf37025,.21,.46,{emissive:0x240600}),
  liner:standard(0x675a50,.58,.43,{side:T.BackSide}),
  glass:standard(0x112740,.54,.16,{emissive:0x041019}),
  cells:standard(0x213765,.51,.25,{emissive:0x020712}),
  lamp:glow(0xb0f2ff),amber:glow(0xffba57),port:glow(0xff4420),starboard:glow(0x5fffc9),
  plume:glow(0xbbefff),running:glow(0xf5ffff),flow:glow(0x36efff)
 }
}
export type TugMaterials=ReturnType<typeof tugMaterials>

export function buildTender(m:TugMaterials){
 const group=new T.Group(),p=new Parts()
 const {ivory,black,gunmetal,silver,heat,safety,glass,lamp,amber}=m
 const cylinder=(x:number,y:number,z:number,r:number,length:number,mat:T.Material,count=20)=>
  p.tube([x,y,z-length/2],[x,y,z+length/2],r,mat,count)
 const dome=(x:number,y:number,z:number,r:number,h:number,mat:T.Material)=>
  p.record(new T.SphereGeometry(r,20,10).scale(1,1,h/r),mat,[x,y,z])
 group.name='Orbital supply tender · 07'
 cylinder(0,0,-.8,1.56,21,gunmetal)
 for(const x of [-1,1])for(const y of [-1,1]){
  const a=1.36*x,b=1.36*y
  p.tube([a,b,-10.75],[a,b,11.4],.156,ivory)
  for(let i=0;i<8;i++){
   const z=-9.8+i*2.52
   p.tube([a,b,z],[a,-b,z+2.52],.093,heat,7)
   p.tube([a,b,z],[-a,b,z+2.52],.087,gunmetal,7)
  }
 }
 for(const side of [-1,1]){
  for(const end of [-1,1]){
   const x=side*3.23,z=end*4.68,r=1.92
   // Spun alloy bulkheads, insulated flange, two cargo restraints.
   cylinder(x,0,z,r,5.25,ivory,32)
   for(const cap of [-1,1]){
    dome(x,0,z+cap*2.58,r,1.15,ivory)
    cylinder(x,0,z+cap*2.38,r+.04,.29,gunmetal,32)
    cylinder(x,0,z+cap*2.35,r+.07,.11,silver,32)
    cylinder(x,0,z+cap*1.79,r+.042,.55,safety,32)
    cylinder(x,0,z+cap*1.43,r+.025,.081,black,32)
    cylinder(x,0,z+cap*3.64,.52,.33,gunmetal,20)
    p.tube([x,0,z+cap*3.81],[x-side*1.68,0,z+cap*3.81],.18,heat)
   }
   for(let j=0;j<12;j++){
    const angle=(j+.5)*TAU/12
    const a=x+r*Math.sin(angle),b=r*Math.cos(angle)
    p.box([.046,.048,2.77],[a,b,z],silver,0,[0,0,-angle])
    for(const k of [-1,1])p.box([.21,.16,.29],[a,b,z+k*2.36],black,0,[0,0,-angle])
   }
   p.box([.97,.18,2.24],[x,r,z],gunmetal,.024)
   p.box([.7,.143,1.86],[x,r+.116,z],black)
   for(const k of [-1,1])p.tube([x+k*.216,2.098,z-3.1],[x+k*.216,2.098,z+3.1],.072,k>0?heat:silver,8)
   for(let i=0;i<6;i++)p.box([.62,.145,.06],[x,r+.16,z-.79+i*.31],silver)
   p.box([.18,.76,1.86],[x+side*r,0,z],ivory,.062)
   for(let j=0;j<4;j++)p.box([.207,.63,.079],[x+side*r,0,z-.66+j*.24],j===3?safety:gunmetal)
   for(const k of [-1,1])p.tube([side*1.19,-1.1,z+k*3.29],[x,-1.58,z+k*1.76],.136,gunmetal)
   // Secondary propellant bottles ride in the lee of the main pods.
   const ax=x*.59
   cylinder(ax,-2.14,z,.61,6.11,heat)
   for(const k of [-1,1]){
    dome(ax,-2.14,z+k*3,.61,.53,silver)
    cylinder(ax,-2.14,z+k*2.38,.66,.28,black)
   }
  }
  // Instrument trays and individually louvred thermal panels on the keel.
  p.box([.81,.42,17.2],[side*.54,1.71,0],black,.084)
  for(let i=0;i<8;i++){
   const z=i*2.1-7.35
   p.box([.72,.14,1.88],[side*.54,1.98,z],gunmetal,.028)
   for(let j=0;j<5;j++)p.box([.59,.091,.13],[side*.54,2.06,z-.74+.37*j],silver,0,[.31,0,0])
  }
 }
 // The lateral service station is protected from the four cargo pods by
 // a clear transverse aisle. The spool feeds both the supply and return.
 p.tube([5.35,0,0],[-5.46,0,0],.73,black,24)
 for(const side of [-1,1]){
  p.box([2.62,1.4,1.61],[side*3.24,0,0],gunmetal,.22)
  for(const arm of [-1,1])p.tube([side*1.68,.74,arm*1.05],[side*5.2,.35,arm*.34],.138,silver)
 }
 for(const [x,r,span,mat] of [
  [-4.87,1.14,.28,gunmetal],[-5.26,1.07,.6,ivory],[-5.66,.94,.33,safety],
  [-5.89,.89,.16,silver],[-6.04,.71,.21,black]
 ] as const)p.tube([x+span/2,0,0],[x-span/2,0,0],r,mat,24)
 p.rim([-6.14,0,0],.57,.045,m.flow,[0,Math.PI/2,0])
 // Pressurised service cabin, recessed glazing and optical axis.
 cylinder(0,0,-10.5,2.07,2.9,ivory,28)
 cylinder(0,0,-11.5,2.14,.44,safety,28)
 cylinder(0,0,-9.22,2.13,.53,black,28)
 p.tube([0,0,-11.94],[0,0,-13.94],2.08,ivory,28,1.42)
 cylinder(0,0,-12.61,1.99,.64,glass,28)
 for(let j=0;j<14;j++){
  const a=j*TAU/14
  const x=Math.sin(a),y=Math.cos(a)
  p.box([.092,.106,.65],[2*x,2*y,-12.61],gunmetal,0,[0,0,-a])
  p.box([.192,.076,.084],[2.12*x,2.12*y,-10.05],j%4?black:amber,0,[0,0,-a])
 }
 for(const [z,r,length,mat] of [[-13.95,1.49,.19,black],[-14.14,1.22,.39,silver],[-14.42,.97,.17,glass],[-14.51,.64,.06,black]] as const)
  cylinder(0,0,z,r,length,mat,24)
 p.rim([0,0,-14.5],.83,.036,lamp)
 p.box([2.4,.51,1.72],[0,2.05,-10.45],black,.2)
 p.box([2.18,.141,1.35],[0,2.34,-10.55],ivory,.048)
 for(const side of [-1,1]){
  for(const mast of [1,-1]){
   const x=side*(mast===1?2.45:1.9)
   p.tube([side*1.25,0,-9.97],[x,mast*1.14,-10.5],.31,gunmetal)
   p.tube([x,mast*1.14,-10.4],[x,mast*1.14,-14.1],.092,silver)
   p.tube([x,mast*1.14,-14.1],[x,mast*1.14,-14.43],.111,mast>0?lamp:amber)
  }
 }
 // The folding collector is asymmetric to leave the port aisle clear.
 for(const z of [-5.4,5.4]){
  p.tube([3.23,1.67,z],[6.02,2.61,z],.21,black)
  p.tube([5.6,2.6,z],[12.67,2.6,z],.114,silver)
  for(const x of [7.6,11.04]){
   p.box([3.36,.135,6.85],[x,2.69,z],gunmetal,.035)
   p.box([3.31,.026,6.79],[x,2.617,z],heat)
   for(let j=0;j<6;j++){
    const row=z+(j-2.5)*1.111
    for(const side of [-1,1]){
     p.box([1.54,.038,1.064],[x+.795*side,2.775,row],m.cells)
     p.box([1.54,.014,.028],[x+.795*side,2.795,row],silver)
    }
   }
   for(const side of [-1,1])p.box([.076,.22,6.92],[x+side*1.645,2.693,z],silver)
  }
 }
 // Aft engine truss and independently gimballed nozzle bells.
 p.box([7.98,3.98,1.96],[0,0,10.22],gunmetal,.49)
 p.box([7.33,3.58,.81],[0,0,11.09],black,.21)
 p.box([6.56,.36,1.75],[0,1.99,10.26],ivory,.12)
 p.box([2.89,.48,2.39],[0,2.16,10.28],safety,.13)
 for(const x of [-2.49,2.49])for(const y of [-1.12,1.12]){
  cylinder(x,y,11.94,.83,1.76,silver,18)
  for(let k=0;k<4;k++)p.rim([x,y,11.76+k*.26],.83,.075,k===3?heat:gunmetal,undefined,18)
  p.tube([x,y,12.72],[x,y,14.4],.52,gunmetal,20,1.035,true)
  p.tube([x,y,12.78],[x,y,14.39],.485,m.liner,20,.994,true)
  for(let i=0;i<4;i++)p.rim([x,y,13.19+i*.4],.617+i*.128,.041,i===3?silver:heat,undefined,20)
  p.rim([x,y,14.39],1.02,.058,silver,undefined,20)
  cylinder(x,y,12.87,.5,.108,m.plume)
  p.rim([x,y,13.47],.69,.035,m.plume,undefined,20)
 }
 for(const side of [-1,1]){
  const x=side*4.74
  for(const z of [-9.08,9.08]){
   p.tube([side*2,0,z+.41],[x,0,z],.38,gunmetal)
   p.box([1.05,1.31,1.3],[x,0,z],ivory,.163)
   p.box([1.13,.44,1],[x,0,z],safety)
   p.ball([x,.72,z],.142,side>0?m.starboard:m.port)
   p.ball([x,-.71,z],.091,m.running)
   for(const d of [-1,1])p.tube([x,d*.36,z+d*.52],[x,d*.36,z+d*.94],.163,black,10,.26)
  }
  p.box([.36,.104,.83],[side*2.52,2.183,10.31],lamp)
 }
 // Painted identifiers stay legible in a close pass. Geometry tests can
 // run without a DOM, where the canvas labels alone are omitted.
 if(typeof document!=='undefined'){
  p.plane(2.2,1.05,[0,2.407,10.27],decalMap('07',true),[-Math.PI/2,0,0])
  p.plane(2.04,.58,[0,2.417,-10.55],decalMap('FUEL'),[-Math.PI/2,0,0])
 }
 p.finish(group)
 return group
}
