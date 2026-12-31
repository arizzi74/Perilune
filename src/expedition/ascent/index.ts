import type {Controls} from '../../ui/controls'
import type {LaunchBridge} from './bridge'
import {recovery} from './relaunch'
import './launch.css'

// Load the launch site, booster and special cameras only on demand. A
// launch uses the existing display, with a separate physical state until
// the pilot commits the orbit. Closing during loading cancels the request.
export class LaunchDesk{
 readonly panel=document.createElement('dialog')
 bridge?:LaunchBridge
 private revision=0
 get active(){return this.panel.open}
 constructor(private c:Controls){
  const p=this.panel
  p.id='ascent';p.setAttribute('aria-label','Starship launch from Texas')
  document.body.append(p)
  p.addEventListener('cancel',e=>{
   e.preventDefault()
   if(this.bridge)this.bridge.escape()
   else this.close()
  })
  document.addEventListener('visibilitychange',()=>{if(document.hidden)this.interrupt()})
  window.addEventListener('pagehide',()=>this.interrupt())
  window.addEventListener('blur',()=>this.bridge?.release())
  c.hud.view.canvas.addEventListener('webglcontextlost',()=>{
   this.interrupt()
   // The launch scene shares the flight renderer, but has its own meshes.
   if(this.bridge)c.hud.view.releaseInstanceBuffers(this.bridge.scene.scene)
  })
 }
 interrupt(){this.bridge?.interrupt()}
 open(light='day',step=''){
  const c=this.c,p=this.panel
  if(this.active||c.exp.exclusive||c.eva.active||c.galaxy.shown||c.events.shown||c.computer.access.shown)return
  const recovered=light==='relaunch'?recovery(c.f):undefined
  if(light==='relaunch'&&!recovered){
   c.hud.toast('Recover a Starship or PL-01 on Earth to relaunch.','warn')
   return
  }
  const serial=++this.revision
  c.prepareOverlay()
  c.computer.copilot?.tick()
  p.className='as-wait'
  p.innerHTML='<div class="as-loader"><img src="'+import.meta.env.BASE_URL+'mark.svg" alt=""><p role="status">Preparing the launch pad…</p><button>Return to flight</button></div>'
  p.querySelector('button')!.onclick=()=>this.close()
  document.body.classList.add('in-ascent')
  p.showModal()
  void import('./bridge').then(({LaunchBridge})=>{
   if(this.revision!==serial||!p.open)return
   this.bridge=new LaunchBridge(this,c,light,recovered?'':step,recovered)
  }).catch(err=>{if(this.revision===serial&&p.open)this.fail(err)})
 }
 private fail(err:unknown){
  console.warn('Launch view unavailable',err)
  this.close()
  this.c.hud.toast('Launch view unavailable. Reload the page to try again.','warn')
 }
 frame(dt:number){
  try{this.bridge?.frame(dt)}
  catch(err){this.fail(err)}
 }
 close(){
  if(!this.active)return
  const {c,panel:p}=this
  this.revision++
  this.bridge?.dispose()
  this.bridge=undefined
  p.close();p.replaceChildren();p.className=''
  document.body.classList.remove('in-ascent')
  c.release()
  c.hud.update(true)
 }
}
