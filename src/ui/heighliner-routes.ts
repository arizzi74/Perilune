import {defaultPorts,ports,type Links,type PortId} from '../sim/heighliner'
import {B} from '../sim/world'
import {esc, icon, type Icon} from './icons'
import {matchingPorts,type LinerRegion} from './heighliner-search'
import './heighliner-routes.css'

type Action = 'link' | 'approach' | 'auto' | 'plot'
type End = 'from' | 'to'
type RouteOptions={
 local?:PortId
 blocked?:string
 near:boolean
 canPlot:boolean
 links:Links
 land?:{label:string,title:string,choose:()=>void}
 notice?:string
 choose:(from:PortId,to:PortId,action:Action)=>void
}
const thumb = (id:PortId) => import.meta.env.BASE_URL + 'thumbs/' + id + '.webp'
const endName:Record<End,string> = {from:'Departure',to:'Arrival'}
const actions:Record<Action,{label:string,icon:Icon,detail:string}> = {
 plot:{label:'Rendezvous',icon:'Route',detail:'Plan a flight from your current position and hold outside the entrance.'},
 link:{label:'Link gate',icon:'Radio',detail:'Set the local gate destination and track its beacon.'},
 approach:{label:'Start at gate',icon:'Crosshair',detail:'Move your ship to the departure gate and take manual control.'},
 auto:{label:'Fly through',icon:'Navigation',detail:'Move your ship to the departure gate and fly through to arrival orbit.'},
}

function endpoint(end:End){
 return `<button class="hx-end" type="button" data-hx-end="${end}" aria-pressed="false">
  <span class="hx-end-label">${endName[end]}${icon('ChevronDown',12)}</span>
  <span class="hx-end-portrait"><img alt="" width="144" height="144"></span>
  <strong></strong>
 </button>`
}

const actionButtons = (Object.keys(actions) as Action[]).map(action => {
 const {label,icon:mark,detail} = actions[action]
 return `<button type="button" class="hx-action" data-hx-action="${action}" aria-description="${detail}">${icon(mark,16)}${label}</button>`
}).join('')

export class HeighlinerRoutes {
 private readonly dialog = document.createElement('dialog')
 private readonly title:HTMLHeadingElement
 private readonly endpoints:Record<End,HTMLButtonElement>
 private readonly choices = new Map<PortId,HTMLInputElement>()
 private readonly grid:HTMLElement
 private readonly query:HTMLInputElement
 private readonly regions:HTMLButtonElement[]
 private readonly count:HTMLElement
 private readonly empty:HTMLElement
 private readonly land:HTMLButtonElement
 private readonly resized=new ResizeObserver(()=>{if(this.shown&&!this.query.value)this.reveal()})
 private region:LinerRegion='all'
 private matches:PortId[]=[]
 private readonly legend:HTMLElement
 private readonly state:HTMLElement
 private links:Links=defaultPorts
 private readonly notice:HTMLElement
 private readonly footer:HTMLElement
 private readonly buttons:Record<Action,HTMLButtonElement>
 private from:PortId = 'earth'
 private to:PortId = 'mars'
 private end:End = 'to'
 private options?:RouteOptions
 private backdropPress = false

