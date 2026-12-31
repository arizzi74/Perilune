import * as T from 'three'
import {RoundedBoxGeometry} from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import {Parts,type P} from '../../view/model'
import type {Textures} from '../../view/assets'
import {NavigationTable} from './plot'
import type {Shuttle} from '../../view/shuttle'
import type {Flight} from '../../sim/flight'
import {clamp,Q,seeded,smooth,TAU,v,type V} from '../../sim/math'
import {berth} from './motion'
import {Finishes} from './finish'

const signs=[-1,1],pi=Math.PI,down:P=[pi/2,0,0],up:P=[-pi/2,0,0],aft:P=[0,pi,0]
const warm='#ffbc68',cool='#a8f4ff'
const panes=[[-6.3,.28],[-4.18,-4.94],[-2.35,-4.94],[2.35,-4.94],[4.18,-4.94],[6.3,.28]]
const paneNormals=panes.slice(1).map(([x,z],i)=>{
 const [a,b]=panes[i],length=Math.hypot(x-a,z-b)
 return v((b-z)/length,0,(x-a)/length)
})
const paneMiters=panes.map((_,i)=>{
 const before=paneNormals[i-1]??paneNormals[i],after=paneNormals[i]??before
 return before.clone().add(after).divideScalar(1+before.dot(after))
})
function windowRail(p:Parts,i:number,height:number,depth:number,y:number,offset:number,material:T.Material,overhang=0){
 const rail=new T.BoxGeometry(1,height,depth),positions=rail.getAttribute('position')
 for(let vertex=0;vertex<positions.count;vertex++){
  const end=i+(positions.getX(vertex)>0?1:0),[x,z]=panes[end],miter=paneMiters[end]
  const inset=positions.getZ(vertex)+offset
  const beyond=end===0?-overhang:end===panes.length-1?overhang:0,normal=paneNormals[i]
  positions.setXYZ(vertex,x+miter.x*inset+beyond*normal.z,positions.getY(vertex)+y,z+miter.z*inset-beyond*normal.x)
 }
 // The adjoining bays share the same miter, so only the outer ends need caps.
 const faces=Array.from(rail.index!.array)
 rail.setIndex(faces.slice(12).concat(i===0?faces.slice(6,12):[],i===panes.length-2?faces.slice(0,6):[]))
 rail.computeVertexNormals()
 p.record(rail,material)
}
function moduleAt(p:Parts,origin:P,yaw:number,assemble:(part:Parts)=>void){
 const part=new Parts()
 assemble(part)
 for(const [m,pieces] of part.parts)for(const piece of pieces)
  p.record(piece.rotateY(yaw).translate(...origin),m)
}
function beam(p:Parts,a:P,b:P,w:number,d:number,mat:T.Material){
 const delta=v(...b).sub(v(...a))
 const g=new T.BoxGeometry(w,delta.length(),d)
 g.applyQuaternion(new Q().setFromUnitVectors(v(0,1),delta.normalize()))
 p.record(g,mat,v(...a).lerp(v(...b),.5).toArray())
}
function desk(p:Parts,m:Finishes,seat:boolean){
 p.box([2.35,.96,1.05],[0,.49,0],m.dark,.065)
 p.box([2.18,.83,.056],[0,.47,.543],m.black)
 p.box([2.39,.14,1.19],[0,1,.04],m.metal,.04)
 p.box([2.31,.10,1.14],[0,1.064,.04],m.black)
 p.box([2.36,.026,.01],[0,.984,.646],m.ice)
 p.box([1.54,.79,.135],[0,1.524,-.32],m.rubber,.041,[-.16,0,0])
 p.plane(1.33,.717,[0,1.537,-.244],m.instrument.face,[-.16,0,0])
 p.box([1.42,.022,.024],[0,1.94,-.379],m.blue)
 const random=seeded(seat?219:381)
 for(const s of signs){
  const px=s*.972
  p.box([.35,.77,.24],[px,1.496,-.33],m.metal,.025,[-.16,0,0])
  for(let j=0;j<7;j++){
   const y=1.22+j*.095,z=-.14-j*.015
   p.box([.295,.06,.021],[px,y,z],m.black,0,[-.16,0,0])
   p.box([.043+random()*.166,.029,.012],[px,y,z+.014],j===2?m.amber:random()>.4?m.ice:m.blue)
  }
  for(let j=0;j<4;j++)for(let k=0;k<8;k++){
   const a=random()
   p.box([.087,.018,.052],[s*(.12+k*.128),1.122,.151+j*.093],a>.93?m.amber:a>.86?m.ice:a>.61?m.dark:m.alloy)
  }
  p.box([.19,.13,.69],[s*1.164,1.1,.19],m.black,.025)
  p.tube([s*.72,.16,.60],[s*.72,.875,.60],.022,m.alloy)
  p.box([.05,.26,.047],[s*.92,.55,.592],m.yellow)
 }
 m.halo(p,[0,1.15,.282],2.65,.91,up)
 m.shade(p,0,.24,4.35,3.01)
 if(!seat)return
 const z=1.36
 p.tube([0,.019,z],[0,.13,z],.41,m.rubber,24,.29)
 p.tube([0,.1,z],[0,.63,z],.155,m.metal,16)
 p.rim([0,.29,z],.24,.022,m.alloy,up)
 p.box([.8,.22,.71],[0,.665,z],m.seat,.077)
 p.box([.749,1,.16],[0,1.073,z+.31],m.dark,.061,[.14,0,0])
 p.box([.65,.79,.177],[0,1.118,z+.245],m.seat,.06,[.14,0,0])
 p.box([.51,.267,.217],[0,1.652,z+.353],m.seat,.062)
 for(const d of signs){
  p.tube([d*.379,.56,z+.18],[d*.413,.976,z+.086],.043,m.metal)
  p.box([.14,.122,.56],[d*.412,.971,z],m.rubber,.043)
  p.box([.075,.416,.08],[d*.355,1.06,z+.407],m.alloy,.02,[.14,0,0])
 }
 m.shade(p,0,z,1.66,1.49)
}

