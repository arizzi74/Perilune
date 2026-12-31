import type {Vector3,Group,Quaternion,PerspectiveCamera} from 'three'
import type {Ephemeris} from '../../sim/world'

// All flight quantities in SI. Earth-centered, inertial game coordinates.
// Stack forward is local -Z. Origin is the 52 m upper stage center, at
// y=122 m on the pad. The booster center at y=60.5 m trails by 61.5 m.
export type BoosterState={
 p:Vector3,u:Vector3,q:Quaternion,alt:number,prop:number,throttle:number
}
export type LaunchState={
 e:Ephemeris,time:number,stage:'countdown'|'booster'|'hot'|'upper'|'coast'|'insertion'|'orbit'|'failed',
 p:Vector3,u:Vector3,q:Quaternion,prop:number,throttle:number,
 pad:Vector3,up:Vector3,east:Vector3,south:Vector3,
 booster:BoosterState,separated:boolean,
 alt:number,pitch:number,airspeed:number,mach:number,dynamicPressure:number,load:number,
 requestedPitch:number,requestedThrottle:number,auto:boolean,error:string
}
// Pad axes +X east, +Y up, +Z south. Scene translation and rotation
// handled externally. Camera in pad-space is only for distance/LOD.
export type PadFrame={
 time:number,dt:number,ambientTime?:number,lift:number,throttle:number,
 sun:Vector3,camera:Vector3
}
export interface PadModel{
 root:Group
 update(frame:PadFrame):void
 dispose():void
}
// Groups are siblings. Parent sets positions and quaternions every frame
// and hides lost stages. Their origins remain fixed at each stage center.
export type StackFrame={
 openBay?:boolean,
 time:number,dt:number,ambientTime?:number,alt:number,boosterAlt:number,throttle:number,
 boosterThrottle:number,separated:boolean,separationTime:number,hotAt:number,
 camera:PerspectiveCamera,sun:Vector3,mach:number,dynamicPressure:number
}
export interface StackModel{
 ship:Group
 booster:Group
 update(frame:StackFrame):void
 dispose():void
}
