import type {Flight} from '../sim/flight'
import {B} from '../sim/world'
import {onEuropa} from './europa'
import {lunarDistance,rearOfMonolith} from './lunar-site'
import {lunarAge,swarmAge} from './state'

export function atMonolith(f:Flight){
 return f.s.onGround&&f.s.primary==='moon'&&lunarDistance(f)<235
}
// A pilot can survey the slab on foot while the lander is kilometres
// away. The reply travels back with the pilot, even after a checkpoint.
export function receivedReply(f:Flight){
 return f.s.onGround&&f.s.primary==='moon'&&lunarAge(f)>=4&&
  !f.jump&&!f.ap&&!f.s.destroyed&&!f.falling&&!f.s.deep
}
export function inViewingOrbit(f:Flight){
 return f.s.primary==='jupiter'&&f.s.p.length()>=1.55*B.jupiter.r&&
  !f.jump&&!f.ap&&!f.s.destroyed&&!f.s.onGround&&!f.s.deep&&!f.liners.pilot&&!f.inLiner
}
function begin(f:Flight,chapter:'moon'|'jupiter'){
 // A cruise rate can consume the whole encounter in one simulation
 // step. Reset on a deliberate start, never while replaying a checkpoint.
 f.odyssey={chapter,since:f.time,guided:true}
 f.setTimeAuto()
 f.actualRate=1
 f.paused=false
 return true
}
export function transmit(f:Flight,atSite=false,suitOffset?:{x:number,z:number}){
 if(f.s.primary!=='moon'||!f.s.onGround||f.s.destroyed||f.ap||f.jump||
  !atSite&&!atMonolith(f)||swarmAge(f)>=0)return false
 begin(f,'moon')
 if(rearOfMonolith(f,atSite?suitOffset:undefined))f.odyssey!.rear=true
 return true
}
export function fromOrbit(f:Flight){
 return inViewingOrbit(f)&&begin(f,'jupiter')
}

// Only the pilot can begin a chapter. After following the signal manually
// the world remains unchanged until the pilot calls for the swarm.
export function cueFor(f:Flight){
 if(f.jump||f.ap||f.s.destroyed||f.falling||f.s.deep)return
 if(onEuropa(f))return 'europa'
 if(f.odyssey?.chapter==='jupiter')return inViewingOrbit(f)?'jupiter':undefined
 if(atMonolith(f))return 'moon'
 if(receivedReply(f))return 'reply'
 if(inViewingOrbit(f)&&lunarAge(f)>=4)return 'signal'
}
