import type {Controls} from '../../ui/controls'
import {dist,elapsed,fmt} from '../../ui/icons'
import {RAD} from '../../sim/math'
import {elements} from '../../sim/orbit'
import {type BurnOrder,type BurnPlan,validateBurn,startBurn,burnDelayLimit} from '../../sim/burn'
import {apsisTimes,componentNames,displayQuantity,fromSlider,initialOrder,parseQuantity,presets,sliderMax,toSlider,velocityAxes,type Component,type Preset} from './inputs'
import type {BurnRequest,BurnPrediction} from './predict'
import {BurnPlot} from './plot'
import {burnPanel} from './panel'
import './burn.css'

type Projection='plane'|'oblique'|'side'
const speed=(n:number)=>fmt(n,n<100?2:1)+' m/s'
const duration=(n:number)=>n<60?fmt(n,n<10?2:1)+' s':elapsed(Math.round(n),false)
const height=(n:number)=>Number.isFinite(n)?dist(n):'Open'
const quantity=(n:number)=>n>=100000?fmt(n/1000,1)+' t':n<1?fmt(n*1000,0)+' g':fmt(n,n<100?2:0)+' kg'
const slope=(n:number)=>fmt(n/RAD,2)+'°'
const emptyPreview='—'
const controlKeys=['delay',...velocityAxes] as const
const same=(a:BurnOrder,b:BurnOrder)=>controlKeys.every(k=>a[k]===b[k])
type Receipt={plan:BurnPlan,serial:number,estimate:BurnPrediction}