function deck(m:Finishes){
 const p=new Parts(),root=new T.Group()
 root.name='Observation bridge'
 m.tile(p,0,.17,12.7,10.46)
 p.box([12.75,.28,10.6],[0,4.07,.24],m.plates)
 p.box([9.27,.14,8.52],[0,3.851,.93],m.dark)
 // Splayed armoured glass. The gaps are transparent to the true celestial
 // render pass; no baked sky, horizon plane or reflection screenshot.
 for(let i=0;i<panes.length-1;i++){
  const [x,z]=panes[i],[a,b]=panes[i+1],length=Math.hypot(a-x,b-z)
  windowRail(p,i,.62,.45,.26,0,m.dark,.105)
  windowRail(p,i,.062,.5,.57,.036,m.alloy,.015)
  windowRail(p,i,.15,.082,.31,.236,m.black)
  windowRail(p,i,.94,.54,3.61,.12,m.dark,.16)
  windowRail(p,i,.12,.58,3.107,.11,m.rubber,.125)
  windowRail(p,i,.029,.105,3.058,.29,m.alloy)
  const along=v((a-x)/length,0,(b-z)/length)
  const first=-length/2+Math.max(.189,.14+.36*paneMiters[i].dot(along))
  const last=length/2-Math.max(.14,.14-.36*paneMiters[i+1].dot(along))
  moduleAt(p,[(x+a)/2,0,(z+b)/2],-Math.atan2(b-z,a-x),part=>{
   part.box([length*.79,.025,.014],[0,.288,.284],m.ice)
   part.box([length*.78,.023,.052],[0,3.212,.412],m.amber)
   part.box([length*.79,.025,.014],[0,.331,.284],m.blue)
   m.halo(part,[0,.299,.313],length*1.35,.72)
   m.halo(part,[0,3.211,.436],length*1.21,.36,[0,0,0],true)
   for(let x0=first;x0<=last;x0+=.53){
    part.box([.218,.069,.118],[x0,.469,.246],m.black)
    part.box([.154,.017,.024],[x0,.47,.312],m.alloy)
    part.box([.174,.043,.202],[x0,3.041,.126],m.black)
   }
   part.tube([-length/2,.872,.20],[length/2,.872,.20],.021,m.alloy)
   for(const s of signs)part.tube([s*length*.41,.582,.20],[s*length*.41,.872,.20],.015,m.alloy)
  })
 }
 for(const [x,z] of panes){
  const dx=x*.931,dz=z+.227
  beam(p,[x,.42,z],[dx,3.25,dz],.185,.27,m.black)
  beam(p,[x,.42,z+.133],[dx,3.25,dz+.131],.115,.086,m.metal)
  for(const s of signs)beam(p,[x+s*.083,.43,z+.137],[dx+s*.083,3.25,dz+.128],.012,.013,m.alloy)
  for(let i=0;i<6;i++){
   const px=x+(dx-x)*i/6,py=.684+i*.415,pz=z+.215+.037*i
   p.box([.136,.067,.028],[px,py,pz],m.dark,.012)
   p.tube([px,py,pz+.014],[px,py,pz+.027],.018,m.alloy,6)
  }
  p.box([.138,.292,.077],[x+.09*(dx-x),.903,z+.238],m.dark,.012)
  for(let i=0;i<3;i++)p.box([.087,.025,.02],[x+.09*(dx-x),.846+.051*i,z+.285],i===1?m.blue:m.green)
  m.halo(p,[x+.09*(dx-x),.903,z+.294],.48,.78)
 }
 // Independent illuminated instrument banks leave a central viewing aisle.
 for(const s of signs){
  moduleAt(p,[s*4.25,0,-2.36],-s*.265,part=>desk(part,m,true))
  moduleAt(p,[s*3.89,0,3.54],pi,part=>desk(part,m,false))
  p.box([.24,4.05,5.25],[s*6.28,1.99,2.77],m.plates)
  p.box([4.99,4.07,.27],[s*3.805,1.993,5.47],m.plates)
  for(let i=0;i<4;i++){
   const z=.56+i*1.39
   p.box([.3,3.61,.14],[s*6,1.82,z],m.metal)
   beam(p,[s*5.98,2.52,z],[s*5.02,3.69,z],.27,.22,m.dark)
   beam(p,[s*5.8,2.56,z-.08],[s*4.93,3.58,z-.08],.058,.08,m.white)
   p.box([.11,.16,1.19],[s*6.107,1.17,z+.72],m.amber)
   p.box([.28,.6,1.14],[s*6.1,1.74,z+.71],m.black)
   for(let j=0;j<10;j++)p.box([.09,.017,1.07],[s*5.93,1.52+j*.049,z+.71],m.metal)
  }
  for(let j=0;j<5;j++){
   const z=-3.54+j*1.89
   p.box([4.33,.25,.21],[s*3.812,3.721,z],m.metal)
   beam(p,[s*1.65,3.65,z],[s*.83,3.9,z+.33],.14,.132,m.black)
   p.box([.42,.132,1.51],[s*1.62,3.49,z+.69],m.black)
   p.box([.24,.055,1.37],[s*1.62,3.408,z+.69],m.white)
   m.halo(p,[s*1.62,3.365,z+.69],1.61,3.04,down,true)
  }
  // Deck inlays and soft strip spill.
  for(const [x,w,mat] of [[1.63,.065,m.copper],[1.76,.031,m.white],[5.29,.072,m.black]] as const)
   p.box([w,.009,9.266],[s*x,.008,.17],mat)
  for(let i=0;i<9;i++){
   const z=-3.8+i*1.044
   p.box([.33,.011,.029],[s*1.35,.01,z],m.alloy)
   p.box([.435,.008,.117],[s*1.991,.011,z],m.black)
   p.box([.324,.009,.048],[s*1.991,.016,z],m.ice)
   m.halo(p,[s*1.991,.024,z],1.13,.7,up)
  }
  if(s<0)continue
  p.box([1.34,.157,.54],[s*1.477,.068,-4.32],m.black,.038)
  p.box([1.47,.72,.485],[s*1.477,.48,-4.32],m.dark,.06)
  p.box([1.34,.52,.034],[s*1.477,.448,-4.066],m.plates)
  for(let i=0;i<9;i++){
   p.box([.791,.022,.021],[s*1.46,.32+i*.031,-4.031],m.black)
  }
  p.box([1.277,.027,.02],[s*1.477,.59,-4.032],m.amber)
  p.box([1.34,.114,.082],[s*1.477,.73,-3.958],m.black)
  for(let i=0;i<14;i++){
   p.box([.058,.057,.039],[s*1.477-.554+i*.084,.74,-3.915],i%4?m.metal:m.ice)
  }
  p.box([1.42,.465,.074],[s*1.477,.911,-4.11],m.dark,.026,[-.69,0,0])
  p.plane(1.195,.402,[s*1.477,.95,-4.066],m.instrument.face,[-.69,0,0])
  m.shade(p,s*1.5,-4.01,2.3,1.2)
 }
 for(let i=0;i<12;i++){
  p.box([1.83,.146,.19],[0,3.738,-3.3+i*.716],m.black)
  p.box([.91,.013,.062],[0,3.66,-3.3+i*.716],m.blue)
 }
 p.box([3.9,.38,.35],[0,3.304,-4.461],m.rubber,.04)
 m.stamp(p,'CV 73     /     OBSERVATION DECK',[0,3.31,-4.271],2.64,.204,[0,0,0],cool)
 p.finish(root,false)
 return root
}