 constructor(private readonly onClose:()=>void){
  const dialog = this.dialog
  dialog.className = 'hx-routes'
  dialog.setAttribute('aria-labelledby','hx-title')
  dialog.innerHTML = `
   <div class="hx-frame">
    <header class="hx-header">
     <div>
      <p class="hx-kicker">${icon('Waypoints',15)}Orbital transit</p>
      <h2 id="hx-title" tabindex="-1" autofocus>Heighliner routes</h2>
     </div>
     <button class="hx-close" type="button" data-hx-close aria-label="Close Heighliner routes">${icon('X',20)}</button>
    </header>
    <div class="hx-journey" role="group" aria-label="Route endpoints">
     ${endpoint('from')}
     <figure class="hx-schematic">
      <canvas width="960" height="420" aria-hidden="true"></canvas>
      <figcaption></figcaption>
     </figure>
     ${endpoint('to')}
    </div>
    <div class="hx-picker">
     <div class="hx-picker-head">
      <span id="hx-planets"></span>
      <button class="hx-swap" type="button" data-hx-swap>
       <span class="hx-swap-icon">${icon('ArrowRight',13)}${icon('ArrowLeft',13)}</span>Swap endpoints
      </button>
     </div>
     <div class="hx-find">
      <label class="hx-lookup">${icon('Search',16)}
       <input type="search" aria-label="Find a gate by world or alias" aria-controls="hx-ports" placeholder="World or alias" autocomplete="off" spellcheck="false">
       <span class="hx-count" role="status"></span>
      </label>
      <div class="hx-regions" role="group" aria-label="Filter gates">
       <button type="button" data-hx-region="all">All</button>
       <button type="button" data-hx-region="imperium">Imperium</button>
       <button type="button" data-hx-region="solar">Solar System</button>
      </div>
     </div>
     <div class="hx-grid" id="hx-ports" role="radiogroup" aria-labelledby="hx-planets">
      ${ports.map(id => `<label class="hx-choice">
       <input type="radio" name="hx-planet" value="${id}">
       <img src="${thumb(id)}" alt="" width="144" height="144" loading="lazy" decoding="async">
       <span>${esc(B[id].name)}</span>
      </label>`).join('')}
      <div class="hx-no-results" hidden>No gates match. <button type="button" data-hx-clear>Show all gates</button></div>
     </div>
    </div>
    <footer class="hx-footer">
     <div class="hx-info">
      <p class="hx-notice" id="hx-notice" aria-live="polite"></p>
      <button type="button" class="hx-land" hidden>${icon('ArrowDownToLine',15)}<span></span></button>
     </div>
     <div class="hx-actions">${actionButtons}</div>
    </footer>
   </div>`

  this.title = dialog.querySelector('h2')!
  this.endpoints = {
   from:dialog.querySelector('[data-hx-end="from"]')!,
   to:dialog.querySelector('[data-hx-end="to"]')!,
  }
  this.grid=dialog.querySelector('.hx-grid')!
  this.query=dialog.querySelector('.hx-lookup input')!
  this.regions=[...dialog.querySelectorAll<HTMLButtonElement>('[data-hx-region]')]
  this.count=dialog.querySelector('.hx-count')!
  this.empty=dialog.querySelector('.hx-no-results')!
  this.land=dialog.querySelector('.hx-land')!
  this.grid.querySelectorAll<HTMLInputElement>('.hx-choice input').forEach((input,i)=>this.choices.set(ports[i],input))
  this.legend = dialog.querySelector('#hx-planets')!
  this.state = dialog.querySelector('.hx-schematic figcaption')!
  this.notice = dialog.querySelector('#hx-notice')!
  this.footer = dialog.querySelector('.hx-actions')!
  this.buttons = {
   plot:dialog.querySelector('[data-hx-action="plot"]')!,
   link:dialog.querySelector('[data-hx-action="link"]')!,
   approach:dialog.querySelector('[data-hx-action="approach"]')!,
   auto:dialog.querySelector('[data-hx-action="auto"]')!,
  }
  drawTunnel(dialog.querySelector('canvas')!)

  dialog.querySelector('[data-hx-close]')!.addEventListener('click',() => this.close())
  dialog.querySelector('[data-hx-swap]')!.addEventListener('click',() => {
   [this.from,this.to] = [this.to,this.from]
   this.resetSearch()
  })
  for(const end of ['from','to'] as const){
   this.endpoints[end].addEventListener('click',() => {
    this.end = end
    this.resetSearch()
   })
  }
  for(const [id,choice] of this.choices){
   choice.addEventListener('change',() => {
    this[this.end] = id
    this.update()
   })
  }
  for(const button of this.regions)button.addEventListener('click',()=>{
   this.region=button.dataset.hxRegion as LinerRegion
   this.filter()
  })
  dialog.querySelector('[data-hx-clear]')!.addEventListener('click',()=>this.resetSearch())
  this.query.addEventListener('input',()=>this.filter())
  this.query.addEventListener('keydown',e=>{
   if(e.key==='Escape'&&this.query.value){
    e.preventDefault();this.query.value='';this.filter()
   }
   if(e.key==='Enter'||e.key==='ArrowDown'){
    e.preventDefault()
    if(e.isComposing)return
    const other=this[this.end==='from'?'to':'from']
    const id=this.matches.find(id=>id!==other)
    if(!id)return
    if(e.key==='Enter'){this[this.end]=id;this.update()}
    this.choices.get(id)!.focus()
   }
  })
  for(const action of Object.keys(actions) as Action[]){
   this.buttons[action].addEventListener('click',() => this.select(action))
  }
  dialog.addEventListener('cancel',event => {
   event.preventDefault()
   this.close()
  })
  dialog.addEventListener('pointerdown',event => {
   this.backdropPress = event.target === dialog
   event.stopPropagation()
  })
  dialog.addEventListener('click',event => {
   if(event.target === dialog && this.backdropPress)this.close()
   this.backdropPress = false
  })
  dialog.addEventListener('keydown',event => {
   event.stopPropagation()
   if(event.repeat && (event.key === 'Enter' || event.key === ' '))event.preventDefault()
  })
 }

