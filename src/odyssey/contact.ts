import type {Flight} from '../sim/flight'
import {B} from '../sim/world'
import {onEuropa} from './europa'
import {lunarDistance} from './lunar-site'
import {lunarAge,swarmAge} from './state'

export function atMonolith(f:Flight){
 return f.s.onGround&&f.s.primary==='moon'&&lunarDistance(f)<235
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
export function transmit(f:Flight,atSite=false){
 if(f.s.primary!=='moon'||!f.s.onGround||f.s.destroyed||f.ap||f.jump||
  !atSite&&!atMonolith(f)||swarmAge(f)>=0)return false
 return begin(f,'moon')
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
 if(inViewingOrbit(f)&&lunarAge(f)>=4)return 'signal'
}