function arch(p:Parts,m:Finishes,z:number,scale=1){
 for(const s of signs){
  const x=s*1.34*scale
  p.box([.162,2.022,.176],[x,.999,z],m.metal)
  beam(p,[x,1.96,z],[s*.839*scale,2.67,z],.161,.175,m.metal)
  p.box([.047,1.565,.12],[x-s*.078,1.024,z],m.black)
  p.box([.03,1.48,.082],[x-s*.106,1.024,z],m.white)
  for(const side of signs){
   m.halo(p,[x-s*.075,1.09,z+side*.122],.48,2.77,[0,side>0?0:pi,0])
   p.box([.09,.194,.013],[x,1.851,z+side*.105],m.black)
   for(let i=0;i<4;i++)p.box([.057,.026,.008],[x,1.801+i*.036,z+side*.119],i===1?m.green:m.blue)
  }
  p.box([.044,.24,.22],[x-s*.082,.328,z],m.yellow)
  p.box([.175,.087,.205],[x,.191,z],m.black)
 }
 p.box([1.723*scale,.159,.178],[0,2.67,z],m.metal)
 p.box([1.17,.028,.134],[0,2.581,z],m.white)
 m.halo(p,[0,2.52,z],2.6,.89,down)
 m.halo(p,[0,.016,z],1.41,2.42,up)
}
function tunnel(m:Finishes){
 const p=new Parts(),root=new T.Group()
 root.name='Service corridor'
 m.tile(p,0,11.2,3.3,11.6)
 p.box([3.35,.24,11.66],[0,2.92,11.2],m.plates)
 for(const s of signs){
  p.box([.176,3.055,11.67],[s*1.61,1.51,11.2],m.plates)
  p.box([.13,.27,11.64],[s*1.49,.18,11.2],m.dark)
  p.box([.11,.2,11.64],[s*1.461,1.41,11.2],m.red)
  p.box([.062,.009,11.56],[s*.832,.009,11.2],m.yellow)
  p.box([.026,.009,11.56],[s*.739,.009,11.2],m.alloy)
  for(let i=0;i<4;i++){
   const x=s*(1.365-i*.114),y=2.178+i*.123
   p.tube([x,y,5.4],[x,y,17],.047,i===1?m.copper:m.dark,8)
  }
  p.tube([s*1.296,.98,5.45],[s*1.296,.98,16.992],.031,m.yellow)
  for(let i=0;i<8;i++){
   const z=6.136+i*1.444
   p.box([.084,1.32,.93],[s*1.475,1.301,z],m.dark,.024)
   p.box([.031,1.18,.841],[s*1.41,1.302,z],m.plates)
   p.box([.028,.45,.04],[s*1.37,1.4,z+.249],m.alloy)
   p.box([.049,.139,.23],[s*1.384,1.668,z-.1],m.black)
   p.box([.021,.031,.15],[s*1.352,1.707,z-.1],i%4?m.green:m.amber)
   p.box([.032,.04,.68],[s*1.424,.43,z],m.amber)
   m.halo(p,[s*1.166,.021,z],.92,1.54,up,true)
   m.shade(p,s*1.431,z,.94,1.64)
  }
  for(let j=0;j<6;j++){
   const z=6.15+j*1.93
   p.box([.36,.008,.057],[s*.174,.018,z],m.alloy,0,[0,s*.49,0])
  }
 }
 for(let i=0;i<=8;i++)arch(p,m,5.5+i*1.424)
 for(const z of [8.36,14.06]){
  p.box([1.34,.22,.191],[0,2.443,z],m.black)
  m.stamp(p,'02     •     HANGAR',[0,2.437,z-.101],1.01,.168,aft,warm)
  m.stamp(p,'01     •     BRIDGE',[0,2.437,z+.101],1.01,.168,[0,0,0],cool)
 }
 p.finish(root,false)
 return root
}
function crate(p:Parts,m:Finishes,w:number,height:number){
 p.box([w,height,w*.77],[0,height/2,0],m.dark,.04)
 p.box([w*.91,height*.75,w*.79],[0,height/2,0],m.plates)
 for(const s of signs){
  p.box([w*.085,height+.02,w*.82],[s*w*.393,height/2,0],m.yellow)
  p.box([w+.02,height*.119,w*.8],[0,height*.5+height*.381*s,0],m.metal)
  p.box([w*.35,height*.176,.046],[0,height*.47,s*w*.397],m.rubber)
  p.box([w*.133,height*.085,.054],[0,height*.47,s*w*.40],m.alloy)
 }
}
function hangar(m:Finishes,shuttle:Shuttle){
 const root=new T.Group(),p=new Parts()
 root.name='Starboard launch gallery'
 m.tile(p,0,30.5,26.8,27)
 p.box([26.4,.51,27.55],[0,9.42,30.5],m.plates)
 for(const [z,inward] of [[17,1],[44,-1]]){
  p.box([2.58,6.6,.42],[0,6.075,z],m.plates)
  p.box([26.15,.88,.34],[0,4.53,z+inward*.37],m.red)
  p.box([26.15,.038,.34],[0,5.091,z+inward*.37],m.yellow)
 }
 for(const s of signs){
  const x=s*13
  p.box([.52,9.47,27.12],[x,4.59,30.5],m.plates)
  p.box([.42,.96,27.08],[x-s*.44,.48,30.5],m.dark)
  p.box([.34,.33,27],[x-s*.39,2.64,30.5],m.red)
  p.box([.36,.06,27],[x-s*.39,2.912,30.5],m.yellow)
  // Upper service walkway and safety railing.
  p.box([2.35,.244,26.95],[s*11.54,5.25,30.5],m.dark)
  for(const y of [5.82,6.37])p.tube([s*10.437,y,17],[s*10.437,y,44],.034,m.yellow)
  for(let i=0;i<17;i++)p.tube([s*10.437,5.28,17.4+i*1.643],[s*10.437,6.37,17.4+i*1.643],.031,m.metal,6)
  for(let i=0;i<=6;i++){
   const z=17.33+i*4.38
   p.box([.58,5.18,.411],[s*12.265,2.57,z],m.metal)
   beam(p,[s*12.1,3.8,z],[s*10.442,5.23,z],.234,.29,m.metal)
   p.box([.079,3.4,.17],[s*11.94,2.53,z],m.ice)
   m.halo(p,[s*11.86,2.53,z],2.65,7.77,[0,-s*pi/2,0])
   p.box([.36,.065,3.52],[s*11.1,5.091,z+2.15],m.white)
   p.box([.241,2.61,.156],[s*12.13,7.32,z],m.metal)
   beam(p,[s*12.18,7.4,z],[s*8.15,8.94,z],.34,.395,m.dark)
   if(i<6){
    p.box([.21,1.42,3.78],[s*12.47,7.22,z+2.22],m.rubber)
    for(let j=0;j<5;j++)p.box([.035,1.11,.642],[s*12.339,7.22,z+.733*j+.698],j===2&&i%2?m.dark:i%3===0?m.amber:m.blue)
   }
  }
  for(const z of [17,44]){
   p.box([11.8,9.34,.42],[s*7.19,4.61,z],m.plates)
   const inward=z===17?1:-1
   const rot:P=[0,z===17?0:pi,0]
   p.box([6.7,1.58,.18],[s*6,7.29,z+inward*.26],m.dark)
   m.stamp(p,s>0?'PL-01   /   SERVICE':'FLIGHT POD   73',[s*6,7.29,z+inward*.363],5.81,.94,rot)
   for(let j=0;j<3;j++){
    const dx=s*(3.25+j*3.59)
    p.box([3.1,3.85,.19],[dx,1.95,z+inward*.242],m.dark)
    p.box([2.96,3.46,.17],[dx,1.94,z+inward*.363],m.metal)
    for(let k=0;k<8;k++)p.box([2.945,.042,.118],[dx,.47+k*.414,z+inward*.45],m.black)
    p.box([2.965,.11,.14],[dx,3.761,z+inward*.493],m.amber)
   }
  }
 }
 for(let i=0;i<7;i++){
  const z=17.34+i*4.39
  p.box([25.22,.294,.443],[0,8.91,z],m.dark)
  for(const x of [-9,-3,3,9]){
   p.box([4.75,.243,.604],[x,8.65,z],m.metal,.054)
   p.box([4.52,.083,.46],[x,8.476,z],m.white)
   m.halo(p,[x,8.36,z],7.66,3.4,down)
   m.halo(p,[x,.04,z],4.22,5.34,up)
  }
 }
 // Maintenance gantry, suspension drums and hoist block.
 for(const s of signs)p.box([.44,.49,25.9],[s*8.62,8.36,30.5],m.black)
 p.box([18.02,.92,1.144],[0,7.96,35.6],m.yellow)
 for(let i=0;i<15;i++)p.box([.293,.913,.05],[i*1.18-8.32,7.96,35.006],m.black,0,[0,0,.32])
 p.box([1.37,.48,2.041],[1.3,7.32,35.6],m.dark)
 for(const s of signs)p.tube([1.3+s*.394,7.26,35.63],[1.3+s*.097,5.33,35.63],.036,m.metal)
 p.box([.67,.51,.42],[1.3,5.19,35.63],m.yellow,.07)
 p.rim([1.3,4.814,35.63],.184,.047,m.alloy)
 // A cut-down inspection model uses the flight lander's real meshes and the
 // same contact lighting, never a pre-rendered turnaround.
 const ship=shuttle.main.clone()
 ship.scale.setScalar(.71);ship.position.copy(berth);ship.position.y=2.16;ship.rotation.y=-1.07
 ship.traverse(o=>{o.castShadow=o.receiveShadow=false})
 root.add(ship)
 const x=berth.x,z=berth.z
 p.tube([x,0,z],[x,.237,z],7.48,m.dark,80)
 p.tube([x,.239,z],[x,.283,z],7.19,m.metal,80)
 p.tube([x,.284,z],[x,.314,z],6.78,m.plates,80)
 for(const r of [7.28,6.81,5.29,2.72])p.rim([x,r>7?.255:.327,z],r,.021,r>6?m.ice:m.yellow,up,84)
 for(let i=0;i<44;i++){
  const a=i/44*TAU
  p.box([.125,.018,.235],[x+6.986*Math.sin(a),.291,z+6.986*Math.cos(a)],i%3?m.black:m.yellow,0,[0,a+.55,0])
 }
 for(const s of signs){
  p.box([2.34,.732,1.23],[x+s*2.166,.723,z-s*1.09],m.rubber,.061,[0,-1.07,0])
  p.box([2.49,.12,1.28],[x+s*2.166,1.12,z-s*1.09],m.yellow,.036,[0,-1.07,0])
  m.shade(p,x+s*2.166,z-s*1.09,6.68,6.45,.338)
 }
 m.shade(p,x,z,12.4,10.36,.355)
 for(let i=0;i<12;i++){
  const a=i/12*TAU,x0=x+7.61*Math.sin(a),z0=z+7.61*Math.cos(a)
  p.tube([x0,0,z0],[x0,.70,z0],.061,m.yellow)
  p.tube([x0,.712,z0],[x0,.826,z0],.07,m.white)
 }
 for(const [x,z,r] of [[-10.45,22.5,.1],[-10.6,38,-.16],[10.5,35,.11],[10.5,24.5,.18]]){
  moduleAt(p,[x,0,z],r,sub=>{
   crate(sub,m,2.21,1.45)
   moduleAt(sub,[.38,1.49,.02],-.32,small=>crate(small,m,1.34,.92))
  })
  m.shade(p,x,z,4.65,4.25)
 }
 // Wayfinding path and the lander deployment desk.
 for(const s of signs)for(const dz of [21.37,40.46]){
  p.box([6.62,.014,.042],[3.58,.018,dz+s*.64],m.yellow)
  p.box([.042,.016,3.4],[s*.64,.021,dz<30?19.12:42.26],m.yellow)
 }
 for(const s of signs)p.box([.064,.018,19.1],[6.88+s*.64,.021,30.91],m.yellow)
 moduleAt(p,[5.65,0,33],pi/2,sub=>{
  sub.box([1.23,1.04,.84],[0,.52,0],m.dark,.083)
  sub.box([1.17,.54,.178],[0,1.195,.132],m.metal,.036,[-.49,0,0])
  sub.plane(1.05,.465,[0,1.251,.226],m.instrument.face,[-.49,0,0])
  m.stamp(sub,'DEPLOY   /   PL-01',[0,.83,.43],1,.144,[0,0,0],warm)
 })
 p.finish(root,false)
 return root
}

