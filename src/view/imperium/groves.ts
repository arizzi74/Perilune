import {type P,polar,tau} from './forms'
import {cypress,forest} from './landscape'
import {skiffs} from './movement'
import {plumes} from './weather'
import type {Site} from './site'

function crown(s:Site,p:P,r:number,h:number,leaf:number){
 // Upright fans cut the edge of the canopy. Drooping branchlets fill the
 // underside so that from a low-angle approach the sky shows between fronds.
 for(let j=0;j<7;j++){
  const t=tau*j/7
  const dx=Math.cos(t)*r,dz=Math.sin(t)*r
  const x=p[0]+Math.sin(t)*r*.23,y=p[1]+h*s.random()*.56,z=p[2]-Math.cos(t)*r*.23
  s.trees.surface([[x-dx,y-h*.28,z-dz],[x+dx,y-h*.29,z+dz],[x-dx*.81,y+h,z-dz*.81],[x+dx*.84,y+h,z+dz*.84]],
   [leaf,leaf,leaf,leaf],[.67,.59,1.52,1.39],2,true)
 }
}

function tree(s:Site,x:number,z:number,h:number,leaf:number,wood:number){
 const a=s.rock,y=s.ground(x,z)
 const roots=7,pivot:P=[x+h*.038,y+h*.32,z-h*.03]
 for(let i=0;i<roots;i++){
  const t=tau*i/roots
  const foot=polar(t,h*(.11+.08*s.random()),y-2,x,z)
  const base=polar(t+.25,h*.047,y+h*.1,x,z)
  a.rod(wood,foot,base,h*.016,h*.026,6)
  a.rod(wood,base,pivot,h*.026,h*.035,6)
 }
 for(let i=0;i<11;i++){
  const t=i*2.39996,u=i/11,spread=h*(.28-.167*u)
  const joint=polar(t-.67,spread*.29,y+h*(.38+.16*u),x,z)
  const fork=polar(t,spread*.63,y+h*(.47+.28*u),x,z)
  const tip=polar(t+.13,spread,y+h*(.62+.31*u),x,z)
  a.rod(wood,pivot,joint,h*.036,h*.024,6)
  a.rod(wood,joint,fork,h*.026,h*.014,6)
  a.rod(wood,fork,tip,h*.015,h*.009,6)
  crown(s,tip,h*(.1+s.random()*.13),h*.17,leaf)
  for(let j=0;j<4;j++){
   const twig=polar(t+(j-2)*.24,spread*(.79+.27*s.random()),tip[1]-h*.063*s.random(),x,z)
   a.rod(wood,fork,twig,h*.007,h*.003,4)
   crown(s,twig,h*.083,h*.14,leaf)
  }
 }
 s.shadow(x,z,h*.41,h*.31,.68)
}

export function grove(s:Site,x:number,z:number,h:number){
 const purple=s.world.id==='rossak'
 const wood=purple?0x655462:0x71624d
 const foliage=purple?[0x9a7da5,0xc0aac3,0xe5d1da]:s.world.id==='ecaz'?[0x718761,0xaab484,0x5c806b]:[0x667349,0x586840,0x869958]
 const size=h*2.21

 for(let i=-6;i<=6;i++){
  const depth=z-111*s.random()+Math.sin(i*1.3)*111
  if(i===0)s.landmark.set(x+size*.042,size*.35,depth-size*.034)
  tree(s,x+i*152,depth,size*(i===0?1.12:.45+.57*s.random()),s.pick(foliage),wood)
 }
 for(const sign of [-1,1]){
  forest(s,sign*462,-547,273,465,362)
  forest(s,sign*598,-1107,613,331,402)
  for(let i=0;i<9;i++){
   const u=sign*(133+i*31)
   const z=-432-Math.cos(i)*31
   const y=24+14*s.random()
   s.stone.block(0x756856,u,-32,z,28,y+32,97,28,69)
   s.stone.block(0x313730,u,y,z,24,7,66)
   s.stone.block(0x908571,u,y+7,z,32,2,79)
   cypress(s,u,y+9,z,22,true)
  }
 }
 plumes(s,[[x-284,15,z+139],[x+137,38,z+85],[x+351,11,z+55]],purple?0xc4b9d1:0xbecbc0,213,137,261)
 skiffs(s,2)
}
