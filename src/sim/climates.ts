import {mix,seeded} from './math'
import {Candidate,candidates,surveyState} from './survey'

// Art-directed, hypothetical climates. None of these worlds has an observed
// shoreline. Use the same sea level, ice threshold, and geography for the
// orbital disk, the landing radar and the actual contact surface.
const models:Record<Candidate,[number,number,number]>={
 // Sea level in the relief field, ice line, and cloud cover bias.
 proximab:[.426,.32,-.027],trappiste:[.552,.27,.005],
 trappistf:[.604,.65,.012],trappistg:[.562,.87,-.032],
 toi700d:[.576,.18,.044],toi700e:[.418,.06,-.045],
 kepler186f:[.498,.56,.035],lhs1140b:[.792,.71,-.049],
 teegardenb:[.467,.11,.043],teegardenc:[.531,.59,-.009],
 ross128b:[.383,.05,-.067],kepler442b:[.521,.22,-.017]
}
export function terrainSeed(id:string){
 let seed=5
 for(const c of id)seed=(seed*31+c.charCodeAt(0))%65521
 return seed*.00173
}
export const climates=Object.fromEntries(candidates.map(id=>{
 const [sea,ice,cloud]=models[id]
 // All candidate planets use a mean synchronous rotation in this model.
 // Longitude zero is the inertial X axis and positive longitude points -Z.
 const p=surveyState(id,0).p.normalize()
 return [id,{sea,ice,cloud,sunX:-p.x,sunZ:p.z,seed:terrainSeed(id)}]
})) as Record<Candidate,{sea:number,ice:number,cloud:number,sunX:number,sunZ:number,seed:number}>

// Bilinear samples from the same periodic 256 x 256 table as noise3() in
// planet.frag. The extra three independent channels are also used by the sky.
export function noiseAtlas(size=256){
 const data=new Uint8Array(size*size*4),rand=seeded(1618)
 for(let i=0;i<data.length;i++)data[i]=rand()*256
 return data
}
let grid:Uint8Array|undefined
function pixel(x:number,y:number){return grid![4*((y&255)*256+(x&255))]}
const fade=(x:number)=>x*x*(3-2*x)
function plane(x:number,y:number,u:number,v:number){
 return mix(mix(pixel(x,y),pixel(x+1,y),u),mix(pixel(x,y+1),pixel(x+1,y+1),u),v)
}
function sample(x:number,y:number,z:number){
 const a=Math.floor(x),b=Math.floor(y),c=Math.floor(z),u=fade(x-a),v=fade(y-b)
 const i=a+37*c,j=b+17*c
 return mix(plane(i,j,u,v),plane(i+37,j+17,u,v),fade(z-c))/255
}
// Positive inside exposed land or ice. Replicated by coastline() in worlds.frag.
export function shoreline(id:Candidate,x:number,y:number,z:number){
 return shorelineFor(climates[id],x,y,z)
}
export function shorelineFor(model:typeof climates[Candidate],x:number,y:number,z:number){
 grid??=noiseAtlas()
 const {sea,ice,sunX,sunZ,seed}=model
 const r=1/Math.hypot(x,y,z)
 x*=r;y*=r;z*=r
 const a=sample(3.13*x+seed,3.13*y,3.13*z)
 const b=sample(7.21*y,7.21*z+seed,7.21*x+1.86*a)
 const h=.55*a+.257*b+.125*sample(18.9*z+2.*b,18.9*x,18.9*y+seed)
  +.053*sample(52*x+seed,52*y,52*z+4*b)+.015*sample(224*x+seed,224*z,224*y)
 const warmth=.74*(sunX*x+sunZ*z)+.26*(1-Math.abs(y))
 return Math.max(h-sea,ice-warmth+.31*(b-.5))
}
