import {clamp,smooth,type V} from '../../sim/math'
import type {Key} from '../../sim/world'
import {galaxyPlanets,knownAir} from '../galaxy/registry'
import {SurfacePath,type Footprint} from './path'
import {Footprints} from './footprints'

// Positions use Surface.group's rotating frame in metres, including its
// ellipsoid height datum. No camera, solar-system or screen coordinates.
export interface Site{
 id:string
 label:string
 x:number
 y:number
 z:number
 radius:number
}
export type Height=(x:number,z:number)=>number

export class Field{
 readonly sites:Site[]=[]
 private readonly obstacles=new Footprints()
 private readonly moving=new Footprints()
 private nearby=(p:V,d:number)=>this.obstacles.nearby(p.x,p.z,d).concat(this.moving.nearby(p.x,p.z,d))
 readonly path=new SurfacePath(this.nearby)
 relief?:Height
 liquid?:(x:number,z:number)=>boolean
 clear(){
  this.sites.length=0
  this.obstacles.clear();this.moving.clear()
  this.path.invalidate()
  this.relief=undefined;this.liquid=undefined
 }
 mark(id:string,label:string,x:number,y:number,z:number,radius:number){
  this.sites.push({id,label,x,y,z,radius})
 }
 block(x:number,z:number,r:number){
  if(r>0)this.obstacles.add({x,z,r})
 }
 // Cover the whole floor plan of buildings, including rotated farms.
 building(x:number,z:number,width:number,depth:number,angle=0){
  const u=Math.cos(angle),w=Math.sin(angle)
  const cols=Math.max(2,Math.ceil(width/7)),rows=Math.max(2,Math.ceil(depth/7))
  const a=width/cols,b=depth/rows,r=.5*Math.hypot(a,b)
  for(let i=0;i<cols;i++)for(let j=0;j<rows;j++){
   const dx=a*(i+.5)-width*.5,dz=b*(j+.5)-depth*.5
   this.block(x+dx*u+dz*w,z+dz*u-dx*w,r)
  }
 }
 local(obstacles:Footprint[]){
  this.moving.clear()
  for(const c of obstacles)this.moving.add(c)
  this.path.invalidate()
 }
 resolve(p:V,radius:number){
  for(let i=0;i<5;i++){
   const a=this.obstacles.resolve(p,radius),b=this.moving.resolve(p,radius)
   if(!a&&!b)break
  }
 }
}

const regimes={
 earth:['Fair skies','Rain','Thunderstorm','Tornado'],
 sea:['Ocean swell','Rain','Thunderstorm','Waterspout'],
 mars:['Dust devils','Dust storm','Clear'],
 titan:['Methane rain','Downpour','Amber haze'],
 venus:['Sulfur haze','Gust front'],
 enceladus:['Ice jets','Geyser surge'],
 io:['Lava fountains','Cooling crust']
} as const

// Use the same atmospheric analogue for precipitation, dust, sky and
// the weather selector. A hot, airless desert cannot sustain a dust storm.
export function weatherSource(id:Key,water:boolean):Key{
 if(!knownAir(id))return id
 const planet=galaxyPlanets.get(id)!
 if(planet.kind==='desert'&&!water)return 'mars'
 if(planet.temperature>=273)return 'earth'
 return id
}

export class SurfaceWeather{
 private key?:keyof typeof regimes
 private body?:Key
 private available=false
 private current=0
 private previous=-1
 private clock=0
 private elapsed=0
 private readonly motion=globalThis.matchMedia?.('(prefers-reduced-motion: reduce)')
 private readonly flashes=globalThis.matchMedia?.('(prefers-reduced-flashing: reduce)')
 lightning=true
 rain=0
 storm=0
 whirl=0
 surge=0
 flash=0
 get label(){return this.available&&this.key?regimes[this.key][this.current]:''}
 get reduced(){return !!this.motion?.matches}
 cycle(){
  if(!this.available||!this.key)return
  this.current=(this.current+1)%regimes[this.key].length
 }
 update(id:Key,visible:boolean,water:boolean,time:number,flight:number){
  const source=weatherSource(id,water)
  const key=source==='earth'&&water?'sea':Object.hasOwn(regimes,source)?source as keyof typeof regimes:undefined
  const fresh=this.previous!==flight||this.body!==id||this.key!==key||time<this.clock
  this.available=visible
  this.body=id
  this.key=key
  if(fresh){this.current=0;this.elapsed=0}
  this.previous=flight
  const dt=fresh?0:Math.max(0,time-this.clock)
  this.clock=time
  this.elapsed+=dt*(this.reduced?.32:1)
  const earth=key==='earth'||key==='sea',i=this.current
  const ease=fresh?1:1-Math.exp(-dt*2.6)
  const rain=earth?(i===1?.59:i>1?.97:0):key==='titan'?[.49,.95,0][i]:0
  const storm=earth?(i>=2?1:i===1?.35:0):key==='mars'?(i===1?1:i===0?.12:0):
   key==='titan'?rain*.84:key==='venus'&&i===1?.73:0
  this.rain+=(rain-this.rain)*ease
  this.storm+=(storm-this.storm)*ease
  this.whirl+=((earth?+(i===3):key==='mars'?[1,.47,0][i]:0)-this.whirl)*ease
  this.surge+=((key==='io'?(i===0?1:.13):key==='enceladus'?(i===1?1:.58):0)-this.surge)*ease
  // One slow, localized discharge at most per eight seconds of pilot time.
  const strike=time%8.7-3.52-.93*Math.sin(13.71*Math.floor(time/8.7))
  const allowed=visible&&earth&&i>=2&&this.lightning&&!this.reduced&&!this.flashes?.matches
  this.flash=allowed?clamp(smooth(strike,-.24,.02)*Math.exp(-Math.max(0,strike)*4.5)*this.storm):0
 }
 get time(){return this.elapsed}
}
