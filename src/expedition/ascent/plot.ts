import type {LaunchRecorder} from './recorder'

export const traces={alt:'Altitude',speed:'Speed',dynamicPressure:'Dynamic pressure',load:'Load',prop:'Ship propellant'} as const
export type Trace=keyof typeof traces

const units={alt:['m','km'],speed:['m/s','km/s'],dynamicPressure:['Pa','kPa'],load:['g','g'],prop:['kg','t']} as const
const labelColor='#a2b9cb',cyan='#83e6f4',amber='#ffc384'
const axis=(width:number)=>({left:Math.min(52,width*.26),right:width-8})
const clamp=(v:number,min:number,max:number)=>Math.max(min,Math.min(max,v))
const tick=(time:number)=>{
 const seconds=Math.round(Math.abs(time))
 return (time<0&&seconds?'−':'')+Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0')
}

type Graph={key:Trace;width:number;height:number;w:number;h:number;top:number;bottom:number;
 left:number;right:number;start:number;end:number;min:number;range:number;length:number}
const xAt=(g:Graph,t:number)=>g.left+(g.right-g.left)*(t-g.start)/(g.end-g.start||1)
const yAt=(g:Graph,v:number)=>g.bottom-(g.bottom-g.top)*(v-g.min)/g.range

export class LaunchPlot{
 private backdrop:HTMLCanvasElement
 private graph?:Graph
 private selected=-1

 constructor(private canvas:HTMLCanvasElement,private recorder:LaunchRecorder){
  this.backdrop=canvas.ownerDocument.createElement('canvas')
 }

 timeAt(clientX:number):number{
  const {canvas,recorder}=this
  if(!recorder.length)return 0
  const {left,right}=axis(canvas.clientWidth)
  const start=recorder.sample(0).time,end=recorder.sample(recorder.length-1).time
  if(right<=left)return start
  const ratio=clamp((clientX-canvas.getBoundingClientRect().left-canvas.clientLeft-left)/(right-left),0,1)
  return recorder.sample(recorder.indexAt(start+(end-start)*ratio)).time
 }

 draw(index:number,key:Trace):void{
  const {canvas,recorder}=this,w=canvas.clientWidth,h=canvas.clientHeight,length=recorder.length
  if(w<40||h<24||!length)return
  const context=canvas.getContext('2d')
  if(!context)return
  const dpr=clamp(canvas.ownerDocument.defaultView?.devicePixelRatio||1,1,3)
  const width=Math.round(w*dpr),height=Math.round(h*dpr)
  let graph=this.graph
  // Keep the grid and full trace on a backing canvas while moving the cursor.
  if(!graph||graph.width!==width||graph.height!==height||graph.w!==w||graph.h!==h||graph.key!==key||graph.length!==length){
   graph=this.render(key,w,h,width,height)
   if(!graph)return
   this.graph=graph
   canvas.width=width;canvas.height=height
   this.selected=-1
  }
  index=clamp(Math.trunc(index),0,length-1)
  if(index===this.selected)return
  this.selected=index
  context.setTransform(1,0,0,1,0,0)
  context.drawImage(this.backdrop,0,0)
  context.setTransform(width/w,0,0,height/h,0,0)
  const point=recorder.sample(index),x=xAt(graph,point.time),y=yAt(graph,point[key])
  context.beginPath();context.moveTo(x,graph.top);context.lineTo(x,graph.bottom)
  context.lineWidth=1;context.strokeStyle='#ffc384b8';context.stroke()
  context.beginPath();context.arc(x,y,3.3,0,Math.PI*2)
  context.fillStyle=amber;context.fill()
  context.lineWidth=1.3;context.strokeStyle='#101724';context.stroke()
 }

