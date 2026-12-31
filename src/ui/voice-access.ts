import {icon} from './icons'
import {canEncrypt,KeyError,minPassphrase,OpenAIKey} from './openai-key'
import './voice-access.css'

type Screen='edit'|'unlock'|'ready'|'remove'|'damaged'
const end='<button class="primary" type="button" id="voice-done">Done</button>'
const cancel='<button class="secondary" type="button" id="voice-cancel">Cancel</button>'
const remove='<button class="voice-link" type="button" id="voice-remove">'+icon('Trash2',15)+'Remove key</button>'
const caution='Only enter your key on a site you trust. Code on this page can use an unlocked key.'
const plainRisk='Saved without encryption. Anyone using this browser profile and other apps on this origin can read your key.'
const passphraseHelp='Use at least '+minPassphrase+' characters. Perilune never saves your passphrase. If you forget it, replace the saved key.'

function secret(id:string,label:string,max:number,placeholder:string,optional=false){
 return '<div class="voice-field"><label for="'+id+'">'+label+'</label>'+
  '<div class="voice-secret"><input id="'+id+'" type="password" maxlength="'+max+'" autocomplete="off" '+
  'autocapitalize="none" autocorrect="off" spellcheck="false" placeholder="'+placeholder+'" '+(optional?'':'required')+'>'+
  '<button class="tool" aria-label="Show '+label+'" type="button" data-reveal="'+id+'" id="'+id+'-reveal">'+icon('Eye',18)+'</button></div></div>'
}

