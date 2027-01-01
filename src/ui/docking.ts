import type {Flight} from '../sim/flight'
import {viperRecoveryPosition} from '../sim/viper'
import {portPosition} from '../sim/carrier'
import {collisionIn} from '../sim/carrier-collision'
import {TAU} from '../sim/math'
import {dist,fmt} from './icons'

// The undocked carrier keeps an inertial attitude, so its starboard
// approach point has exactly the same inertial velocity as its center.
export function withinReach(f:Flight){
 const {carrier:c,s}=f
 return !!c&&!c.destroyed&&(s.vehicle==='pl01'||s.vehicle==='viper'&&f.viperLaunchProgress===undefined)&&c.primary===s.primary&&!s.onGround&&
  !s.destroyed&&!f.ap&&!f.lap&&!f.jump&&!f.plunge&&f.d.alt>=f.d.b.atmos&&f.carrierDistance<=150000
}
const lookahead=30
export function impactTime(f:Flight){
 if(!withinReach(f)||!f.carrier||f.s.throttle||f.s.burn>.001||f.translation.lengthSq())return
 return collisionIn(f.carrier,f.s,lookahead)
}

export function approach(f:Flight){
 if(!withinReach(f))return
 const {s,carrier:c}=f
 const frame=s.q.clone().invert()
 const fighter=s.vehicle==='viper'
 const point=(fighter?viperRecoveryPosition(c!):portPosition(c!)).sub(s.p).applyQuaternion(frame)
 const drift=s.u.clone().sub(c!.u).applyQuaternion(frame)
 const range=point.length()
 const closing=range>1e-4?drift.dot(point)/range:0
 return {point,drift,range,closing,speed:drift.length(),ready:fighter?f.canRecoverViper:f.canRecoverLander}
}

type Reading=NonNullable<ReturnType<typeof approach>>
export function podStatus(r:Reading){
 if(r.ready)return 'Ready to board'
 if(r.speed<.01)return 'Velocity matched'
 if(Math.abs(r.closing)<.01)return 'Crossing'
 const value=Math.abs(r.closing)
 return (r.closing>0?'Closing ':'Opening ')+(value>=1000?fmt(value/1000,1)+' km/s':fmt(value,value<10?2:value<100?1:0)+' m/s')
}

// Bottom-centre RCS instrument. Project onto the ship’s right/up plane.
// Negative local Z points through the nose. A separate pair of readouts
// gives depth and axial speed, including motion directly along the axis.
export function drawApproach(c:CanvasRenderingContext2D,r:Reading){
 const {point:p,drift:v}=r
 const radius=77
 const span=Math.max(15,Math.hypot(p.x,p.y)*1.32)
 const scale=radius/span
 const x=p.x*scale,y=-p.y*scale
 const ahead=Math.abs(p.z)<.05?'LEVEL':(p.z<0?'FWD ':'AFT ')+dist(Math.abs(p.z))
 const axial=Math.abs(v.z)
 const rate=(axial<.005?'':v.z<0?'FWD ':'AFT ')+(axial>=1000?fmt(axial/1000,1)+' km/s':fmt(axial,axial<10?2:1)+' m/s')
 const ice='#84f2ff',amber='#ffbd72',green='#91efb2'
 c.save()
 c.setTransform(2,0,0,2,220,220)
 c.clearRect(-110,-110,220,220)
 c.lineJoin=c.lineCap='round'
 const line=(a:number,b:number,x:number,y:number,color:string,w=1)=>{
  c.beginPath();c.moveTo(a,b);c.lineTo(x,y);c.lineWidth=w;c.strokeStyle=color;c.stroke()
 }
 const ring=(x:number,y:number,r:number,line:string,width=1,fill='')=>{
  c.beginPath();c.arc(x,y,r,0,TAU)
  if(fill){c.fillStyle=fill;c.fill()}
  c.lineWidth=width;c.strokeStyle=line;c.stroke()
 }
 ring(0,0,101,'#8eacbf87',1.8,'#050e18f0')
 ring(0,0,96,r.ready?green:'#5b889b',2,'#0a1e2b')
 for(let i=0;i<60;i++){
  const a=i/60*TAU,dx=Math.sin(a),dy=Math.cos(a),end=i%5?89:84
  line(93*dx,93*dy,end*dx,end*dy,i%5?'#52717b':'#9abec9',1.45)
 }
 c.save()
 ring(0,0,radius,'#5d97ac94',1,'#0d2435');c.clip()
 if(Math.abs(p.z)<100){
  const limit=Math.sqrt(100**2-p.z**2)*scale
  ring(x,y,limit,'#79dfa687',1.6,'#24885935')
 }
 for(const d of [radius/3,radius*2/3])ring(0,0,d,'#739caf5c')
 for(const sign of [-1,1]){
  line(9*sign,0,75*sign,0,'#83adc192',1.6)
  line(0,9*sign,0,75*sign,'#83adc192',1.6)
  for(const d of [26,51]){
   line(d*sign,-4,d*sign,4,'#afd5e5',1.5)
   line(-4,d*sign,4,d*sign,'#afd5e5',1.5)
  }
 }
 // The arrow shows the next 30 seconds of relative translation at the
 // present velocity. It is clipped to the dial and never fires a thruster.
 const travel=Math.hypot(v.x,v.y)*scale*lookahead
 if(travel>=2){
  c.save();c.rotate(Math.atan2(-v.y,v.x))
  const end=Math.min(radius-3,travel)
  line(0,0,end,0,amber,3)
  if(end>=10){line(end,0,end-7,5,amber,2.7);line(end,0,end-7,-5,amber,2.7)}
  else ring(end,0,2,amber,1,amber)
  c.restore()
 }
 ring(0,0,3.8,'#f3fcff',1.8,'#051324')
 c.save();c.translate(x,y);c.rotate(Math.PI/4)
 c.strokeStyle='#071823';c.lineWidth=5;c.strokeRect(-7,-7,14,14)
 c.strokeStyle=ice;c.lineWidth=2.8;c.strokeRect(-7,-7,14,14)
 c.restore();c.restore()
 c.textAlign='center';c.textBaseline='middle'
 for(const [text,at,color] of [[ahead,-89,ice],[rate,89,amber]] as const){
  c.beginPath();c.roundRect(-79,at-15,158,30,10)
  c.fillStyle='#061521';c.fill()
  c.strokeStyle='#587388';c.lineWidth=1.5;c.stroke()
  c.font='600 20px "IBM Plex Mono",monospace';c.fillStyle=color;c.fillText(text,0,at+1,148)
 }
 c.restore()
}
