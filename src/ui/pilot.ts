import {PerspectiveCamera} from 'three'
import {Flight} from '../sim/flight'
import {flightVelocity} from '../sim/telemetry'
import {clamp,forward,RAD,wrap} from '../sim/math'

// The pitch ladder follows the gravity frame. Flight path and nose use
// independent vectors so a pilot can see drift and velocity during a slew.
export class PilotDisplay{
 private ctx:CanvasRenderingContext2D
 constructor(public canvas:HTMLCanvasElement){
  this.ctx=canvas.getContext('2d')!
 }
 draw(f:Flight,cam:PerspectiveCamera){
  const {s,d}=f,w=innerWidth,h=innerHeight,ratio=Math.min(devicePixelRatio,2)
  const c=this.ctx,canvas=this.canvas
  const width=Math.round(w*ratio),height=Math.round(h*ratio)
  if(canvas.width!==width||canvas.height!==height){
   canvas.width=width;canvas.height=height
  }
  c.setTransform(ratio,0,0,ratio,w*ratio/2,h*ratio/2)
  c.clearRect(-w/2,-h/2,w,h)
  const small=h<525||w<640,tiny=h<635&&w<640
  const inv=cam.quaternion.clone().invert()
  const n=d.n.clone().applyQuaternion(inv)
  const pitch=Math.asin(clamp(-n.z,-1,1)),roll=Math.atan2(n.x,n.y)
  const focus=.5*h/Math.tan(cam.fov*.5*RAD)
  const span=Math.min(h*(small?.185:.19),w*.335)
  const extent=Math.min(h*.195,w*.2,124)
  const line=(x:number,y:number,a:number,b:number)=>{
   c.moveTo(x,y);c.lineTo(a,b)
  }
  c.save()
  c.shadowBlur=3*ratio;c.shadowColor='#030709c9'
  c.font='500 '+(small?10:11)+'px "IBM Plex Mono",monospace'
  c.textAlign='center';c.textBaseline='middle'
  c.fillStyle=c.strokeStyle='#c2fbfc'
  c.lineWidth=1.15
  const half=small?25:37
  c.save()
  c.rotate(roll)
  const step=h<520?10:5
  for(let level=-90;level<=90;level+=step){
   const a=pitch-level*RAD
   if(Math.abs(a)>Math.PI*.48)continue
   const y=focus*Math.tan(a)
   if(Math.abs(y)>span)continue
   const wide=level%10===0
   c.globalAlpha=clamp(1.0-(Math.abs(y)/span)**2)*(!level?.95:wide?.79:.54)
   c.setLineDash(level>=0?[]:[4,3])
   c.beginPath()
   for(const side of [-1,1]){
    const x=side*extent*(level===0?1.08:wide?.79:.58)
    line(half*side,y,x,y)
    if(wide&&level)c.lineTo(x,y+5*Math.sign(level))
    if(wide&&!tiny)c.fillText(String(level),x+side*17,y)
   }
   c.stroke()
  }
  c.restore()
  if(!f.ap&&!f.paused&&!s.onGround&&!tiny&&Math.abs(n.z)<.998){
   // Direction of gaze in the local north-east frame.
   const look=forward(cam.quaternion)
   const heading=wrap(Math.atan2(look.dot(d.east),look.dot(d.north)))/RAD
   const y=-Math.min(.279*h,h/2-(small&&w<640?170:85))
   const dist=small?3.5:5.1
   const hdg=Math.round(heading)%360
   if(y<-span-12){
    c.globalAlpha=.87
    c.fillText(String(hdg).padStart(3,'0')+'°',0,y)
    c.beginPath()
    for(let i=5*Math.floor(heading/5)-30;i<=heading+30;i+=5){
     const x=(i-heading)*dist
     if(Math.abs(x)<24||Math.abs(x)>dist*27)continue
     const main=i%15===0
     line(x,y+10,x,y+(main?3:6))
     if(main&&Math.abs(x)>38)c.fillText(String((i+360)%360).padStart(3,'0'),x,y-6)
    }
    line(-4,y+9,0,y+13);c.lineTo(4,y+9);c.stroke()
   }
  }
  const vel=flightVelocity(s,d).clone()
  if(!s.onGround&&vel.lengthSq()>.04){
   const p=vel.normalize().applyQuaternion(inv),retro=p.z>0
   if(retro)p.negate()
   const x=-focus*p.x/p.z,y=focus*p.y/p.z
   if(Math.abs(x)<w*.41&&Math.abs(y)<h*.28){
    c.globalAlpha=.94
    c.strokeStyle=retro?'#ffc676':'#9af9b5';c.lineWidth=1.6
    c.beginPath();c.arc(x,y,8,0,2*Math.PI);c.stroke()
    c.beginPath()
    if(retro){
     line(x-5,y-5,x+5,y+5);line(x+5,y-5,x-5,y+5)
    }
    line(x-20,y,x-9,y);line(x+9,y,x+20,y);line(x,y-9,x,y-15)
    c.stroke()
   }
  }
  c.restore()
 }
}
