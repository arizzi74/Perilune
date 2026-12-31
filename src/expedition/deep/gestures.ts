// One surface for mouse drag, single-touch orbit, two-finger pinch and
// keyboard steering. Own capture only in the live preview, never the map.
type Position={x:number,y:number}
type Actions={
 map:()=>boolean
 orbit:()=>boolean
 turn:(az:number,el:number)=>void
 zoom:(scale:number)=>void
 swipe:(right:boolean)=>void
 center:()=>void
}
export function attachOrbit(stage:HTMLElement,controls:Actions){
 const pointers=new Map<number,Position>()
 let start:Position|undefined,turning=false
 const length=()=>{
  const [a,b]=pointers.values()
  return b?Math.hypot(a.x-b.x,a.y-b.y):0
 }
 const cancel=()=>{
  pointers.clear();start=undefined;turning=false
  stage.classList.remove('by-dragging')
 }
 stage.addEventListener('pointerdown',e=>{
  if(controls.map()||e.button!==0||pointers.size>=2||(e.target as Element).closest('button'))return
  const p={x:e.clientX,y:e.clientY}
  if(!pointers.size)start=p
  else start=undefined
  stage.setPointerCapture(e.pointerId)
  pointers.set(e.pointerId,p)
 })
 stage.addEventListener('pointermove',e=>{
  const last=pointers.get(e.pointerId)
  if(!last||controls.map())return
  const prev=length()
  const p={x:e.clientX,y:e.clientY}
  if(pointers.size===2){
   pointers.set(e.pointerId,p)
   const next=length()
   if(Math.min(prev,next)>6)controls.zoom(next/prev)
  }else if(start&&controls.orbit()){
   if(!turning&&Math.hypot(p.x-start.x,p.y-start.y)<3)return
   turning=true;stage.classList.add('by-dragging')
   const scale=150/Math.max(145,Math.min(stage.clientWidth,stage.clientHeight))
   controls.turn((p.x-last.x)*scale,(p.y-last.y)*scale)
   pointers.set(e.pointerId,p)
  }
 })
 stage.addEventListener('pointerup',e=>{
  if(!pointers.delete(e.pointerId)||pointers.size)return
  const swipe=!turning&&!controls.map()&&!controls.orbit()&&start
  cancel()
  if(!swipe)return
  const x=e.clientX-swipe.x,y=e.clientY-swipe.y
  if(Math.abs(x)>Math.max(Math.abs(y),55))controls.swipe(x>0)
 })
 stage.addEventListener('lostpointercapture',e=>{if(pointers.has(e.pointerId))cancel()})
 stage.addEventListener('pointercancel',cancel)
 stage.addEventListener('dblclick',e=>{
  if(controls.orbit()&&!(e.target as Element).closest('button'))controls.center()
 })
 stage.addEventListener('wheel',e=>{
  if(controls.map())return
  e.preventDefault();controls.zoom(Math.exp(-e.deltaY*.0017))
 },{passive:false})
 stage.addEventListener('keydown',e=>{
  if(e.target!==stage||!controls.orbit())return
  const step=e.shiftKey?2:10
  if(e.key==='Home')controls.center()
  else if(e.key==='='||e.key==='+')controls.zoom(1.26)
  else if(e.key==='-')controls.zoom(1/1.26)
  else if(e.key.startsWith('Arrow'))controls.turn(e.key==='ArrowLeft'?-step:e.key==='ArrowRight'?step:0,e.key==='ArrowUp'?-step:e.key==='ArrowDown'?step:0)
  else return
  e.stopPropagation();e.preventDefault()
 })
 return cancel
}
