import {imperiumWorlds,imperiumById,type ArtifactKind,type ImperiumWorld,type ImperiumId} from '../imperium/worlds'
import type {ArtifactExhibit} from '../view/imperial-artifacts'
import {esc,icon} from './icons'
import './imperial-artifacts.css'

const artifactStorage='perilune.imperium.artifacts.v1'
const kind:Record<ArtifactKind,string>={
 instrument:'Instrument',seal:'Seal',sample:'Specimen',tool:'Tool',relic:'Relic',record:'Record'
}
const origins={
 original:'Original novels',expanded:'Expanded novels',reference:'Companion / reconstruction',screen:'Adaptation'
}

// Short object notes for the major finds. The remaining specimens keep
// their discovery context from the atlas.
const notes:Partial<Record<ImperiumId,string>>={
 arrakis:'A spring drives the striker into the sand at regular intervals. The beat travels through the dunes and draws a sandworm toward the source.',
 ix:'The spindle advances a fraction with each turn. Inspect the dial set into the arc, where an Ixian machinist could read the gap between the jaws.',
 caladan:'Each brass ring holds a few grains of pundi rice. A grower could carry six varieties from the flooded fields to the next planting.',
 giedi:'Five raised bars leave a Harkonnen shipping mark. Turn the stamp over to see the die beneath the heavy grip.',
 salusa:'Rain runs down the chevrons and away from the fastenings. The four loops once held a Sardaukar cloak on a storm march.',
 kaitain:'A court attendant could read the pattern around the stone by touch. This token admitted one visitor to a Landsraad audience.',
 tleilax:'A sealed list from the perimeter of Bandalong. A mark in the second column tells the guards which visitors must wait outside.',
 richese:'Two small dials share a single case. A technician could compare the movements of a matched pair of miniature parts.',
 wallach:'A trainee at the Mother School could follow the needle as she changed the pitch of her voice.',
 chapterhouse:'Six compartments hold the last harvest from an orchard at the edge of the sand. The Sisterhood kept the seeds as the dunes advanced.',
 buzzell:'A pale soostone in a diver’s mount. Turn the setting to catch the bands of color that made these finds worth the risk of a cold dive.',
 enfeil:'A desert boot stiff with salt from a distant ocean. The straps still hold sand between the leather and the metal.',
 krelln:'A sight for following a transit across Canopus. The dark filter protects the observer as the shadow moves off the disk.',
 ven:'The balance arm follows changes in the wind above the pink clouds. Its mounting came loose in one of Ven’s violent storms.',
}
function control(action:string,label:string,mark:Parameters<typeof icon>[0]){
 return `<button type="button" data-ia="${action}" title="${label}" aria-label="${label}">${icon(mark,17)}</button>`
}

// A separate log avoids coupling this collection to flight snapshots.
// Keep it usable for the current session when persistence is unavailable.
export class ImperialArtifacts {
 private readonly items=new Set<string>()
 private saved=true
 private dialog?:HTMLDialogElement
 private exhibit?:ArtifactExhibit
 private current?:ImperiumWorld
 private loading=false
 private unavailable=false
 private browse:ImperiumWorld[]=[]

