import {clamp,smooth} from '../sim/math'
import type {PortFlight} from './approach'
import {padX} from './districts'

export const wormCountry=(world:string)=>world==='arrakis'||world==='qelso'
export const sandLoss='Swallowed by a sandworm'
export const huntDuration=31
export const escapeLimit=18.5
export const swallowedAt=22.3

// Keep the encounter in the surface simulation, independent of the camera,
// particle count and frame rate. A closed airlock doesn't stop vibration.
export class SandHunt {
 age=0
 constructor(readonly x:number,readonly z:number,readonly diameter:number,readonly bearing=0){}
 get committed(){return this.age>=escapeLimit}
 get consumed(){return this.age>=swallowedAt}
 get finished(){return this.age>=huntDuration}
 get remaining(){return Math.max(0,escapeLimit-this.age)}
 get phase(){
  const t=this.age
  return t<3?'Wormsign':t<9.5?'Sandworm approaching':t<12?'Diving':t<17?'Beneath the sand':
   t<escapeLimit?'Lift off now':t<swallowedAt?'Ground collapse':'Signal lost'
 }
}

// A long sight line keeps the approach out of city walls and the emergence
// away from the pad. Test a fan around the downrange axis first. A ship
// parked beyond the chart has no architecture to avoid.
export function huntLane(p:PortFlight,d:number){
 if(p.remote)return 0
 const {x,z}=p.p
 let best=-Infinity,angle=0
 for(const a of [0,.5,-.5,1.05,-1.05,1.58,-1.58,2.1,-2.1,2.63,-2.63,Math.PI]){
  const dir=Math.sin(a),cos=Math.cos(a)
  let score=-Math.abs(a)*4,crest=-1000
  for(let range=100;range<2040;range+=98){
   for(const side of [-.54,0,.54]){
    const i=x+dir*range+cos*d*side,j=z+cos*range-dir*d*side
    const h=p.ground(i,j),peak=p.heightAt?.(i,j)??h
    crest=Math.max(crest,(Math.max(h,peak)-p.p.y)/range)
    if(Math.hypot(padX(p.id,i),j)<220||peak>h+3)score-=150
   }
  }
  score-=Math.max(0,crest)*85
  if(score>best){best=score;angle=a}
  if(score> -1)break
 }
 return angle
}

export class GroundNoise {
 level=0
 private last=-Infinity
 add(strength:number,t:number){
  if(!(strength>0)||!Number.isFinite(strength))return false
  this.last=t
  this.level=clamp(this.level+strength)
  return this.level>=1-1e-6
 }
 quiet(t:number,dt:number){
  const gap=t-this.last-.6
  if(gap>0)this.level=clamp(this.level-.28*Math.min(dt,gap))
 }
 reset(){this.level=0;this.last=-Infinity}
}

// Normalised across Kite, Ixian and heavy cargo hulls. A thin depression
// opens first. It reaches the width of the mouth as the lip breaks through.
export function swallowMotion(age:number){
 const drop=smooth(age,19.18,22.35)
 return {
  sink:drop*.73,
  lurch:smooth(age,17.92,19.18)*(1-drop),
  collapse:smooth(age,17.46,19.67)*(1-smooth(age,23.2,24.5)),
  closing:smooth(age,21.8,24.03),
 }
}
