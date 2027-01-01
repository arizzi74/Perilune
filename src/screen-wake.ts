// Home Screen apps can lose the lock when iOS suspends the page.
export function keepScreenAwake(){
 if(!navigator.wakeLock)return
 let lock:WakeLockSentinel|undefined
 let pending=false,active=true
 const visible=()=>active&&document.visibilityState==='visible'
 async function sync(){
  if(!visible()){
   const previous=lock
   lock=undefined
   await previous?.release().catch(()=>{})
   return
  }
  if(pending||lock&&!lock.released)return
  pending=true
  try{
   const next=await navigator.wakeLock.request('screen')
   if(!visible()){void next.release().catch(()=>{});return}
   lock=next
   next.addEventListener('release',()=>{if(lock===next)lock=undefined},{once:true})
  }catch{
   // Power policy can deny the lock. Retry on return or user interaction.
  }finally{pending=false}
 }
 document.addEventListener('visibilitychange',sync)
 window.addEventListener('pagehide',()=>{active=false;void sync()})
 window.addEventListener('pageshow',()=>{active=true;void sync()})
 window.addEventListener('pointerup',sync,{passive:true,capture:true})
 void sync()
}