 get shown(){return this.dialog.open}

 open(from:PortId,to:PortId,options:RouteOptions){
  this.options=options
  const {links,land}=options
  this.from = from
  this.to = from === to ? ports.find(id => id !== from)! : to
  this.links = links
  this.end = 'to'
  this.backdropPress = false
  this.land.hidden=!land
  if(land){
   this.land.querySelector('span')!.textContent=land.label
   this.land.title=land.title
   this.land.onclick=()=>{this.close();land.choose()}
  }
  for(const [id,choice] of this.choices){
   const current='Currently linked to '+B[links[id]].name
   choice.setAttribute('aria-description',current)
   choice.closest('label')!.title=current
  }
  this.resetSearch()
  if(this.shown)return
  document.body.append(this.dialog)
  this.dialog.showModal()
  this.title.focus({preventScroll:true})
  this.resized.observe(this.grid)
  this.reveal()
 }

 close(){
  if(!this.shown)return
  this.resized.disconnect()
  this.dialog.close()
  this.dialog.remove()
  this.options=undefined
  this.land.onclick=null
  this.onClose()
 }

 private select(action:Action){
  const {from,to,options}=this
  if(!this.shown||!options||options.blocked||from===to||action==='link'&&from!==options.local||action==='plot'&&!options.canPlot)return
  this.close()
  options.choose(from,to,action)
 }

 private resetSearch(){
  this.query.value=''
  this.region='all'
  this.filter()
  if(this.shown)this.reveal()
 }

 private reveal(){
  const label=this.choices.get(this[this.end])!.parentElement!
  if(label.hidden)return
  const grid=this.grid.getBoundingClientRect(),box=label.getBoundingClientRect()
  if(box.bottom>grid.bottom||box.top<grid.top)this.grid.scrollTop+=box.top-grid.top-(grid.height-box.height)/2
 }

 private filter(){
  for(const b of this.regions)b.setAttribute('aria-pressed',String(b.dataset.hxRegion===this.region))
  this.matches=matchingPorts(this.query.value,this.region)
  const visible=new Set(this.matches)
  for(const [id,input] of this.choices)input.parentElement!.hidden=!visible.has(id)
  const fragment=document.createDocumentFragment()
  for(const id of this.matches)fragment.append(this.choices.get(id)!.parentElement!)
  this.grid.append(fragment)
  this.grid.scrollTop=0
  this.empty.hidden=this.matches.length!==0
  this.count.textContent=this.matches.length+' '+(this.matches.length===1?'gate':'gates')
  this.update()
 }