 private render(key:Trace,w:number,h:number,width:number,height:number):Graph|undefined{
  this.backdrop.width=width;this.backdrop.height=height
  const c=this.backdrop.getContext('2d')
  if(!c)return
  const {recorder}=this,length=recorder.length,{left,right}=axis(w)
  const tagLandmarks=w>=225&&h>=64,showTimes=h>=42
  const top=tagLandmarks?18:7,bottom=h-(showTimes?17:6)
  const start=recorder.sample(0).time,end=recorder.sample(length-1).time
  let min=0,max=0,peakQ=0,qAt=NaN,stageAt=NaN
  for(let i=0;i<length;i++){
   const sample=recorder.sample(i)
   min=Math.min(min,sample[key]);max=Math.max(max,sample[key])
   if(sample.dynamicPressure>peakQ){peakQ=sample.dynamicPressure;qAt=sample.time}
   if(!Number.isFinite(stageAt)&&(sample.stage==='hot'||sample.stage==='upper'))stageAt=sample.time
  }
  const range=max-min||1,graph={key,w,h,width,height,length,left,right,top,bottom,start,end,min,range}
  c.setTransform(width/w,0,0,height/h,0,0)
  const underlay=c.createLinearGradient(0,0,0,h)
  underlay.addColorStop(0,'#0c1826');underlay.addColorStop(1,'#07111d')
  c.fillStyle=underlay;c.fillRect(0,0,w,h)

  c.lineWidth=1;c.strokeStyle='#a1c9e329';c.beginPath()
  for(const y of [top,(top+bottom)/2,bottom]){c.moveTo(left,y);c.lineTo(right,y)}
  for(let i=1;i<4;i++){
   const x=left+(right-left)*i/4
   c.moveTo(x,top);c.lineTo(x,bottom)
  }
  c.stroke()

  const line=new Path2D()
  for(let i=0;i<length;i++){
   const p=recorder.sample(i)
   line.lineTo(xAt(graph,p.time),yAt(graph,p[key]))
  }
  const area=new Path2D(line)
  area.lineTo(xAt(graph,end),bottom);area.lineTo(left,bottom);area.closePath()
  const wash=c.createLinearGradient(0,top,0,bottom)
  wash.addColorStop(0,'#73e5fb36');wash.addColorStop(1,'#73e5fb07')
  c.fillStyle=wash;c.fill(area)

  c.font='10px "IBM Plex Mono", ui-monospace, monospace';c.textBaseline='middle'
  const landmarks=[{time:qAt,label:'Max Q',color:'#a4cfe4'},{time:stageAt,label:'Staging',color:'#c0b9e8'}]
   .filter(marker=>Number.isFinite(marker.time)).sort((a,b)=>a.time-b.time)
  let lastLabel=left-6
  c.textAlign='left';c.setLineDash([2,4])
  landmarks.forEach(({time,label,color},i)=>{
   const x=xAt(graph,time)
   c.beginPath();c.moveTo(x,top);c.lineTo(x,bottom);c.strokeStyle=color+'80';c.stroke()
   if(!tagLandmarks)return
   const labelWidth=c.measureText(label).width
   const xLabel=clamp(i===0&&landmarks.length>1?x-labelWidth-4:x+4,left,right-labelWidth)
   if(xLabel<lastLabel+5)return
   c.fillStyle=color;c.fillText(label,xLabel,8);lastLabel=xLabel+labelWidth
  })
  c.setLineDash([])
  c.lineWidth=1.6;c.lineJoin='round';c.lineCap='round';c.strokeStyle=cyan;c.stroke(line)

  const high=min+range,large=key!=='load'&&Math.max(Math.abs(min),Math.abs(high))>=1000
  const label=(v:number)=>Number((v/(large?1000:1)).toPrecision(3)).toString().replace('-','−')+' '+units[key][large?1:0]
  c.fillStyle=labelColor;c.textAlign='right'
  c.fillText(label(high),left-6,top,left-9)
  c.fillText(label(min),left-6,bottom,left-9)
  if(showTimes){
   const first=tick(start),last=tick(end)
   c.textAlign='left';c.fillText(first,left,bottom+10)
   if(first!==last&&right-left>=61){c.textAlign='right';c.fillText(last,right,bottom+10)}
  }
  return graph
 }
}