function portal(m:Finishes,z:number,outward:string,inward:string){
 const frame=new T.Group(),p=new Parts()
 frame.name=z===49?'Outer hatch':z===44?'Pressure lock entrance':z===17?'Flight hangar entrance':'Bridge entrance'
 p.box([3.46,.552,.52],[0,2.795,z],m.dark)
 for(const s of signs){
  const rot:P=[0,s>0?0:pi,0]
  p.box([2.76,.326,.032],[0,2.724,z+s*.288],m.black)
  m.stamp(p,s>0?inward:outward,[0,2.718,z+s*.311],2.36,.24,rot,s>0?cool:warm)
  p.box([2.35,.043,.023],[0,2.49,z+s*.273],m.white)
  for(const d of signs){
   p.box([.302,2.51,.134],[d*1.209,1.255,z+s*.227],m.black)
   p.box([.04,2.231,.043],[d*1.144,1.288,z+s*.311],m.ice)
   p.box([.18,.27,.11],[d*1.372,1.316,z+s*.386],m.yellow)
   p.box([.091,.102,.016],[d*1.372,1.316,z+s*.446],m.green)
  }
 }
 p.box([2.74,.026,.55],[0,.024,z],m.metal)
 for(let i=0;i<22;i++)p.box([.061,.014,.36],[(i-10.5)*.11,.044,z],i%2?m.yellow:m.black,0,[0,.33,0])
 p.finish(frame,false)
 const leaves=signs.map(s=>{
  const g=new T.Group(),p=new Parts()
  g.name=frame.name+(s>0?' · starboard leaf':' · port leaf')
  p.box([1.119,2.477,.245],[0,1.256,0],m.metal,.039)
  for(const side of signs){
   p.box([.941,2.234,.048],[0,1.278,side*.124],m.dark)
   p.box([.802,1.28,.031],[0,.91,side*.167],m.plates)
   p.box([.902,.327,.055],[0,1.812,side*.153],m.rubber)
   p.box([.761,.233,.037],[0,1.375,side*.206],m.black)
   m.stamp(p,z===49?'VACUUM':z===44?'LOCK 03':'AUTO',[0,1.387,side*.236],.607,.13,[0,side>0?0:pi,0],warm)
   for(const at of [.218,1.529])for(const offset of signs){
    p.tube([offset*.344,at,side*.19],[offset*.344,at,side*.222],.027,m.alloy,6)
   }
   for(let i=0;i<7;i++)p.box([.058,.064,.043],[i*.091-.273,.438,side*.215],i%2?m.ice:m.yellow,0,[0,0,.32])
   p.box([.73,.038,.041],[0,1.814,side*.201],m.amber)
   p.box([.077,1.67,.066],[-s*.448,1.178,side*.173],m.yellow)
   for(let j=0;j<4;j++)p.box([.477,.031,.042],[0,2.075+j*.055,side*.169],m.black)
  }
  g.position.set(s*.555,0,z);p.finish(g,false);frame.add(g);return g
 })
 return {frame,set:(progress:number)=>{for(let i=0;i<2;i++)leaves[i].position.x=signs[i]*(.555+progress*1.176)}}
}
function lock(m:Finishes){
 const p=new Parts(),root=new T.Group()
 root.name='Pressure lock'
 m.tile(p,0,46.575,4.11,5.15)
 p.box([4,.25,5.2],[0,3.02,46.56],m.plates)
 for(const s of signs){
  p.box([.27,3,5.27],[s*1.803,1.449,46.56],m.paint)
  p.box([.04,.264,4.9],[s*1.646,1.57,46.56],m.red)
  p.tube([s*1.372,1,44.35],[s*1.372,1,48.798],.033,m.yellow)
  for(let j=0;j<6;j++){
   const x=s*(1.434-.101*j),y=2.25+.072*j
   p.tube([x,y,44.19],[x,y,48.8],.044,j%3?m.metal:m.copper)
  }
  for(let j=0;j<6;j++)p.box([.061,.014,.276],[s*.735,.015,44.716+.73*j],m.yellow)
  moduleAt(p,[s*1.521,0,46.48],-s*pi/2,sub=>{
   sub.box([1.51,1.22,.18],[0,1.691,.021],m.dark,.044)
   sub.plane(1.338,.82,[0,1.762,.139],m.instrument.face,[0,0,0])
   m.stamp(sub,'LOCK  03    •    OXYGEN',[0,1.213,.147],1.27,.152,[0,0,0],cool)
  })
  for(const z of [44,49])p.box([.75,3.17,.41],[s*1.598,1.466,z],m.plates)
 }
 for(const z of [44.39,45.46,47.51,48.62])arch(p,m,z,1.14)
 p.finish(root,false)
 return root
}