 private update(){
  for(const end of ['from','to'] as const){
   const button = this.endpoints[end]
   button.setAttribute('aria-pressed',String(end === this.end))
   const name=B[this[end]].name
   button.classList.toggle('hx-long',name.length>9)
   button.querySelector('img')!.src = thumb(this[end])
   button.querySelector('strong')!.textContent = name
  }
  const picked = this[this.end]
  const unavailable = this[this.end === 'from' ? 'to' : 'from']
  this.legend.textContent = this.end === 'from' ? 'Select departure' : 'Select arrival'
  for(const [id,choice] of this.choices){
   choice.checked = picked===id
   choice.disabled = unavailable===id||!!choice.parentElement!.hidden
  }

  const localLink = this.from === this.options?.local
  const linkFirst = localLink && this.options?.near
  const blocked=this.options?.blocked
  const order:Action[] = linkFirst ? ['link','plot','approach','auto'] : ['plot','link','approach','auto']
  if(this.footer.firstElementChild !== this.buttons[order[0]]){
   this.footer.append(...order.map(action => this.buttons[action]))
  }
  this.buttons.link.hidden = !localLink
  this.buttons.plot.hidden = !this.options?.canPlot
  for(const [action,button] of Object.entries(this.buttons)){
   button.disabled = Boolean(blocked)
   button.classList.toggle('hx-action-primary',action === (linkFirst ? 'link' : this.options?.canPlot?'plot':'auto'))
  }
  const a=this.links[this.from],b=this.links[this.to]
  this.state.textContent = (a===this.to?'Connected':'New link')+' · 24 km'
  this.notice.classList.toggle('hx-notice-blocked',Boolean(blocked))
  const paired=a===this.to
   ? (localLink?'Link tracks the gate from here. ':'')
   : 'This also connects '+B[a].name+' and '+B[b].name+'. '
  this.notice.textContent = blocked || paired+(this.options?.notice??(this.options?.canPlot?'Rendezvous plans a flight. The last two options start at the gate.':'Start at the gate or fly through automatically.'))
  if(blocked||this.options?.notice)this.dialog.setAttribute('aria-describedby',this.notice.id)
  else this.dialog.removeAttribute('aria-describedby')
 }
}

