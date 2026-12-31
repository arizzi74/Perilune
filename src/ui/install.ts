import {installApp,onPwaChange,pwaStatus,type PwaStatus} from '../pwa'
import {icon} from './icons'
import './install.css'

function instructions(status:PwaStatus){
 if(status.installed)return 'Open Perilune from your app launcher.'
 if(status.canInstall)return 'Launch Perilune in its own window from your home screen or desktop.'
 if(status.ios)return 'In Safari, tap Share, then Add to Home Screen. Turn on Open as Web App and tap Add.'
 const mac=/Mac/.test(navigator.platform),safari=/Version\/.+Safari\//.test(navigator.userAgent)
 if(mac&&safari)return 'In Safari, choose Share, then Add to Dock.'
 if(/Android/.test(navigator.userAgent))return 'In Chrome, open the menu and choose Add to Home screen, then Install.'
 if(/Edg\//.test(navigator.userAgent))return 'In Microsoft Edge, open Apps in the browser menu and choose Install this site as an app.'
 if(/Chrome\//.test(navigator.userAgent))return 'In Chrome, select the install icon in the address bar or use Cast, save and share → Install page as app.'
 return 'Use your browser’s install option if available, or open Perilune in Chrome or Safari.'
}
function installBody(status:PwaStatus){
 const lead=status.installed?'Perilune app':'Install Perilune'
 const offline=status.update?'Update available':status.ready?'Offline start ready':status.installed?'App settings':
  status.ios?'Add to Home Screen':status.canInstall?'Add to this device':'Home screen & desktop'
 const notes=status.update?'Close all Perilune tabs and app windows to finish updating.':
  status.ready?'You can start in Earth orbit offline. New destinations, streaming detail, voice and Luna need a connection.':
  'Stay online for the first launch. Some browsers limit offline storage.'
 return '<summary><img width="46" height="46" src="'+import.meta.env.BASE_URL+'icons/icon-192.png" alt="">'+
  '<span><strong>'+lead+'</strong><small id="install-status" aria-live="polite">'+offline+'</small></span>'+icon('ChevronDown',18)+'</summary>'+
  '<div class="install-copy"><p>'+instructions(status)+'</p>'+
  (status.canInstall?'<button type="button" class="primary expand" data-action="install-app">'+icon('Download',18)+'Install app</button>':'')+
  '<p class="install-offline">'+notes+'</p><p id="install-result" role="status"></p></div>'
}
export function installPanel(){
 return '<details id="app-install">'+installBody(pwaStatus())+'</details>'
}
export function watchInstall(){
 onPwaChange(()=>{
  const panel=document.querySelector<HTMLDetailsElement>('#app-install')
  if(!panel)return
  const focus=panel.contains(document.activeElement)
  panel.innerHTML=installBody(pwaStatus())
  if(focus)panel.querySelector('summary')?.focus({preventScroll:true})
 })
}
export async function promptInstall(){
 const result=await installApp()
 const msg=document.getElementById('install-result')
 if(msg)msg.textContent=result==='accepted'?'Installation accepted.':result==='dismissed'?'Installation cancelled.':'Use the install option in your browser.'
}