 constructor(){this.read()}
 get visible(){return !!this.dialog?.open}
 private read(){
  try{
   const stored:unknown=JSON.parse(localStorage.getItem(artifactStorage)??'[]')
   if(Array.isArray(stored))for(const id of stored)if(typeof id==='string'&&imperiumById.has(id))this.items.add(id)
  }catch{this.saved=false}
 }
 has(world:ImperiumWorld){return this.items.has(world.id)}
 collect(world:ImperiumWorld){
  if(this.has(world)||!imperiumById.has(world.id))return
  this.read()
  this.items.add(world.id)
  try{localStorage.setItem(artifactStorage,JSON.stringify([...this.items]));this.saved=true}catch{this.saved=false}
  if(this.visible&&this.current)this.open(this.current)
 }
 private get<T extends HTMLElement=HTMLElement>(selector:string){return this.dialog!.querySelector<T>(selector)!}
 private create(){
  const dialog=document.createElement('dialog')
  dialog.className='ia-case'
  dialog.setAttribute('aria-labelledby','ia-title')
  dialog.innerHTML=`
   <header class="ia-head">
    <strong>${icon('Layers',18)}Artifact collection</strong>
    <div class="ia-progress">
     <span></span><progress aria-label="Collection progress" max="${imperiumWorlds.length}" value="0"></progress>
    </div>
    ${control('close','Close artifact viewer','X')}
   </header>
   <div class="ia-body">
    <div class="ia-stage">
     <div class="ia-dial" aria-hidden="true"></div>
     <div class="ia-display"></div>
     <div class="ia-plate"><span></span><span></span></div>
     <div class="ia-tools">
      ${control('spin','Auto rotate','RotateCw')}
      ${control('less','Zoom out','Minus')}
      ${control('more','Zoom in','Plus')}
      ${control('reset','Reset view','Focus')}
     </div>
    </div>
    <section class="ia-info" aria-live="polite"></section>
   </div>
   <footer class="ia-foot">
    <div class="ia-nav">
     ${control('prev','Previous artifact','ChevronLeft')}
     <label><span>Collection</span><select aria-label="Browse recovered artifacts"></select>${icon('ChevronDown',15)}</label>
     ${control('next','Next artifact','ChevronRight')}
    </div>
    <div class="ia-hint">${icon('Move',14)}Drag to turn · Scroll or pinch to zoom</div>
   </footer>`
  this.dialog=dialog
  document.body.appendChild(dialog)
  let outside=false
  dialog.onpointerdown=e=>{outside=e.target===dialog}
  dialog.onclick=e=>{
   if(outside&&e.target===dialog){this.close();return}
   const action=(e.target as Element).closest<HTMLElement>('[data-ia]')?.dataset.ia
   if(action==='close')this.close()
   if(action==='prev'||action==='next')this.step(action==='next'?1:-1)
   if(action==='spin')this.exhibit?.toggle()
   if(action==='less'||action==='more')this.exhibit?.magnify(action==='more'?1.2:1/1.2)
   if(action==='reset')this.exhibit?.reset()
  }
  dialog.oncancel=e=>{e.preventDefault();this.close()}
  dialog.onkeydown=e=>{
   if(!dialog.open)return
   e.stopPropagation()
   if(e.target instanceof HTMLSelectElement||e.target instanceof HTMLCanvasElement)return
   if(e.key==='ArrowRight'||e.key==='ArrowLeft'){
    e.preventDefault()
    this.step(e.key==='ArrowRight'?1:-1)
   }
  }
  dialog.onkeyup=e=>e.stopPropagation()
  dialog.onwheel=e=>e.stopPropagation()
  this.get<HTMLSelectElement>('select').onchange=e=>this.present(imperiumById.get((e.target as HTMLSelectElement).value)!)
 }
 private step(dir:number){
  const n=this.browse.length
  if(n>1)this.present(this.browse[(this.browse.indexOf(this.current!)+dir+n)%n])
 }
 private async prepare(){
  this.loading=true
  this.unavailable=false
  try{
   const {ArtifactExhibit}=await import('../view/imperial-artifacts')
   if(!this.visible)return
   this.exhibit=new ArtifactExhibit(this.get('.ia-display'),spinning=>{
    this.get('[data-ia="spin"]').setAttribute('aria-pressed',String(spinning))
   })
   this.exhibit.show(this.current!)
  }catch{
   if(!this.visible)return
   this.exhibit?.dispose()
   this.exhibit=undefined
   this.unavailable=true
   this.get('.ia-display').textContent='3D preview unavailable. Your collection is still accessible.'
  }finally{
   this.loading=false
   if(this.visible)this.get('.ia-stage').classList.toggle('ia-unavailable',this.unavailable)
  }
 }
 private present(w:ImperiumWorld){
  const recovered=this.has(w)
  const index=String(imperiumWorlds.indexOf(w)+1).padStart(3,'0')
  this.current=w
  this.get('.ia-info').scrollTop=0
  this.get('.ia-progress span').textContent=this.items.size+' / '+imperiumWorlds.length
  this.get<HTMLProgressElement>('progress').value=this.items.size
  this.get('.ia-stage').style.setProperty('--ia-tint',w.color)
  this.get('.ia-plate span').textContent='No. '+index
  this.get('.ia-plate span:last-child').textContent=kind[w.artifactKind]
  this.get('.ia-info').innerHTML=`
   <div class="ia-label">${recovered?icon('Check',15)+'Recovered':icon('Eye',15)+'Preview'}</div>
   <h2 id="ia-title">${esc(w.artifact)}</h2>
   <div class="ia-place"><b>${esc(w.name)}</b><span>${esc(w.site)}</span></div>
   <p>${esc(notes[w.id as ImperiumId]??w.description)}</p>
   <div class="ia-guide">${icon(recovered?'Layers':'MapPin',17)}
    <div>${recovered?(this.saved?'Saved in this browser.':'Saved for this session only.'):'Land on '+esc(w.name)+' to add this artifact to your collection.'}</div>
   </div>
   <small>World · ${origins[w.source]}<br>Artifact · Perilune interpretation</small>`
  const menu=this.get<HTMLSelectElement>('select')
  menu.replaceChildren()
  for(const entry of this.browse){
   const text=entry.name+' · '+entry.artifact+(this.has(entry)?'':' (preview)')
   menu.add(new Option(text,entry.id,false,entry.id===w.id))
  }
  menu.disabled=this.browse.length<2
  for(const action of ['prev','next'])this.get<HTMLButtonElement>('[data-ia="'+action+'"]').disabled=menu.disabled
  this.exhibit?.show(w)
 }
 open(world:ImperiumWorld){
  const canonical=imperiumById.get(world.id)
  if(!canonical)return
  if(!this.dialog)this.create()
  this.read()
  this.browse=Array.from(this.items,id=>imperiumById.get(id)!)
  if(!this.has(canonical))this.browse.unshift(canonical)
  if(!this.visible)this.dialog!.showModal()
  this.present(canonical)
  if(!this.exhibit&&!this.loading)this.prepare()
 }
 close(){
  this.exhibit?.dispose()
  this.exhibit=undefined
  this.unavailable=false
  if(this.dialog){
   this.dialog.close()
   this.dialog.remove()
   this.dialog=undefined
  }
  this.current=undefined
  this.browse=[]
 }
}