function extractor(m:Finishes){
 const group=new T.Group(),p=new Parts(),rotor=new T.Group()
 group.name='Bridge extractor'
 rotor.name='Bridge extractor rotor'
 p.tube([0,0,-.078],[0,0,.031],.329,m.black,32)
 p.rim([0,0,.063],.31,.027,m.metal)
 p.rim([0,0,.074],.263,.008,m.copper)
 for(let i=-4;i<=4;i++)p.box([.012,Math.sqrt(.078-i*i*.0036)*2,.024],[i*.06,0,.091],m.metal)
 p.finish(group,false)
 for(let i=0;i<7;i++){
  const a=i/7*TAU
  const blade=new RoundedBoxGeometry(.09,.192,.019,1,.006)
  const positions=blade.getAttribute('position')
  for(let j=0;j<positions.count;j++)positions.setX(j,positions.getX(j)*(.73+.27*positions.getY(j)/.096))
  blade.computeVertexNormals()
  p.record(blade,m.alloy,[.143*Math.sin(-a),.143*Math.cos(a),.058],[0,0,a+.35])
 }
 p.tube([0,0,.043],[0,0,.099],.052,m.yellow,12)
 p.finish(rotor,false)
 group.add(rotor)
 return {group,rotor}
}

export class Interior{
 private scene=new T.Scene()
 private eye=new T.PerspectiveCamera()
 readonly m=new Finishes()
 private table?:NavigationTable
 private deck?:T.Group
 private corridor?:T.Group
 private bay?:T.Group
 private doors:ReturnType<typeof portal>[]=[]
 private lock=lock(this.m)
 private inner=portal(this.m,44,'03   /   AIRLOCK','02   /   HANGAR')
 private outer=portal(this.m,49,'OUTER HATCH','OUTER HATCH')
 private key=new T.DirectionalLight(0xffead1,2.52)
 private local=new T.PointLight(0xc5efff,6,9,1.75)
 private fans=[extractor(this.m),extractor(this.m)]
 private screen=new T.PointLight(0x56c9ff,5,4.2,1.8)
 private warning=new T.PointLight(0xff8a30,1,7,1.8)
 constructor(environment:T.Texture|null){
  this.scene.environment=environment;this.scene.environmentIntensity=.45
  this.key.position.set(1,7,-4)
  this.scene.add(this.key,this.local,this.warning,this.screen,new T.HemisphereLight(0xc8dfff,0x596071,1.13))
  this.scene.add(this.lock,this.inner.frame,this.outer.frame)
 }
 assemble(ship:Shuttle,maps:Textures){
  if(this.deck)return
  this.deck=deck(this.m);this.corridor=tunnel(this.m);this.bay=hangar(this.m,ship)
  this.table=new NavigationTable(this.m,maps);this.deck.add(this.table.group)
  for(const [i,{group}] of this.fans.entries()){
   group.position.set(signs[i]*3.411,2.44,5.251)
   group.rotation.y=pi;this.deck.add(group)
  }
  this.doors=[portal(this.m,5.4,'02   /   HANGAR','01   /   BRIDGE'),portal(this.m,17,'02   /   FLIGHT POD','01   /   BRIDGE')]
  this.scene.add(this.deck,this.corridor,this.bay,...this.doors.map(d=>d.frame))
 }
 layout(f:Flight,camera:T.PerspectiveCamera,position:V,orientation:Q,
      pressure:number,inner:number,outer:number,cycling:boolean){
  const z=position.z,carrier=f.s.vehicle==='galactica'
  const {eye}=this
  eye.position.copy(position);eye.quaternion.copy(orientation)
  eye.fov=camera.fov;eye.aspect=camera.aspect;eye.near=.035;eye.far=96
  eye.updateProjectionMatrix();eye.updateMatrixWorld()
  this.lock.visible=z>39.2
  this.inner.frame.visible=z>14
  this.inner.set(carrier?inner:0)
  this.outer.frame.visible=z>39.2
  this.outer.set(outer)
  if(this.deck&&this.corridor&&this.bay){
   this.deck.visible=carrier&&z<10
   if(this.deck.visible)this.table!.update(f)
   this.corridor.visible=carrier&&z<22
   this.bay.visible=carrier&&z>12&&(z<44.8||inner>.001)
   for(const [i,d] of this.doors.entries()){
    const dist=Math.abs(z-(i?17:5.4))
    d.frame.visible=carrier&&z<44.6
    d.set(1-smooth(dist,.99,3.8))
   }
  }
  this.m.instrument.draw(f,pressure)
  this.m.green.color.setScalar(.43+.44*Math.sin(f.clock*3.1)).multiply(new T.Color(0x6fffd4))
  for(const fan of this.fans)fan.rotor.rotation.z=f.clock*4.5
  this.screen.position.set(z<6?-1.85:0,z<6?1.66:2.41,z<6?-3.43:z>44?45.687:Math.round(z/4)*4+2)
  this.screen.intensity=z<6?3.77:z>44?2.45:3.3
  this.screen.color.set(z>5.4&&z<17?0xffba70:0x61d3ff)
  this.local.position.set(position.x,2.48,position.z)
  this.local.intensity=z>17&&z<44?2.45:3.85
  this.warning.position.set(0,2.34,z<5.4?-2.59:48)
  this.warning.intensity=cycling?8.8+3.8*Math.sin(f.clock*5):pressure<.3?3.5:1.55
  if(z>15&&z<43.95){
   this.warning.position.set(-2.2,5.09,28.5)
   this.warning.color.set(0xffdfb3)
   this.warning.distance=18;this.warning.intensity=81
  }else{this.warning.color.set(0xff8a30);this.warning.distance=7;if(z<5.4){this.warning.position.x=2.61;this.warning.intensity=4.96}}
  return {scene:this.scene,camera:this.eye}
 }
}