export class VoiceAccess{
 private dialog=document.createElement('dialog')
 private vault=new OpenAIKey(new URL(import.meta.env.BASE_URL,document.baseURI).pathname)
 private screen:Screen='edit'
 private pending?:{purpose:'voice'|'luna',promise:Promise<boolean>,finish:(ok:boolean)=>void}
 private revision=0
 private busy=false
 beforeShow=()=>{}
 onSessionEnd=()=>{}
 onChange=()=>{}
 constructor(private notice:(message:string)=>void){
  const el=this.dialog
  el.id='voice-access'
  el.setAttribute('aria-labelledby','voice-title')
  el.innerHTML=`
   <header><span class="voice-symbol">${icon('AudioWaveform',23)}</span>
    <div><small>Flight computer</small><h2 id="voice-title">OpenAI API key</h2></div>
    <button class="tool" aria-label="Close API key settings" id="voice-close" type="button" autofocus>${icon('X',19)}</button>
   </header>
   <div id="voice-body"></div><p role="alert" id="voice-error" hidden></p>`
  document.body.append(el)
  this.get('voice-close').onclick=()=>this.close()
  el.addEventListener('cancel',e=>{e.preventDefault();this.close()})
  el.addEventListener('close',()=>{if(!el.open&&this.get('voice-body').childElementCount)this.close()})
  el.addEventListener('click',e=>{
   if(e.target!==el)return
   const b=el.getBoundingClientRect()
   if(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom)this.close()
  })
  window.addEventListener('storage',e=>{
   if(e.key===null||e.key===this.vault.name)this.sync()
  })
  window.addEventListener('pagehide',()=>{
   if(this.shown)this.close()
   this.forget()
  })
  window.addEventListener('pageshow',e=>{if(e.persisted)this.sync()})
 }
 get shown(){return this.dialog.open}
 get configured(){return this.vault.configured}
 get valid(){return !!this.key()}
 key(){return this.vault.key()}
 private get<T extends HTMLElement=HTMLElement>(id:string){return this.dialog.querySelector<T>('#'+id)!}
 private input(id:string){return this.get<HTMLInputElement>(id)}
 private changed(previous:string|undefined){
  if(previous&&previous!==this.key())this.onSessionEnd()
  this.onChange()
 }
 private sync(){
  const previous=this.key()
  if(!this.vault.refresh())return
  // Never start the microphone just because a different tab added a key.
  if(this.shown)this.close()
  this.changed(previous)
 }
 forget(){
  const previous=this.key()
  this.vault.lock()
  if(previous!==this.key())this.changed(previous)
 }
 manage(){this.show()}
 requireKey(purpose:'voice'|'luna'='voice'):Promise<boolean>{
  this.sync()
  if(this.valid)return Promise.resolve(true)
  if(this.pending)return this.pending.purpose===purpose?this.pending.promise:Promise.resolve(false)
  let finish!:(ok:boolean)=>void
  const promise=new Promise<boolean>(resolve=>{finish=resolve})
  this.pending={purpose,promise,finish}
  if(!this.shown)this.show()
  else this.render()
  return promise
 }
 private show(){
  this.sync()
  if(this.shown)return
  this.beforeShow()
  this.dialog.showModal()
  this.render()
 }
 private clean(){
  this.revision++
  this.vault.cancel()
  this.busy=false
  for(const input of this.dialog.querySelectorAll('input'))input.value=''
  this.get('voice-body').replaceChildren()
  this.get('voice-error').hidden=true
  this.dialog.removeAttribute('aria-busy')
 }
 private close(ok=false){
  this.clean()
  if(this.shown)this.dialog.close()
  this.pending?.finish(ok&&this.valid)
  this.pending=undefined
 }
 private warn(message:string){
  const el=this.get('voice-error')
  el.textContent=message;el.hidden=false
  el.scrollIntoView({block:'nearest'})
 }
 private render(screen:Screen=this.valid?'ready':this.vault.mode==='protected'?'unlock':this.vault.mode==='damaged'?'damaged':'edit'){
  this.clean()
  this.screen=screen
  const body=this.get('voice-body')
  const secured=this.vault.mode==='protected',temp=this.vault.mode==='memory'
  const unlock=screen==='unlock'
  if(screen==='ready'){
   const status=temp?'Active in this tab only':secured?'Encrypted copy · Unlocked in this tab':'Saved on this device'
   body.innerHTML=`<div id="voice-enabled">
    <p class="voice-valid">${icon('Check',18)}${status}</p>
    <p>${temp?'Reload or close this tab to clear the key.':secured?'Lock the key when you’re done. You’ll need your passphrase next time.':plainRisk}</p>
    <button type="button" class="secondary" id="voice-change">Change key or protection</button>
    <div class="voice-buttons">${secured?'<button type="button" class="secondary" id="voice-lock">Lock key</button>':remove}${end}</div>
    ${secured?remove:''}</div>`
   this.get('voice-change').onclick=()=>this.render('edit')
   if(secured)this.get('voice-lock').onclick=()=>{this.forget();this.close();this.notice('API key locked in this tab.')}
   this.get('voice-done').onclick=()=>this.close()
  }else if(screen==='remove'){
   body.innerHTML=`<p>Remove the API key from ${temp?'this tab':'this browser'}? You can add it again later. To revoke the key, delete it in your OpenAI account.</p>
    <div class="voice-buttons">${cancel}<button class="danger" id="voice-delete" type="button">Remove key</button></div>`
   this.get('voice-delete').onclick=()=>{
    const previous=this.key()
    try{this.vault.remove()}catch{this.warn('Could not remove the key. Check your browser’s site storage settings.');return}
    this.close();this.changed(previous);this.notice('OpenAI API key removed.')
   }
  }else if(screen==='damaged'){
   body.innerHTML='<p>The saved key can’t be read. Remove this copy to add a new key.</p>'+remove
  }else{
   const edit=this.valid
   const key=secret('voice-key','API key',512,edit?'Leave blank to keep this key':'sk-…',edit)
   const pass=secret('voice-password','Passphrase',512,unlock?'Your passphrase':'At least '+minPassphrase+' characters')
   body.innerHTML=`<form id="voice-key-form" method="dialog" autocomplete="off">
    <p>Voice and Luna send speech or typed requests and flight details directly to OpenAI. API charges apply. Local commands work without a key.</p>
    ${unlock?
      '<p class="voice-valid">'+icon('Shield',18)+'Encrypted key · Locked</p>'+pass+'<p class="voice-hint">'+caution+'</p>':
      `<div id="voice-key-entry">${key}<a href="https://platform.openai.com/api-keys" target="_blank" rel="noopener noreferrer">Get an API key ${icon('ArrowUpRight',13)}</a></div>
       <div class="voice-options">
        <label><input type="checkbox" id="voice-remember" aria-describedby="voice-storage" ${temp?'':'checked'}>Remember on this device</label>
        <label id="voice-protect-row"><input type="checkbox" id="voice-protect" aria-describedby="voice-storage" ${secured?'checked':''}>Protect with a passphrase</label>
       </div>
       <div id="voice-encryption">${pass}${secret('voice-confirm','Confirm passphrase',512,'Repeat your passphrase')}</div>
       <p id="voice-storage" class="voice-hint"></p>`}
    <div class="voice-buttons">${cancel}<button class="primary" id="voice-submit" type="submit"></button></div>
    ${unlock?remove:''}</form>`
   this.get('voice-key-form').onsubmit=e=>{e.preventDefault();void this.submit()}
   if(!unlock){
    const remember=this.input('voice-remember')
    if(!this.vault.persistent){remember.checked=false;remember.disabled=true}
    remember.onchange=()=>this.options()
    this.input('voice-protect').onchange=()=>this.options()
   }
   this.options()
   for(const button of body.querySelectorAll<HTMLButtonElement>('[data-reveal]')){
    const input=this.input(button.dataset.reveal!)
    const label=button.getAttribute('aria-label')!
    button.onclick=()=>{
     const show=input.type==='password'
     input.type=show?'text':'password'
     button.innerHTML=icon(show?'EyeOff':'Eye',18)
     button.setAttribute('aria-label',show?label.replace('Show','Hide'):label)
    }
   }
  }
  const rm=this.get('voice-remove'),back=this.get('voice-cancel')
  if(rm)rm.onclick=()=>this.render('remove')
  if(back)back.onclick=()=>screen==='remove'||(screen==='edit'&&this.valid)?this.render():this.close()
  this.dialog.scrollTop=0
  const focus=screen==='ready'?'voice-done':screen==='remove'?'voice-cancel':
   screen==='damaged'||matchMedia('(pointer:coarse)').matches?'voice-close':unlock?'voice-password':'voice-key'
  this.get(focus).focus({preventScroll:true})
 }
 private options(){
  const submit=this.get('voice-submit')
  const luna=this.pending?.purpose==='luna'
  if(this.screen==='unlock'){
   submit.textContent=this.pending?luna?'Unlock & use Luna':'Unlock & start voice':'Unlock key'
   return
  }
  const remember=this.input('voice-remember'),protect=this.input('voice-protect')
  this.get('voice-protect-row').hidden=!remember.checked
  protect.disabled=!canEncrypt()
  const encrypted=remember.checked&&protect.checked
  const block=this.get('voice-encryption')
  block.hidden=!encrypted
  for(const input of block.querySelectorAll('input')){
   input.disabled=!encrypted
   if(!encrypted){
    input.value=''
    if(input.type==='text')this.get(input.id+'-reveal').click()
   }
  }
  const help=this.get('voice-storage')
  help.classList.toggle('voice-risk',remember.checked&&!encrypted)
  if(!remember.checked){
   const storage=this.vault.persistent?'':'Storage unavailable. '
   const replace=this.vault.mode==='plain'||this.vault.mode==='protected'?'This removes the saved copy. ':''
   help.textContent=storage+replace+'The key stays in this tab until reload. '+caution
  }else help.textContent=encrypted?passphraseHelp+' '+caution:plainRisk+(canEncrypt()?'':' Encryption requires HTTPS.')
  submit.textContent=this.pending?(remember.checked?(luna?'Save & use Luna':'Save & start voice'):(luna?'Use Luna':'Start voice')):
   this.valid?'Save changes':remember.checked?'Save key':'Use in this tab'
 }
 private async submit(){
  if(this.busy)return
  const previous=this.key(),revision=this.revision
  const unlock=this.screen==='unlock',remember=!unlock&&this.input('voice-remember').checked
  const encrypted=remember&&this.input('voice-protect').checked
  const pass=this.input('voice-password').value
  if(encrypted&&this.input('voice-confirm').value!==pass){
   this.warn('Passphrases don’t match. Enter the same passphrase twice.')
   this.input('voice-confirm').focus()
   return
  }
  const key=unlock?'':this.input('voice-key').value.trim()||previous||''
  for(const input of this.dialog.querySelectorAll<HTMLInputElement>('input[type=text]'))this.get(input.id+'-reveal').click()
  this.get('voice-error').hidden=true
  this.busy=true
  this.dialog.setAttribute('aria-busy','true')
  const controls=this.get('voice-body').querySelectorAll<HTMLButtonElement|HTMLInputElement>('button:enabled,input:enabled')
  for(const c of controls)c.disabled=true
  this.get('voice-submit').textContent=unlock?'Unlocking…':'Saving…'
  try{
   if(unlock)await this.vault.unlock(pass)
   else await this.vault.save(key,remember,encrypted?pass:undefined)
  }catch(e){
   if(revision!==this.revision)return
   this.busy=false
   this.dialog.removeAttribute('aria-busy')
   for(const c of controls)c.disabled=false
   this.options()
   if(unlock){this.input('voice-password').value='';this.input('voice-password').focus()}
   this.warn(e instanceof KeyError?e.message:'Could not protect this key. Check your browser settings.')
   return
  }
  if(revision!==this.revision)return
  const start=!!this.pending
  this.close(true)
  this.changed(previous)
  if(!start)this.notice(unlock?'OpenAI API key unlocked.':remember?'OpenAI API key saved.':'API key active in this tab.')
 }
}