export class BurnPlanner{
 readonly dialog=document.createElement('dialog')
 private worker?:Worker
 private timer?:number
 private watchdog?:number
 private plot?:BurnPlot
 private view:Projection='oblique'
 private revision=0
 private pending=0
 private eta:Record<string,number>={}
 private span=1
 private order?:BurnOrder
 private solution?:BurnPrediction
 private confirm=false
 private reviewLock=0
 private fromMap=false
 private receipt?:Receipt
 private serial=0
 private time=0
 get active(){return this.dialog.open}
 constructor(private c:Controls){
  const d=this.dialog
  d.id='burn-planner'
  d.setAttribute('aria-labelledby','bn-title')
  d.addEventListener('cancel',e=>{e.preventDefault();this.close()})
  d.addEventListener('click',e=>{
   const button=(e.target as Element).closest<HTMLButtonElement>('[data-burn]')
   // A double tap on Review risk must not double as consent to ignition.
   if(button?.dataset.burn==='execute'&&this.confirm&&(e.detail>1||button.hasAttribute('aria-disabled')))return
   if(button&&!button.disabled){this.c.sound.tick();this.act(button.dataset.burn!)}
  })
  d.addEventListener('input',e=>{
   const el=e.target as HTMLInputElement
   if(el.type==='checkbox'&&this.solution){
    this.confirm=false
    this.reportRisk(this.solution)
    return
   }
   if(el.dataset.slider){
    const key=el.dataset.slider as Component
    this.input(key).value=displayQuantity(fromSlider(+el.value,this.span))
   }
   if(el.dataset.slider||el.dataset.quantity)this.invalidate()
  })
  d.addEventListener('keydown',e=>{
   const el=e.target as HTMLInputElement
   if(e.repeat&&el.dataset.burn==='execute'&&(e.key==='Enter'||e.key===' ')){
    e.preventDefault()
    return
   }
   if(!el.dataset.quantity)return
   if(e.key==='Enter'){el.blur();e.preventDefault();return}
   if(e.key!=='ArrowUp'&&e.key!=='ArrowDown')return
   const sign=e.key==='ArrowUp'?1:-1
   const x=(parseQuantity(el.value)||0)+sign*(e.shiftKey?10:e.altKey?.01:1)
   el.value=displayQuantity(el.dataset.quantity==='delay'?Math.max(0,x):x)
   this.invalidate()
   e.preventDefault()
  })
  d.addEventListener('focusin',e=>{
   const el=e.target as HTMLInputElement
   if(el.dataset.quantity)el.select()
  })
  this.c.hud.view.canvas.addEventListener('webglcontextlost',()=>{
   if(this.confirm&&this.solution){this.confirm=false;this.reportRisk(this.solution)}
  })
  document.body.append(d)
 }
 private find<T extends HTMLElement=HTMLElement>(s:string){return this.dialog.querySelector<T>(s)!}
 private button(key:string){return this.find<HTMLButtonElement>('[data-burn="'+key+'"]')}
 private input(key:keyof BurnOrder){return this.find<HTMLInputElement>('#bn-'+key)}
 private text(key:string,value:string){this.find('[data-value="'+key+'"]').textContent=value}
 private values():BurnOrder{
  return {delay:parseQuantity(this.input('delay').value),along:parseQuantity(this.input('along').value),
   normal:parseQuantity(this.input('normal').value),radial:parseQuantity(this.input('radial').value)}
 }
 private fill(o:BurnOrder){
  for(const key of controlKeys)this.input(key).value=displayQuantity(o[key])
  this.invalidate()
 }
 open(preset:Preset|BurnOrder='raise'){
  if(this.active)return
  const {c}=this,{f}=c
  this.fromMap=c.hud.map
  c.exp.close()
  c.prepareOverlay(false)
  this.serial=f.startCount;this.time=f.time
  this.dialog.innerHTML=burnPanel(f)
  this.dialog.showModal()
  const main=this.find('main')
  main.scrollTop=0
  main.addEventListener('scroll',()=>{
   if(!this.active)return
   const on=main.scrollTop>Math.min(150,(main.scrollHeight-main.clientHeight)*.5)
   const button=this.button('move')
   const label=on?'Chart':'Edit burn'
   if(button.textContent!==label)button.textContent=label
  },{passive:true})
  this.button('close').focus({preventScroll:true})
  this.view='oblique'
  this.plot=new BurnPlot(this.find<HTMLCanvasElement>('#bn-plot'))
  const current=elements(f.d.b,f.s.p,f.s.u)
  const limit=burnDelayLimit(f)
  this.eta={now:0,minute:60,...apsisTimes(f,limit),half:Math.floor(current.period*50)/100}
  for(const [key,t] of Object.entries(this.eta)){
   const el=this.button('time/'+key)
   el.disabled=!Number.isFinite(t)||t>limit
   el.title=el.disabled?'Outside this flight’s planning interval':(el.title||el.textContent)+' · '+duration(t)
  }
  this.text('pre-pe',height(current.pe))
  this.text('pre-ap',height(current.ap))
  this.text('pre-inc',slope(current.inc))
  this.span=sliderMax(f)
  this.fill(typeof preset==='string'?initialOrder(f,preset):preset)
 }
 private stopWorker(){
  this.worker?.terminate()
  this.worker=undefined;this.pending=0
  window.clearTimeout(this.watchdog)
 }
 close(executing=false){
  if(!this.active)return
  window.clearTimeout(this.reviewLock)
  window.clearTimeout(this.timer)
  this.stopWorker()
  this.revision++
  this.plot?.destroy();this.plot=undefined
  this.dialog.close()
  this.dialog.replaceChildren()
  this.solution=undefined;this.order=undefined
  this.c.release()
  if(!executing&&this.fromMap)this.c.screen(true)
  this.c.hud.update(true)
 }
 private status(label:string,state:'busy'|'ready'|'danger'|'warning'){
  const proceed=this.button('execute')
  window.clearTimeout(this.reviewLock)
  proceed.removeAttribute('aria-disabled')
  proceed.disabled=state==='busy'||state==='danger'
  proceed.querySelector('span')!.textContent=state==='warning'?(this.confirm?'Confirm burn':'Review risk'):'Start maneuver'
  this.dialog.dataset.state=state
  this.find('#bn-status').textContent=label
  const note=this.find('.bn-message')
  note.hidden=state!=='danger'&&state!=='busy'
  note.textContent=state==='busy'?'Computing trajectory…':state==='danger'?label:''
 }
 private project(){
  if(this.solution)this.plot?.draw(this.solution,this.view)
 }
 private invalidate(){
  const order=this.values()
  const d=Math.hypot(order.along,order.normal,order.radial)
  this.text('total',Number.isFinite(d)?speed(d):emptyPreview)
  for(const key of velocityAxes){
   const slider=this.find<HTMLInputElement>('[data-slider="'+key+'"]')
   slider.value=String(toSlider(order[key],this.span))
   slider.setAttribute('aria-valuetext',Number.isFinite(order[key])?componentNames[key]+' '+displayQuantity(order[key])+' m/s':'No value')
  }
  for(const [key,t] of Object.entries(this.eta))this.button('time/'+key).setAttribute('aria-pressed',String(order.delay===t))
  for(const preset of presets){
   const p=initialOrder(this.c.f,preset)
   this.button('preset/'+preset)?.setAttribute('aria-pressed',String(velocityAxes.every(key=>p[key]===order[key])))
  }
  for(const key of controlKeys)this.input(key).setAttribute('aria-invalid',String(!Number.isFinite(order[key])||key==='delay'&&(order.delay<0||order.delay>burnDelayLimit(this.c.f))))
  window.clearTimeout(this.timer)
  this.confirm=false
  this.find('#bn-entry').hidden=true
  this.find<HTMLInputElement>('#bn-entry input').checked=false
  this.order=order
  this.solution=undefined
  const id=++this.revision
  for(const key of ['post-pe','post-ap','post-inc','delay','duration','mass','left'])this.text(key,emptyPreview)
  const why=validateBurn(this.c.f,order)
  if(why){
   this.stopWorker()
   this.plot?.clear()
   this.status(why,'danger')
   return
  }
  this.status('Integrating the burn and calculating fuel use…','busy')
  // Only the most recent request can arm the controls. Coalesce thumb drags,
  // then terminate a stale simulation rather than enqueuing hundreds of them.
  this.timer=window.setTimeout(()=>this.predict(id,order),115)
 }
 private predict(id:number,order:BurnOrder){
  if(!this.active||id!==this.revision)return
  if(this.pending)this.stopWorker()
  const fail=()=>{
   if(id!==this.revision||!this.active)return
   this.stopWorker();this.plot?.clear()
   this.status('Prediction unavailable. Adjust a field to retry.','danger')
  }
  try{
   const w=this.worker??=new Worker(new URL('./burn.worker.ts',import.meta.url),{type:'module'})
   this.pending=id
   w.onerror=fail
   w.onmessageerror=fail
   this.watchdog=window.setTimeout(fail,40000)
   w.onmessage=(event:MessageEvent<BurnPrediction>)=>{
    const result=event.data
    if(result.id===this.pending){this.pending=0;window.clearTimeout(this.watchdog)}
    if(id!==this.revision||result.id!==id||!this.active)return
    if(result.error){this.plot?.clear();this.status(result.error,'danger');return}
    if(![result.ignition,result.cutoff,result.propellantUsed,result.remaining,result.after?.pe,result.after?.inc].every(Number.isFinite)){
     fail();return
    }
    this.solution=result
    this.text('post-pe',height(result.after.pe));this.text('post-ap',height(result.after.ap))
    this.text('post-inc',slope(result.after.inc))
    this.text('delay',duration(result.ignition));this.text('duration',duration(result.cutoff-result.ignition))
    this.text('mass',quantity(result.propellantUsed));this.text('left',speed(result.remaining))
    this.project()
    if(result.risk!=='none')this.reportRisk(result)
    else this.status(result.advisory||(result.ignition-order.delay>1?'Ignition includes extra time to turn the ship.':'The ship will turn, burn and cut thrust automatically.'),'ready')
   }
   w.postMessage({id,order,seed:this.c.f.snapshot()} satisfies BurnRequest)
  }catch{fail()}
 }
 private get followEntry(){
  return !this.find('#bn-entry').hidden&&this.find<HTMLInputElement>('#bn-entry input').checked
 }
 private reportRisk(solution:BurnPrediction){
  const f=this.c.f
  this.find('#bn-entry').hidden=!(solution.risk==='entry'&&f.s.vehicle==='pl01'&&f.d.b.atmos>0)
  let text=solution.advisory||'The new trajectory leaves a stable orbit.'
  if(this.followEntry)text+=' Guidance may use extra fuel.'
  if(this.confirm)text+=this.followEntry?' Confirm for guided entry.':' Confirm to proceed.'
  this.status(text,'warning')
 }
 private execute(){
  const {c,solution,order}=this
  if(!order||!solution||solution.id!==this.revision||this.button('execute').disabled)return
  if(!same(order,this.values())){this.invalidate();return}
  if(c.f.startCount!==this.serial||c.f.time!==this.time){
   this.status('The flight changed. Reopen the planner for a new prediction.','danger')
   return
  }
  if(solution.risk!=='none'&&!this.confirm){
   this.confirm=true
   this.reportRisk(solution)
   // Keep keyboard focus while guarding against repeated touch events.
   const proceed=this.button('execute')
   proceed.setAttribute('aria-disabled','true')
   this.reviewLock=window.setTimeout(()=>proceed.removeAttribute('aria-disabled'),380)
   return
  }
  const why=startBurn(c.f,order)
  if(why){this.status(why,'danger');return}
  const {f}=c
  if(this.followEntry&&solution.risk==='entry'&&f.s.vehicle==='pl01'&&f.d.id!=='sun'){
   f.pending={mode:'entry',target:f.d.id,km:f.d.b.orbit/1000,vehicle:f.s.vehicle}
  }
  this.receipt={plan:c.f.guidance!.burnPlan!,serial:c.f.startCount,estimate:solution}
  c.hud.view.rig.change('chase')
  this.close(true)
 }
 tick(){
  const receipt=this.receipt
  if(!receipt)return
  const {f}=this.c,{serial,plan,estimate}=receipt
  if(serial!==f.startCount){this.receipt=undefined;return}
  if(f.guidance?.burnPlan===plan)return
  this.receipt=undefined
  if(plan.phase==='complete'){
   // A long simulation step can have coasted beyond engine cutoff.
   const final=elements(f.d.b,plan.cutoffP!,plan.cutoffU!)
   this.c.exp.journal.add('Burn complete · '+speed(plan.delivered)+' · Periapsis '+height(final.pe)+' · Apoapsis '+height(final.ap)+
    ' · Inclination '+slope(final.inc)+' · Predicted '+height(estimate.after.pe)+' / '+height(estimate.after.ap)+' / '+slope(estimate.after.inc),'flight')
  }else if(plan.delivered>0)this.c.exp.journal.add('Burn stopped after '+speed(plan.delivered)+' of '+speed(plan.total)+'.','flight')
 }
 private act(value:string){
  const [cmd,arg]=value.split('/')
  switch(cmd){
   case 'close':this.close();break
   case 'move':{
    const main=this.find('main')
    main.scrollTop=this.button('move').textContent==='Chart'?0:main.scrollHeight
    break
   }
   case 'explain':{
    const help=this.find('#bn-help')
    help.hidden=!help.hidden
    this.button('explain').setAttribute('aria-expanded',String(!help.hidden))
    this.find('main').scrollTop=0
    break
   }
   case 'in':this.plot?.zoomBy(1.34);break
   case 'out':this.plot?.zoomBy(1/1.34);break
   case 'fit':this.plot?.reset();this.project();break
   case 'plane':case 'oblique':case 'side':
    this.view=cmd
    for(const id of ['plane','oblique','side'])this.button(id).setAttribute('aria-pressed',String(id===cmd))
    this.plot?.reset();this.project()
    break
   case 'time':this.input('delay').value=displayQuantity(this.eta[arg]);this.invalidate();break
   case 'preset':{
    const next=initialOrder(this.c.f,arg as Preset)
    if(arg!=='entry')next.delay=this.values().delay
    this.fill(next);break
   }
   case 'reset':this.fill(initialOrder(this.c.f,'raise'));break
   case 'reverse':{
    const el=this.input(arg as Component)
    el.value=displayQuantity(-parseQuantity(el.value));this.invalidate();break
   }
   case 'execute':this.execute();break
  }
 }
}
