type Choice={outcome:'accepted'|'dismissed'}
type InstallEvent=Event&{prompt():Promise<Choice|void>,userChoice:Promise<Choice>}
type HomeScreenNavigator=Navigator&{standalone?:boolean}
export type PwaStatus={installed:boolean,canInstall:boolean,ios:boolean,ready:boolean,update:boolean}

const listeners=new Set<()=>void>()
const changed=()=>{for(const listener of listeners)listener()}
const display=typeof matchMedia==='function'?matchMedia('(display-mode: standalone)'):undefined
let offer:InstallEvent|undefined
let installed=false,ready=false,update=false

export function pwaStatus():PwaStatus{
 const nav=typeof navigator==='undefined'?undefined:navigator as HomeScreenNavigator
 const ios=!!nav&&(/iPad|iPhone|iPod/.test(nav.userAgent)||nav.platform==='MacIntel'&&nav.maxTouchPoints>1)
 const active=!!(installed||display?.matches||nav?.standalone)
 return {installed:active,canInstall:!!offer&&!active,ios,ready,update}
}

export function onPwaChange(listener:()=>void){
 listeners.add(listener)
 return ()=>{listeners.delete(listener)}
}

// Browsers issue a single-use event. Call prompt synchronously within
// the pilot's gesture, even if a service worker update is still loading.
export async function installApp():Promise<Choice['outcome']|'unavailable'>{
 const prompt=offer
 if(!prompt||pwaStatus().installed)return 'unavailable'
 offer=undefined
 try{
  const choice=await prompt.prompt()??await prompt.userChoice
  return choice.outcome
 }catch{return 'unavailable'}
 finally{changed()}
}

async function register(){
 const workers=navigator.serviceWorker
 const scope=new URL(import.meta.env.BASE_URL,document.baseURI).href
 const registration=await workers.register(scope+'sw.js',{scope,updateViaCache:'none'})
 const watched=new WeakSet<ServiceWorker>()
 let checked:ServiceWorker|undefined
 function refresh(){
  const {active,installing,waiting}=registration
  for(const worker of [active,installing,waiting])if(worker&&!watched.has(worker)){
   watched.add(worker)
   worker.addEventListener('statechange',refresh)
  }
  // Keep the autopilot, timers and unsaved controls intact. The browser
  // activates the waiting copy when the last controlled tab closes.
  const pending=!!(waiting&&active&&waiting!==active)
  if(pending!==update){update=pending;changed()}
  if(active?.state!=='activated'||checked===active)return
  checked=active
  const channel=new MessageChannel()
  channel.port1.onmessage=event=>{
   channel.port1.close()
   if(registration.active===active&&ready!==(event.data===true)){
    ready=event.data===true
    changed()
   }
  }
  active.postMessage('perilune:check', [channel.port2])
 }
 registration.addEventListener('updatefound',refresh)
 refresh()
 // A flight can stay open across deployments. Check on return to a
 // long-running tab so an upgrade can finish before the next departure.
 let last=Date.now()
 document.addEventListener('visibilitychange',()=>{
  if(document.hidden||Date.now()-last<3600000)return
  last=Date.now()
  checked=undefined
  refresh()
  void registration.update().catch(()=>{})
 })
}

if(typeof window!=='undefined'){
 const updateLayout=()=>{
  const nav=navigator as HomeScreenNavigator
  const active=pwaStatus().ios&&(display?.matches||nav.standalone===true)
  if(typeof document!=='undefined')document.documentElement.classList.toggle('ios-standalone',active)
 }
 updateLayout()
 display?.addEventListener?.('change',()=>{updateLayout();changed()})
 window.addEventListener('pageshow',updateLayout)
 window.addEventListener('beforeinstallprompt',event=>{
  event.preventDefault()
  offer=event as InstallEvent
  changed()
 })
 window.addEventListener('appinstalled',()=>{
  installed=true
  offer=undefined
  changed()
 })
 if(import.meta.env?.PROD&&window.isSecureContext&&'serviceWorker' in navigator){
  const start=()=>void register().catch(()=>{
   // Private browsing or a full storage quota must not block live flight.
   window.addEventListener('online',()=>void register().catch(()=>{}),{once:true})
  })
  if(document.readyState==='complete')start()
  else window.addEventListener('load',start,{once:true})
 }
}
