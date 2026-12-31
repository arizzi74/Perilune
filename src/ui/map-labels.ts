import {Key} from '../sim/world'
import {TAU,clamp} from '../sim/math'

type Box={left:number,top:number,width:number,height:number}
export type Marker=Box&{x:number,y:number,id:Key,rad:number,name:string,note?:string,priority:number,color:string}
export type ScreenPoint={x:number,y:number}
export const marker=(id:Key,x:number,y:number,rad:number,name:string,priority:number,color:string,note?:string):Marker=>
 ({id,x,y,rad,name,priority,color,note,left:0,top:0,width:0,height:0})

export function hitAt(markers:Marker[],x:number,y:number){
 const offset=(p:ScreenPoint)=>Math.hypot(x-p.x,y-p.y)
 return markers.find(p=>p.width&&x>=p.left-3&&x<=p.left+p.width+3&&Math.abs(y-p.top)<=p.height/2+3)
  ||markers.filter(p=>offset(p)<p.rad+(p.rad<4?4:11)).sort((a,b)=>offset(a)-offset(b))[0]
}

// If two stars project onto almost the same spot, keep the exact point
// on the chart and attach one of their symbols with a short leader line.
export function separate(hits:Marker[],x:number,y:number,min:number){
 const safe=(a:number,b:number)=>hits.every(p=>Math.hypot(p.x-a,p.y-b)>=min)
 if(safe(x,y))return {x,y}
 const top=innerHeight<=520?101:innerWidth<=560?168:132
 for(let step=1;step<=5;step++){
  for(let i=0;i<16;i++){
   const a=TAU*i/16,px=x+Math.sin(a)*min*step,py=y+Math.cos(a)*min*step
   if(safe(px,py)&&px>14&&py>top&&px<innerWidth-14&&py<innerHeight-60)return {x:px,y:py}
  }
 }
 return {x,y}
}

function overlaps(b:Box,x:number,y:number,w:number,h:number){
 return Math.abs(y-b.top)<(h+b.height)/2+4&&b.left<x+w+6&&b.left+b.width>x-6
}

export function drawNames(c:CanvasRenderingContext2D,hits:Marker[],reserved:Box[],phone:boolean,stars:boolean){
 c.save()
 const small=innerWidth<350||innerHeight<390
 const font=(stars?'600 ':'550 ')+(phone?stars&&!small?12:11:stars?14:13)+'px Inter'
 const info='500 '+(phone?10:11)+'px "IBM Plex Mono"'
 c.textAlign='left';c.textBaseline='middle'
 c.shadowColor='#020713';c.shadowBlur=5
 for(const item of [...hits].sort((a,b)=>b.priority-a.priority)){
  const {x,y,rad:r,name}=item
  if(!name)continue
  const center=r>54
  c.font=font
  const width=Math.ceil(c.measureText(name).width)
  let noteWidth=0
  if(item.note){c.font=info;noteWidth=Math.ceil(c.measureText(item.note).width)}
  // Prefer a two-line label. Drop the secondary distance before moving
  // a label far from its marker, or covering another destination.
  for(const full of item.note?[true,false]:[false]){
   const w=Math.max(width,full?noteWidth:0),h=full?32:small?14:17
   const gap=r+(stars?8:9),z=gap+h/2
   const options=center?[[x-w/2,y]]:[
    [x+gap,y],[x-gap-w,y],[x-w/2,y-z],[x-w/2,y+z],
    [x+gap,y-h],[x+gap,y+h],[x-gap-w,y-h],[x-gap-w,y+h]
   ]
   if(!full&&!center){
    for(let i=1;i<=(stars?6:3);i++){
     const d=gap+i*16
     for(const [a,b] of [[1,-.63],[-1,-.63],[1,.63],[-1,.63],[0,-1],[0,1],[1,0],[-1,0]])
      options.push([x+d*a+(a===0?-w/2:a<0?-w:0),y+(d+h/2)*b])
     if(stars&&phone)for(const a of [-1,1])for(const b of [-1,1]){
      options.push([x-w/2+a*d*.5,y+b*(d+h/2)])
      options.push([x-w/2+a*d,y+b*(d+h/2)*.75])
     }
    }
   }
   const fits=(l:number,t:number)=>{
    if(l<8||l+w>innerWidth-8||t-h/2<5||t+h/2>innerHeight-6)return false
    if(reserved.some(box=>overlaps(box,l,t,w,h)))return false
    return hits.every(p=>p===item||Math.hypot(clamp(p.x,l,l+w)-p.x,Math.max(0,Math.abs(t-p.y)-h/2))>=p.rad+(small?2:4))
   }
   let index=options.findIndex(([l,t])=>fits(l,t))
   // A narrow landscape phone can leave only a few small gaps between
   // labels. Search those gaps in order of distance from this marker.
   if(index<0&&stars&&phone&&!full){
    for(let d=24;d<=122&&index<0;d+=6){
     for(let j=0;j<48;j++){
      const a=j*TAU/48
      const l=clamp(x-w/2+d*Math.cos(a),8,innerWidth-w-8),t=y+d*Math.sin(a)
      if(fits(l,t)){index=options.push([l,t])-1;break}
     }
    }
   }
   if(index<0)continue
   const [l,t]=options[index]
   Object.assign(item,{left:l,top:t,width:w,height:h})
   reserved.push(item)
   if(index>=4){
    const dx=clamp(x,l-4,l+w+4),dy=clamp(y,t-h/2-2,t+h/2+2)
    const length=Math.max(1,Math.hypot(dx-x,dy-y))
    c.beginPath();c.moveTo(x+(dx-x)*(r+2)/length,y+(dy-y)*(r+2)/length);c.lineTo(dx,dy)
    c.strokeStyle='#a1ccde88';c.lineWidth=.8;c.stroke()
   }
   if(center){
    c.fillStyle='rgba(2,9,16,.72)';c.beginPath();c.roundRect(l-9,t-11,w+18,22,6);c.fill()
   }
   c.font=font;c.fillStyle=item.color
   c.lineWidth=3;c.strokeStyle='#050d18c4';c.lineJoin='round'
   c.strokeText(name,l,t-(full?7:0))
   c.fillText(name,l,t-(full?7:0))
   if(full){c.fillStyle='#afc2d4';c.font=info;c.fillText(item.note!,l,t+10)}
   break
  }
 }
 c.restore()
}