function drawTunnel(canvas:HTMLCanvasElement){
 const context = canvas.getContext('2d')
 if(!context)return
 const ctx = context
 ctx.scale(2,2)
 ctx.lineJoin = 'round'
 ctx.lineCap = 'round'

 type Point = [number,number]
 const center = (t:number):Point => [91 + 295*t,113 - 26*t]
 const section = (t:number,angle:number,inset=0):Point => {
  const [x,y] = center(t)
  const r = 65 - 22*t - inset
  return [x + r*(.405*Math.cos(angle) - .08*Math.sin(angle)),y + r*Math.sin(angle)]
 }
 const sample = (a:number,b:number,getPoint:(value:number)=>Point):Point[] =>
  Array.from({length:41},(_,i) => getPoint(a + (b-a)*i/40))
 const arc = (t:number,a:number,b:number,inset=0) => sample(a,b,angle => section(t,angle,inset))
 const half = Math.PI/2
 const circumference = Math.PI*2

 function trace(points:Point[],stroke:string | CanvasGradient,width=1,fill?:string | CanvasGradient){
  ctx.beginPath()
  ctx.moveTo(...points[0])
  for(const point of points.slice(1))ctx.lineTo(...point)
  if(fill){
   ctx.closePath()
   ctx.fillStyle = fill
   ctx.fill()
  }
  ctx.strokeStyle = stroke
  ctx.lineWidth = width
  ctx.stroke()
 }
 function ribbon(t1:number,t2:number,a:number,b:number,fill:string | CanvasGradient,stroke='#c59a6350'){
  trace([...arc(t1,a,b),...arc(t2,b,a)],stroke,.75,fill)
 }
 function light(point:Point,r:number,color:string){
  ctx.beginPath()
  ctx.arc(...point,r,0,circumference)
  ctx.fillStyle = color
  ctx.fill()
 }

 const glow = ctx.createRadialGradient(241,105,14,241,105,204)
 glow.addColorStop(0,'#84624021')
 glow.addColorStop(.58,'#90734b0b')
 glow.addColorStop(1,'#90734b00')
 ctx.fillStyle = glow
 ctx.fillRect(0,0,480,210)
 for(let i=0;i<88;i++){
  const point:Point = [(i*97.189 + 23)%480,(i*57.593 + 4)%210]
  light(point,i%11===0 ? 1 : .47,i%11===0 ? '#debb807f' : '#8298a655')
 }
 ctx.setLineDash([2,5])
 trace([[8,121],[91,113],[386,87],[465,80]],'#bc995c90')
 ctx.setLineDash([])
 for(const point of [[8,121],[465,80]] as Point[]){
  light(point,4,'#c89a5545')
  light(point,1.8,'#efd29a')
 }
 trace([[459,76.8],[465,80],[459.6,84.2]],'#e0bd7d',1.2)

 // The exposed center shows the inner wall and its running lights.
 const interior = ctx.createLinearGradient(0,45,0,174)
 interior.addColorStop(0,'#43372b')
 interior.addColorStop(.32,'#19212b')
 interior.addColorStop(.67,'#10151f')
 interior.addColorStop(1,'#70573d')
 trace([...arc(0,-half,half),...arc(1,half,-half)],'#9e7a53',1,interior)
 const farMouth = ctx.createRadialGradient(379,85,3,382,87,46)
 farMouth.addColorStop(0,'#02060d')
 farMouth.addColorStop(.74,'#131a23')
 farMouth.addColorStop(1,'#6b5336')
 trace(arc(1,0,circumference),'#d0a76a',1.3,farMouth)
 trace(arc(1,0,circumference,5),'#d7ad7755',.85)
 for(let i=0;i<=26;i++){
  const t = .05 + i*.035
  trace(arc(t,-half,half,4),i%4===0 ? '#e5b97b7e' : '#dab67938',i%4===0 ? 1.15 : .6)
  for(const angle of [-.67,.66]){
   const point = section(t,angle,9)
   light(point,i%4===0 ? 2 : 1.15,'#edaa5840')
   light(point,i%4===0 ? 1.18 : .74,i%4===0 ? '#f5d992' : '#d0a771')
  }
 }

 // Brass bands and longitudinal plating frame the missing section.
 const plating = ctx.createLinearGradient(0,45,16,178)
 plating.addColorStop(0,'#d7a866')
 plating.addColorStop(.12,'#745235')
 plating.addColorStop(.26,'#473422')
 plating.addColorStop(.56,'#241f1d')
 plating.addColorStop(.86,'#795639')
 plating.addColorStop(1,'#b68b58')
 const panels:[number,number][] = [[-half,-.85],[.82,half]]
 for(const [a,b] of panels){
  ribbon(0,1,a,b,plating,'#d2a56d')
  for(let i=1;i<=5;i++){
   const angle = a + (b-a)*i/6
   trace([section(0,angle),section(1,angle)],i%2===0 ? '#ffe4a875' : '#30251fa0',.7)
  }
  for(let i=1;i<=28;i++){
   const t = i/29
   trace(arc(t,a,b),i%4===0 ? '#ffe2ac98' : '#17151ac7',i%4===0 ? 1.1 : .72)
  }
 }
 for(const [t1,t2] of [[.023,.047],[.12,.141],[.58,.603],[.88,.907],[.966,1]]){
  ribbon(t1,t2,-half,-.81,'#7f633de5','#e1b877a8')
  ribbon(t1,t2,.8,half,'#765c3deb','#e1b877a8')
 }

 const nearRim = ctx.createLinearGradient(73,45,106,177)
 nearRim.addColorStop(0,'#ffe0a6')
 nearRim.addColorStop(.32,'#94683e')
 nearRim.addColorStop(.56,'#503b2b')
 nearRim.addColorStop(.81,'#be935e')
 nearRim.addColorStop(1,'#f1c890')
 for(const inset of [0,2.4,6.6,9.3]){
  trace(arc(0,0,circumference,inset),nearRim,inset===2.4 ? 3.2 : 1.15)
 }
 for(let i=0;i<26;i++){
  const angle = i*circumference/26
  trace([section(0,angle,4),section(0,angle,8)],'#d6a86eaa',.85)
 }
 for(const y of [26,185]){
  trace([[106,y],[200,y],[207,y-4],[272,y-4]],'#b68e4d44',.8)
  for(let x=112;x<197;x+=8)trace([[x,y],[x,y+3]],'#b68e4d55',.62)
  light([272,y-4],1.3,'#c39659a1')
 }
}
