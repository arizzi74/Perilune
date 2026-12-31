import {Flight} from '../sim/flight'
import {flightVelocity} from '../sim/telemetry'
import {V,v,Q,TAU,PI,RAD,clamp,forward,up,right} from '../sim/math'
// Orthographic attitude sphere. Local horizontal frame -> ship axes.
export class Navball{
 ctx:CanvasRenderingContext2D
 last=0
 constructor(public canvas:HTMLCanvasElement){
  this.canvas.width=440;this.canvas.height=440
  this.ctx=canvas.getContext('2d')!
 }
 draw(f:Flight){
  const c=this.ctx
  const {s,d}=f
  const x=right(s.q),y=up(s.q),z=s.forward
  const dot=(u:V)=>[x.dot(u),-y.dot(u),z.dot(u)]
  const horizon=dot(d.n)
  const heading=(Math.round(Math.atan2(z.dot(d.east),z.dot(d.north))/RAD)+360)%360
  c.setTransform(2,0,0,2,220,220)
  c.clearRect(-110,-110,220,220)
  function circle(r:number,fill:string|null,stroke?:string,width=1){
   c.beginPath();c.arc(0,0,r,0,TAU)
   if(fill){c.fillStyle=fill;c.fill()}
   if(stroke){c.lineWidth=width;c.strokeStyle=stroke;c.stroke()}
  }
  function line(a:number,b:number,x:number,y:number,color:string,w=1){
   c.lineWidth=w;c.strokeStyle=color;c.beginPath();c.moveTo(a,b);c.lineTo(x,y);c.stroke()
  }
  circle(103,'#0309129e','#90adc44e')
  circle(97,'#09111de3','#61768a70',1.8)
  for(let i=0;i<120;i++){
   const a=TAU*i/120,ss=Math.sin(a),cc=-Math.cos(a),r=i%10===0?96:i%5===0?93:90
   line(ss*87,cc*87,ss*r,cc*r,i%5===0?'#d8edf8ab':'#b5cfe287',i%10===0?1.8:1)
  }
  c.save()
  const R=82
  const sky=c.createLinearGradient(-12,-79,10,75)
  sky.addColorStop(0,'#2c627e');sky.addColorStop(.52,'#1f455b');sky.addColorStop(1,'#0c182b')
  circle(R,null,'#344358',4)
  c.clip()
  c.fillStyle=sky;c.fillRect(-84,-84,168,168)
  const brown=c.createLinearGradient(0,-69,0,79)
  brown.addColorStop(0,'#544642');brown.addColorStop(.55,'#3f3633');brown.addColorStop(1,'#201e22')
  // Project the hemispherical horizon as an ellipse.
  const roll=Math.atan2(horizon[0],-horizon[1])
  c.save();c.rotate(roll)
  c.beginPath();c.arc(0,0,R+.5,0,PI)
  for(let i=-90;i<=90;i+=2)c.lineTo(R*Math.sin(i*RAD),R*horizon[2]*Math.cos(i*RAD))
  c.closePath();c.fillStyle=brown;c.fill()
  c.restore()
  const [nx,ny,nz]=dot(d.north),[ex,ey,ez]=dot(d.east),[ax,ay,az]=horizon
  function spot(lon:number,lat:number){
   const b=Math.cos(lon)*Math.cos(lat),a=Math.sin(lon)*Math.cos(lat),h=Math.sin(lat)
   return [(nx*b+ex*a+ax*h)*R,(ny*b+ey*a+ay*h)*R,nz*b+ez*a+az*h]
  }
  function path(isLat:boolean,angle:number,style:string,width:number){
   c.beginPath()
   let pen=false
   for(let i=isLat?0:-90;i<=(isLat?360:90);i+=3){
    const [u,w,k]=isLat?spot(i*RAD,angle*RAD):spot(angle*RAD,i*RAD)
    if(k<-.009){pen=false;continue}
    if(!pen)c.moveTo(u,w);else c.lineTo(u,w)
    pen=true
   }
   c.strokeStyle=style;c.lineWidth=width;c.stroke()
  }
  for(let i=0;i<360;i+=15)path(false,i,i%90===0?'#def6ff68':i%30===0?'#d1e8f75c':'#d1e8f72f',i%90===0?1:.75)
  for(let i=-75;i<=75;i+=15)path(true,i,i===0?'#ddf5ffb8':i%30===0?'#d2e8f95c':'#d2e8f936',i===0?1.45:.85)
  c.font='600 10px "IBM Plex Mono",monospace';c.textAlign='center';c.textBaseline='middle'
  for(let lon=0;lon<360;lon+=30){
   const [x0,y0,k]=spot(lon*RAD,9*RAD)
   if(k>.3){
    c.save();c.translate(x0,y0);c.rotate(roll)
    c.fillStyle='#caebf9db';c.fillText(({0:'N',90:'E',180:'S',270:'W'} as Record<number,string>)[lon]||String(lon),0,0)
    c.restore()
   }
  }
  for(const a of [-45,-30,-15,15,30,45]){
   const [x0,y0,k]=spot(heading*RAD,a*RAD)
   if(k>.25){
    c.save();c.translate(x0,y0);c.rotate(roll)
    line(-12,0,-3,0,'#f3fcffcd',1.2);line(3,0,12,0,'#f3fcffcd',1.2)
    if(Math.abs(a)%30===0){c.fillStyle='#eefbffbe';c.fillText(String(Math.abs(a)),23,0)}
    c.restore()
   }
  }
  const shade=c.createRadialGradient(-13,-21,23,0,0,83)
  shade.addColorStop(0,'#68bded09');shade.addColorStop(.65,'#09111b20');shade.addColorStop(1,'#010409ad')
  c.fillStyle=shade;c.fillRect(-84,-84,168,168)
  function marker(p:V,type:'pro'|'ret'|'target'){
   const [x1,y1,k]=dot(p.normalize())
   if(k<0)return
   c.save();c.translate(x1*R,y1*R)
   if(type==='target'){
    c.strokeStyle='#52f1f3';c.lineWidth=1.6;c.rotate(.7854);c.strokeRect(-4,-4,8,8)
   }else{
    const col='#ace994'
    circle(8,'#08192152',col,1.8)
    line(-12,0,-8,0,col,2);line(8,0,12,0,col,2);line(0,-8,0,-12,col,2)
    if(type==='ret'){line(-5,-5,5,5,col,1.4);line(-5,5,5,-5,col,1.4)}
   }
   c.restore()
  }
  const vel=flightVelocity(s,d)
  if(vel.length()>.3){marker(vel.clone(),'pro');marker(vel.clone().negate(),'ret')}
  if(f.gateTarget||f.target!==s.primary)marker(f.targetVector(),'target')
  c.restore()
  circle(83,null,'#9cc1d361',1.5)
  // Fixed nose reference
  const amber='#ffb55e'
  c.beginPath();c.moveTo(-44,0);c.lineTo(-22,0);c.lineTo(-15,6);c.lineTo(-11,6)
  c.moveTo(44,0);c.lineTo(22,0);c.lineTo(15,6);c.lineTo(11,6)
  c.strokeStyle='#151616';c.lineWidth=4;c.stroke()
  c.strokeStyle=amber;c.lineWidth=2.6;c.stroke()
  circle(2.4,amber)
  c.fillStyle=amber;c.beginPath();c.moveTo(-5,-80);c.lineTo(0,-71);c.lineTo(5,-80);c.fill()
  c.fillStyle='#07111a';c.strokeStyle='#8cabb86e';c.lineWidth=1.2
  c.beginPath();c.roundRect(-25,-105,50,21,5);c.fill();c.stroke()
  c.font='500 13px "IBM Plex Mono",monospace';c.fillStyle='#f0f8ff';c.textAlign='center';c.textBaseline='middle'
  c.fillText(String(heading).padStart(3,'0')+'°',0,-94)
 }
}
