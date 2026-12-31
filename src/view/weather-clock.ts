import type {Flight} from '../sim/flight'
import {giantType} from '../sim/giants'
import {clamp,forward,smooth,TAU,v,type Q,type V} from '../sim/math'

// Clouds can run ahead of flight time for a time-lapse. Using elapsed pilot
// time as the second reference keeps the two speed settings independent of
// the display frame rate. The view never writes to the dynamics.
export class WeatherClock{
 value=0
 private flight=-1
 private time=0
 private real=0
 update(f:Pick<Flight,'time'|'clock'|'startCount'>,rate:number){
  const sim=f.time-this.time,wall=f.clock-this.real
  if(this.flight!==f.startCount||sim<0||wall<0){
   this.value=f.time
   this.flight=f.startCount
  }else if(sim>0){
   this.value+=rate>1?Math.max(sim,wall*rate):sim
  }
  this.time=f.time
  this.real=f.clock
 }
}

// Estimate the distance crossed between images in the cloud volume's
// normalized km. Average the frame interval so variable cadence does not
// pump the contrast, then hold the last filter width while paused.
export class AirSweep{
 private flight=-1
 private body=''
 private stamp=0
 private frame=1/60
 value=0
 update(f:Pick<Flight,'startCount'|'clock'|'actualRate'|'paused'|'d'>,scale:number,reduced=false){
  const fresh=this.flight!==f.startCount||this.body!==f.d.id||f.clock<this.stamp
  if(fresh){
   this.flight=f.startCount;this.body=f.d.id;this.stamp=f.clock
   this.frame=1/60;this.value=0
  }
  const dt=f.clock-this.stamp
  if(f.paused||!fresh&&dt===0)return this.value
  this.stamp=f.clock
  if(dt>0)this.frame+=(clamp(dt,1/144,1/12)-this.frame)*(1-Math.exp(-dt*5))
  // The cloud volume stretches its vertical coordinate by 1.68.
  const speed=Math.hypot(f.d.airspeed,1.35*f.d.vr)
  const width=clamp(speed*f.actualRate*this.frame*(reduced?1.65:1)/(1000*Math.max(.1,scale)),0,16)
  const ease=fresh?1:1-Math.exp(-dt*(width>this.value?13:5))
  this.value+=(width-this.value)*ease
  return this.value
 }
}

// Keep the event index in sync with the channel geometry in jovian.frag.
// One discharge per window at most, with an irregular delay, a short
// leader, a return stroke and a much softer cloud afterglow. The pilot's
// clock stops when paused and cannot be sped up by time compression.
export function stormLight(clock:number, pressurePa:number){
 const bars=pressurePa*1e-5
 if(bars<=.035)return 0
 const event=Math.floor(clock/4.5)
 const seed=Math.sin(event*17.73+8.1)
 const t=clock-event*4.5-(2.02+.86*seed)
 if(t<-.22||t>1.18)return 0
 const rise=smooth(t,-.22,.016)
 const decay=Math.exp(-Math.max(0,t)*4.45)
 const strength=.82+.17*Math.cos(event*13.53+1.6)
 const column=smooth(bars,.035,.28)*(1-.69*smooth(bars,17,115))*(1-smooth(bars,270,720))
 return column*strength*rise*decay*smooth(t,1.18,.88)
}

// jovian.frag draws five active storm cells around the horizon. Track
// the central channel of the cell nearest the view when it lit up. Its
// local east, north and up components survive a camera turn in flight.
type Listener={rotation:Q,d:Flight['d']}
function dischargeBearing({rotation,d}:Listener,index:number){
 const look=forward(rotation)
 const bearing=Math.atan2(look.dot(d.north),look.dot(d.east))
 const kind=giantType(d.id)
 const phase=d.b.pole.y>.9999?(kind===5?.146:.057):(kind===1||kind===2?.59:.467)
 const step=TAU/5,shift=phase+.91*index
 const az=step*Math.round((bearing+shift)/step)-shift
 const z=92.4*(1-Math.max(.0001,d.air.pressure*1e-5)**.285714)
 return v(Math.cos(az),Math.sin(az),clamp(-z*.008-.104,-.54,.15)).normalize()
}

// Each nearby branch and its more distant parent channel send separate
// pressure waves. Lock the source pressure and speed of sound when the
// discharge begins. Descending through a fast-changing pressure profile
// must not move an echo that is already on its way.
type Discharge={index:number,near:number,far:number,pressure:number,direction?:V}
export class ThunderClock{
 private flight=-1
 private primary=''
 private stamp=0
 private last=-1
 private flashes:Discharge[]=[]
 direction?:V
 sample(id:string,flight:number,time:number,pressure:number,soundSpeed:number,paused=false,listener?:Listener){
  // Director can rewind a recording without changing the flight ID.
  // Waves from the discarded future must not stack on the next pass.
  if(this.flight!==flight||this.primary!==id||time<this.stamp){
   this.flashes=[]
   this.direction=undefined
   this.flight=flight;this.primary=id;this.last=-1
  }
  this.stamp=time
  if(paused)return {snap:0,roll:0}
  const index=Math.floor(time/4.5)
  if(index!==this.last&&soundSpeed>0&&stormLight(time,pressure)>0){
   const near=930+260*Math.sin(1.7*index-.34)
   const far=13400+5400*Math.cos(2.71*index+1)
   const direction=listener&&dischargeBearing(listener,index)
   this.flashes.push({index,pressure,near:near/soundSpeed,far:far/soundSpeed,direction})
   this.direction??=direction
   this.last=index
  }
  let snap=0,roll=0,loudest=0
  for(let i=this.flashes.length-1;i>=0;i--){
   const pulse=this.flashes[i]
   if(time>(pulse.index+1)*4.5+pulse.far+2){this.flashes.splice(i,1);continue}
   const wave=(delay:number)=>Math.floor((time-delay)/4.5)===pulse.index?stormLight(time-delay,pulse.pressure):0
   const {near,far}=pulse
   const crack=wave(near)
   const echo=.7*wave(near+.32)+.41*wave(near+.67)+.31*wave(near+1.05)+.18*wave(near+1.57)
    +.32*wave(far)+.25*wave(far+.54)+.13*wave(far+1.22)
   snap+=crack;roll+=echo
   // Old, distant rolls can overlap a new crack. One smoothly moving
   // spatial channel follows the strongest arrival without extra nodes.
   const level=1.52*crack+echo
   if(level>loudest){loudest=level;this.direction=pulse.direction}
  }
  return {snap,roll}
 }
}
