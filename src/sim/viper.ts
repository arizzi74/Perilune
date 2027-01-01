import {Q,RAD,V,clamp,v} from './math'
import type {Craft} from './ship'

const startX=190,releaseX=275,exitSpeed=75,readySeconds=2
const duration=2*(releaseX-startX)/exitSpeed
export const VIPER_LAUNCH={
 startX,mouthX:268,releaseX,y:-9.2,z:0,innerWidth:7,innerHeight:4.4,wall:.3,
 exitSpeed,readySeconds,duration,seconds:readySeconds+duration,acceleration:exitSpeed/duration
} as const
export const VIPER_RECOVERY={x:309,y:VIPER_LAUNCH.y,z:VIPER_LAUNCH.z,depth:8,lateral:2.5,speed:2,angle:12*RAD} as const

export function viperLocalPosition(carrier:Craft,position:V){
 return position.clone().sub(carrier.p).applyQuaternion(carrier.q.clone().invert())
}
export function viperRecoveryPosition(carrier:Craft){
 const {x,y,z}=VIPER_RECOVERY
 return v(x,y,z).applyQuaternion(carrier.q).add(carrier.p)
}
export function viperRecoveryAttitude(carrier:Craft){
 return carrier.q.clone().multiply(new Q().setFromAxisAngle(v(0,1,0),Math.PI/2))
}
export function viperRailProgress(age:number){
 return clamp((age-readySeconds)/duration)**2
}
export function viperRailPose(carrier:Craft,age:number){
 const fraction=viperRailProgress(age)
 const distance=startX+(releaseX-startX)*fraction
 const offset=v(distance,VIPER_LAUNCH.y,VIPER_LAUNCH.z).applyQuaternion(carrier.q)
 const p=carrier.p.clone().add(offset)
 const u=carrier.u.clone().add(v(exitSpeed*Math.sqrt(fraction)).applyQuaternion(carrier.q))
 const q=carrier.q.clone().multiply(new Q().setFromAxisAngle(v(0,1,0),-Math.PI/2))
 return {p,u,q}
}

export function viperRecoveryGate(carrier:Craft,ship:Craft){
 if(ship.primary!==carrier.primary)return 'Return to Galactica’s orbit.'
 const {x,y,z}=viperLocalPosition(carrier,ship.p),gate=VIPER_RECOVERY
 if(Math.abs(x-gate.x)>gate.depth||Math.hypot(y-gate.y,z-gate.z)>gate.lateral)
  return 'Line up with the starboard recovery marker.'
 if(ship.u.distanceTo(carrier.u)>gate.speed)return 'Match Galactica’s velocity to within 2 m/s.'
 if(ship.q.angleTo(viperRecoveryAttitude(carrier))>gate.angle)return 'Point into the starboard tube and level the wings.'
 if(ship.gear<.99)return 'Lower the recovery gear.'
 return ''
}

export function viperReturnGate(carrier:Craft,ship:Craft){
 if(ship.primary!==carrier.primary)return 'Return to Galactica’s orbit.'
 if(!ship.prop)return 'Recovery assist needs RCS propellant.'
 const {x}=viperLocalPosition(carrier,ship.p)
 const outward=ship.u.clone().sub(carrier.u).applyQuaternion(carrier.q.clone().invert()).x
 const closing=Math.max(0,-outward)
 const stop=closing**2/(1.3*ship.spec.rcs/ship.mass)
 const clearance=outward>10?VIPER_LAUNCH.releaseX-.01:VIPER_LAUNCH.releaseX+10
 if(x<clearance+stop)return 'Move to clear space outboard of the starboard pod.'
 if(ship.p.distanceTo(carrier.p)>6000)return 'Move within 6 km of Galactica to use recovery assist.'
 return ''
}

export function viperReturnJets(carrier:Craft,ship:Craft){
 const error=viperRecoveryPosition(carrier).sub(ship.p)
 const acceleration=ship.spec.rcs/ship.mass
 const distance=error.length()
 const speed=Math.min(24,.5*distance,Math.sqrt(acceleration*distance))
 const desired=error.setLength(speed).add(carrier.u)
 return desired.sub(ship.u).multiplyScalar(.85/acceleration).clampLength(0,1).applyQuaternion(ship.q.clone().invert())
}
