import {clamp} from '../../sim/math'
import {bands,indexAt,type Channel,type Target} from './model'

function screen(c:HTMLCanvasElement){
 const w=c.clientWidth,h=c.clientHeight,dpr=Math.min(devicePixelRatio||1,2.5)
 c.width=Math.floor(w*dpr);c.height=Math.floor(h*dpr)
 const g=c.getContext('2d')!
 g.scale(dpr,dpr)
 return {g,w,h}
}
const format=(v:number)=>Math.abs(v)>99?v.toFixed():Math.abs(v)<2?v.toFixed(2):v.toFixed(1)
function rect(w:number,h:number){return {l:w<400?43:53,r:w-16,top:40,low:h-35}}
export function channelAt(c:HTMLCanvasElement,x:number){
 const {width:w,left}=c.getBoundingClientRect()
 const {l,r}=rect(w,0)
 return indexAt(.6+4.6*(x-left-l)/(r-l))
}
export function chart(c:HTMLCanvasElement,data:Channel[],bin:number,band:number,model:boolean){
 const {g,w,h}=screen(c),{l,r,top,low}=rect(w,h)
 const max=Math.max(.1,...data.map(p=>Math.max(p.model,p.observed+p.sigma)))
 const min=Math.min(0,...data.map(p=>Math.min(p.model,p.observed-p.sigma)))
 const scale=(low-top)/(max-min)
 const px=(x:number)=>l+(x-.6)/4.6*(r-l),py=(y:number)=>top+(max-y)*scale
 const path=(x:number,y:number,a:number,b:number,color:string,size=1)=>{
  g.strokeStyle=color;g.lineWidth=size;g.beginPath();g.moveTo(x,y);g.lineTo(a,b);g.stroke()
 }
 const tone=bands[band].tone
 g.font='11px Plex, ui-monospace, monospace';g.textAlign='right';g.textBaseline='middle'
 for(let i=0;i<=4;i++){
  const v=max-(max-min)*.25*i
  path(l,py(v),r,py(v),'#8facc428')
  g.fillStyle='#9fb4c5';g.fillText(format(v),l-8,py(v),l-8)
 }
 g.textAlign='center'
 for(let i=1;i<=5;i++){
  path(px(i),top,px(i),low,'#8facc41f')
  g.fillText(String(i),px(i),low+18)
 }
 g.textAlign='right';g.fillText('µm',w-1,low+18)
 g.textAlign='center'
 for(const [j,b] of bands.entries()){
  const x=px(b.center),focus=j===band,edge=focus?.085:.05
  const halo=g.createLinearGradient(0,top-12,0,low)
  halo.addColorStop(0,b.tone+(focus?'42':'1b'));halo.addColorStop(1,b.tone+'04')
  g.fillStyle=halo;g.fillRect(px(b.center-edge),top-12,px(b.center+edge)-px(b.center-edge),low-top+12)
  g.fillStyle=b.tone
  g.font=(focus?'bold ':'')+(w<430?'11px':'12px')+' Inter, sans-serif'
  g.fillText(b.symbol,x,14)
 }
 if(model){
  g.beginPath();g.lineWidth=1.6;g.strokeStyle='#8cdff3'
  for(const p of data)g.lineTo(px(p.x),py(p.model))
  g.stroke()
 }
 for(let j=0;j<data.length;j++){
  const p=data[j],x=px(p.x),y=py(p.observed)
  path(x,y-p.sigma*scale,x,y+p.sigma*scale,'#c7d7e35c')
  g.fillStyle=Math.abs(p.x-bands[band].center)<.076?tone:'#eeeff7cf'
  const a=w<400?1:1.55
  g.beginPath();g.arc(x,y,a,0,Math.PI*2);g.fill()
 }
 const hit=data[bin],x=px(hit.x),y=py(hit.observed)
 path(x,top-11,x,low+1,tone+'ae')
 g.fillStyle=tone;g.beginPath();g.arc(x,y,4.2,0,Math.PI*2);g.fill()
 g.strokeStyle='#11283e';g.lineWidth=1.2;g.stroke()
 const ramp=g.createLinearGradient(l,0,r,0)
 for(const [i,t] of ['#ffb176','#f66d6e','#ab79ac','#877691','#776f91','#695995'].entries())ramp.addColorStop(i/5,t)
 g.fillStyle=ramp;g.fillRect(l,low+2,r-l,2)
}

// A magnified illustration of the illuminated limb, independent of the ppm
// calculation. The chart below it uses true radii and companion dilution.
export function transit(c:HTMLCanvasElement,t:Target){
 const {g,w,h}=screen(c)
 if(!w||!h)return
 const x=.81*w,y=h*.58,r=Math.min(w*.27,h*.59)
 const hot=t.starTemp>6600,red=t.starTemp<4400
 const rgb=hot?'116,178,255':red?'248,89,37':'255,172,78'
 const glow=(x:number,y:number,r:number,colors:string[])=>{
  const a=g.createRadialGradient(x,y,0,x,y,r)
  colors.forEach((v,i)=>a.addColorStop(i/(colors.length-1),v))
  g.fillStyle=a;g.fillRect(x-r,y-r,2*r,2*r)
 }
 glow(x,y,r*2.7,['rgba('+rgb+',1)','rgba('+rgb+',.42)','rgba('+rgb+',.04)','transparent'])
 const hotTint=hot?'#b9d6ff':red?'#ff6027':'#ffc257'
 glow(x,y,r*1.03,['#fffffb','#fff9de',hotTint,'rgba('+rgb+',0)'])
 const star=84
 g.save()
 g.beginPath();g.arc(x,y,r*.855,0,Math.PI*2);g.clip()
 glow(x,y,r*.86,['#ffffff','#fffbe6',hot?'#c3eaff':red?'#ffcb71':'#ffe899',hotTint])
 let seed=star
 const rand=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}
 for(let i=0;i<5000;i++){
  const xx=rand()*2-1,yy=rand()*2-1
  if(xx*xx+yy*yy>1)continue
  g.fillStyle=i%2?'#ffffff30':'#853e1d18'
  g.fillRect(x+xx*r*.86,y+yy*r*.86,r*.015,r*.011)
 }
 g.restore()
 const q=r*clamp(.24+1.6*t.radius/t.starRadius,.28,.61),cx=x-r*.50,cy=y-r*.064
 const haze=t.molar>0
 glow(cx,cy,q*1.31,['#020509','#020509',haze?'rgba(246,246,219,.8)':'#020509','transparent'])
 g.fillStyle='#02060d'
 g.beginPath();g.arc(cx,cy,q,0,Math.PI*2);g.fill()
 if(haze){
  g.save();g.clip()
  const a=g.createRadialGradient(cx,cy,q*.8,cx,cy,q)
  a.addColorStop(0,'transparent');a.addColorStop(.84,'#25558980');a.addColorStop(1,'#b3edff')
  g.fillStyle=a;g.fillRect(cx-q,cy-q,q*2,q*2)
  g.restore()
 }
}
