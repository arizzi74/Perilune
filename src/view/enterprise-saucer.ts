import {seeded,TAU} from '../sim/math'
import type {P} from './model'
import {amber,black,blueGray,decal,gold,graphite,gray,ice,pale,paint,pearl,profile,rust,sides,Skin,steel,tint,white,type Surface} from './enterprise-geometry'

const upper=profile([[0,56.5],[.12,56.2],[.27,53],[.44,47.5],[.61,43.9],[.76,41.1],[.865,37.5],[.936,32.1],[.982,26],[1,22.4]])
const lower=profile([[0,-5],[.2,-4],[.37,1],[.56,6],[.72,10.4],[.835,14.4],[.91,16.3],[.975,14.9],[1,14.4]])
function discPoint(a:number,r:number,y:number):P{
 const c=Math.cos(a),s=Math.sin(a)
 return [232*r*s*(1+.019*c*c),y,-138-r*(183*c+20*((1-c)/2)**7)]
}
const dorsal:Surface=(a,r)=>discPoint(a,r,upper(r)[0])
const ventral:Surface=(a,r)=>discPoint(a,r,lower(r)[0])
const rimSection=profile([[0,1,14.4],[.24,1,15.9],[.38,.998,17.4],[.5,.996,18.05],[.6,.996,18.7],[.73,1,20.05],[1,1,22.4]])
const rim:Surface=(a,t)=>{
 const [r,y]=rimSection(t)
 return discPoint(a,r,y)
}
const segments=144
const accretion=TAU/segments

function saucerPlating(hull:Skin,p:Surface,bottom:boolean){
 const levels=[0,.075,.142,.218,.305,.387,.463,.501,.505,.515,.531,.535,.581,.637,.693,.745,
  .794,.822,.827,.836,.839,.877,.914,.947,.976,1]
 const random=seeded(bottom?74629:14194)
 for(let row=1;row<levels.length;row++){
  const r0=levels[row-1],r1=levels[row]
  const strip=row===8||row===11||row===18||row===20
  const rail=row===9||row===19
  const group=row<5?16:row<9?12:row<18?8:6
  const stagger=row%2===0?group/2:0
  for(let i=stagger;i<segments+stagger;i+=group){
   const darker=random()
   const shade=strip?steel:rail?(row===9?0x8c9dad:0x9cadb6):
    tint(darker<.12?gray:darker>.86?pale:pearl,.88+.17*random())
   hull.grid(p,i*accretion,(i+group)*accretion,r0,r1,group,Math.ceil((r1-r0)/.026),shade,bottom)
  }
 }
}

function decks(rimHull:Skin,lights:Skin,details:Skin){
 for(let j=0;j<segments;j++){
  const a=j*accretion,b=(j+1)*accretion
  const shade=j%5===0?gray:pearl
  for(const [lo,hi,color] of [[0,.23,shade],[.23,.425,pearl],[.425,.49,steel],[.49,.62,graphite],[.62,.697,steel],[.697,.9,shade],[.9,1,pale]]){
   rimHull.grid(rim,a,b,lo,hi,1,2,color,true)
  }
  // The larger central panes belong to the forward observation lounge.
  const forward=(j+segments/2)%segments-segments/2
  for(const [row,y] of [0.285,.773].entries()){
   if(Math.abs(forward)>4&&(j+row*2)%7===0)continue
   const middle=(a+b)*.5
   const w=Math.abs(forward)<=4?.0118:(j+row)%3===0?.009:.0063
   const bevel=Math.abs(forward)<=4&&row===0?.139:.081
   paint(rim,details,middle-w-.0014,middle+w+.0014,y-bevel*.55,y+bevel*.55,black,true,.13)
   if((j+3*row)%11!==6)paint(rim,lights,middle-w,middle+w,y-bevel*.36,y+bevel*.36,
    (j+2*row)%5===0?amber:Math.abs(forward)<=4?0xbbd8e8:ice,true,.23)
  }
  if(j%6===2)paint(rim,details,a+.007,b-.007,.522,.585,blueGray,true,.10)
 }
 for(const s of sides){
  const a=s*TAU*.25
  paint(rim,details,a-.013,a+.013,.43,.70,black,true,.19)
  paint(rim,lights,a-.0068,a+.0068,.48,.65,s<0?0xff5843:0x6fffdb,true,.25)
 }
 paint(rim,lights,-.006,.006,.56,.67,white,true,.31)
}

function skylights(p:Surface,bottom:boolean,details:Skin,lights:Skin){
 const random=seeded(bottom?65237:70239)
 for(const [r,count,shift] of [[.285,44,.1],[.389,60,.26],[.474,74,.5],[.558,86,.15],[.643,99,.3],
  [.733,117,.64],[.798,124,.35],[.874,140,.17],[.918,154,.5]]){
  for(let j=0;j<count;j++){
   const a=(j+shift)*TAU/count,c=Math.cos(a)
   const chance=random(),width=.0036+(count<80?.002:0)
   if(chance<.53||(c>.90&&r>.59&&r<.84)||(c<-.76&&r<.58))continue
   const row=r+.005*Math.cos(a*4)
   const h=.0068+.002*chance
   paint(p,details,a-width*1.35,a+width*1.35,row-h*.6,row+h*.6,blueGray,bottom,.11)
   if(chance>.62)paint(p,lights,a-width,a+width,row-h*.43,row+h*.43,chance>.88?amber:ice,bottom,.20)
   if(j%8===0)paint(p,details,a+width*2.7,a+width*3.1,row-h*.43,row+h*.43,gray,bottom,.19)
  }
 }
}

