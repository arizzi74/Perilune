import {smooth,TAU} from '../sim/math'
import {amber,blueGray,gray,ice,loft,navy,pale,paint,pearl,profile,rust,sides,Skin,steel,tint,white,type Surface} from './enterprise-geometry'

const rings=[
 [77,29,23,14],[88,29,24,14.4],[106,29,25.6,14.4],[126,28.7,25.7,14],[153,28.7,25.1,13.55],
 [181,28.4,24,12.85],[210,27.8,22.4,12.1],[237,27.2,20.1,11.1],
 [262,26.8,17.1,9.45],[282,26.1,13.25,8.1],[300,25.7,10.7,6.65],
 [311,25.2,7.3,5.25],[318,24.8,3.8,3.25],[321,24.8,0,0],
]
const collectorProfile=profile([[0,51],[.23,51.45],[.49,53.35],[.71,58.4],[.88,65.6],[.96,71.8],[1,77]])
export function nacelles(hull:Skin,lights:Skin,collectors:Skin,rails:Skin,filaments:Skin){
 for(const s of sides){
  const x=s*127
  const p=loft(rings,x)
  // Wide shoulders narrow to the aft terminal cap, with two vent channels
  // recessed into each unit's flank on the existing shell.
  const body:Surface=(a,z)=>{
   const [px,y]=p(a,z),band=smooth(Math.abs(Math.cos(a)),.922,.982)
   const depth=1.5*band*smooth(z,94,105)*smooth(z,299,286)
   return [px-depth*Math.cos(a),y-depth*Math.sin(a),z]
  }
  const span=[77,82,89,96,103,112,123,136,150,164,179,194,209,222,235,248,261,274,284,294,303,310,316,321]
  for(let i=1;i<span.length;i++){
   const a=span[i-1],b=span[i]
   for(let j=0;j<20;j++){
    const u=TAU*j/20,v=TAU*(j+1)/20
    const bank=j===0||j===9||j===10||j===19
    const shade=bank&&a>=96&&b<=303?navy:a<89?(i%2===0?steel:gray):
     tint(j%6===0?gray:j%4===0?pale:pearl,(j+i)%7===0?.89:1)
    hull.grid(body,u,v,a,b,4,Math.max(1,Math.ceil((b-a)/3.9)),shade)
   }
  }
  const dome:Surface=(a,r)=>[x+23*r*Math.cos(a),29+14*r*Math.sin(a),collectorProfile(r)[0]]
  for(let j=0;j<20;j++){
   const a=TAU*j/20,b=TAU*(j+1)/20
   for(const [low,high,c] of [[0,.23,0xff8063],[.23,.56,0xef4836],[.56,.74,0xcf312c],[.74,.81,0xd95141],
    [.81,.875,0xcf3726],[.875,.937,0xaf261f],[.937,.969,0xb04b3d]]){
    const shade=j%5===0?tint(c,1.21):j%5===2?tint(c,.87):c
    collectors.grid(dome,a,b,low,high,4,4,shade)
   }
   for(const [low,high,c] of [[.969,.982,0x714e52],[.982,.995,steel],[.995,1,gray]]){
    hull.grid(dome,a,b,low,high,4,2,c)
   }
  }
  for(const a of [0,Math.PI]){
   // The blue strips taper with the shell, terminating just short of the
   // collector collar and the aft cap. Cooler gaps between coils stay visible.
   for(const [al,ar,z0,z1,c] of [[-.328,-.301,106,291,steel],[.30,.327,106,291,steel],
    [-.189,-.151,106,296,0x469ddf],[.151,.189,106,296,0x4caeff]]){
    hull.grid(body,a+al,a+ar,z0,z1,2,68,c,false,.23)
   }
   for(let i=0;i<42;i++){
    const start=106+i*4.38,end=start+3.68
    const w=.227-.09*smooth(i,35,42)
    rails.grid(body,a-w,a+w,start,end,8,1,i%8===0?0x51b0ff:0x277fdc,false,.24)
    filaments.grid(body,a-w*.68,a+w*.68,start+.26,end-.26,6,1,i%8===0?ice:0x80caff,false,.42)
   }
  }
  for(const [a,w,z0,z1,c] of [[1.03,.04,107,264,rust],[2.07,.04,109,265,rust],
   [1.32,.055,127,245,blueGray],[1.76,.045,126,244,gray],[4.71,.16,98,146,gray]]){
   hull.grid(body,a-w,a+w,z0,z1,5,Math.ceil((z1-z0)/3),c,false,.26)
  }
  for(let i=0;i<17;i++){
   const z=119+i*9.1
   for(const a of [1.18,1.91]){
    paint(body,hull,a-.037,a+.037,z-1.6,z+1.6,navy,false,.17)
    if(i%4!==2)paint(body,lights,a-.019,a+.019,z-.91,z+.91,i%7===0?amber:ice,false,.27)
   }
  }
  for(const a of [.77,2.38]){
   paint(body,hull,a-.105,a+.105,301,309,blueGray,false,.33)
   paint(body,lights,a-.059,a+.059,303,307,s<0?0xff654b:0x7affce,false,.43)
  }
 }
}