function lifeboats(details:Skin,lights:Skin){
 for(const [row,radius] of [.357,.406,.574,.619,.721,.764,.855].entries()){
  for(let i=0;i<42;i++){
   const a=TAU*(i+.22*row)/42,c=Math.cos(a)
   if((radius>.59&&c>.82)||c<-.86||i%3===0)continue
   const r=radius+.013*Math.cos(4*a),w=.0095,h=.0115
   paint(dorsal,details,a-w,a+w,r-h,r+h,blueGray,false,.11)
   paint(dorsal,details,a-w*.87,a+w*.87,r-h*.81,r+h*.77,0xcac1ab,false,.23)
   paint(dorsal,details,a-w*.64,a+w*.64,r+h*.22,r+h*.53,gold,false,.33)
   if(i%4===0)paint(dorsal,lights,a-w*.51,a-w*.2,r+h*.36,r+h*.52,amber,false,.38)
  }
 }
}

function dome(p:Surface,rings:readonly (readonly [number,number])[],skin:Skin,reverse=false){
 for(let i=1;i<rings.length;i++)skin.grid(p,0,TAU,rings[i-1][0],rings[i][0],64,3,rings[i][1],reverse)
}
function bridge(skin:Skin,lights:Skin){
 // The two raised command decks blend into the crown at their outer rim.
 const deckTop=profile([[0,64.7],[.53,64.7],[.59,64.45],[.665,62.2],[.747,61.6],[.82,61.55],[.912,59.7],[1,54.2]])
 const p:Surface=(a,r)=>[r*52*Math.sin(a),deckTop(r)[0],-138-38*r*Math.cos(a)+14*r*(.5-.5*Math.cos(a))**4]
 dome(p,[[0,0],[.57,pale],[.63,pearl],[.71,steel],[.755,gray],[.82,pearl],[.895,gray],[.92,steel],[1,pearl]],skin)
 for(let i=0;i<42;i++){
  const a=TAU*i/42
  if(i%7!==0){
   paint(p,skin,a-.028,a+.028,.664,.728,graphite,false,.09)
   paint(p,lights,a-.022,a+.022,.677,.712,i%6===0?amber:ice,false,.22)
  }
 }
 const bridgeTop=profile([[0,69],[.36,69],[.58,68.65],[.74,67.3],[.90,65.8],[1,64.4]])
 const q:Surface=(a,r)=>[r*17*Math.sin(a),bridgeTop(r)[0],-140-r*13*Math.cos(a)]
 dome(q,[[0,0],[.51,pale],[.77,pearl],[.87,blueGray],[.93,steel],[1,pale]],skin)
 for(let i=0;i<10;i++){
  const a=(i-4.5)*.212
  paint(q,lights,a-.056,a+.056,.786,.864,i%4===1?white:ice,false,.15)
 }
 // Docking door at the back of the bridge and its pale guide bars.
 for(let i=0;i<9;i++){
  const a=Math.PI+(i-4)*.078
  paint(p,skin,a-.039,a+.038,.71,.874,i%2?steel:blueGray,false,.14)
 }
 for(const a of [Math.PI-.415,Math.PI+.415])paint(p,lights,a-.022,a+.022,.78,.9,white,false,.20)
 const yachtTop=profile([[0,-14],[.46,-13.6],[.62,-12.1],[.81,-9.6],[.93,-6.8],[1,-3.6]])
 const yacht:Surface=(a,r)=>[r*26*Math.sin(a),yachtTop(r)[0],-153-r*34*Math.cos(a)]
 dome(yacht,[[0,0],[.45,gray],[.51,pearl],[.683,steel],[.711,graphite],[.747,gray],[.94,pearl],[1,steel]],skin,true)
 for(let i=-5;i<=5;i++)paint(yacht,lights,i*.26-.07,i*.26+.07,.67,.713,i%4===0?white:ice,true,.17)
}

function markings(ink:Skin){
 // The registry follows the saucer slope. Its component glyph quads meet
 // edge to edge, so neither the letter joins nor the ink flicker at distance.
 const notation:Surface=(x,z)=>{
  const t=(z+138)/183,u=x/232
  let r=Math.hypot(u,t),a=Math.atan2(u,-t)
  for(let i=0;i<3;i++){
   const c=Math.cos(a)
   const l=u/(1+.019*c*c),d=t+20*r*((1-c)/2)**7/183
   a=Math.atan2(l,-d);r=Math.hypot(l,d)
  }
  return dorsal(a,r)
 }
 decal(ink,notation,'U.S.S. ENTERPRISE',0,-280,82,6.1,graphite,true)
 decal(ink,notation,'NCC-1701-D',0,-264,125,13.4,black,true)
 for(const s of sides){
  const a=s*.28
  paint(dorsal,ink,a-.018,a+.018,.912,.926,rust,false,.21)
 }
 const underside:Surface=(a,r)=>ventral(-a,r)
 decal(ink,underside,'NCC-1701-D',0,.67,.63,.055,graphite)
}
export function saucer(hull:Skin,details:Skin,lights:Skin,ink:Skin,auxiliary:Skin){
 saucerPlating(hull,dorsal,false);saucerPlating(hull,ventral,true)
 decks(hull,lights,details);bridge(details,lights)
 skylights(dorsal,false,details,lights);skylights(ventral,true,details,lights)
 lifeboats(details,lights);markings(ink)
 for(const s of sides){
  const a=s*2.36
  // Saucer impulse cells are flush across the saucer's aft observation ring.
  paint(rim,details,a-.053,a+.053,.19,.903,steel,true,.40)
  paint(rim,details,a-.045,a+.045,.25,.843,black,true,.50)
  for(let i=0;i<10;i++){
   const x=a+(i-4.5)*.0085
   paint(rim,auxiliary,x-.0036,x+.0036,.38,.72,i%3===1?0xffae80:0xf15247,true,.61)
  }
 }
}
