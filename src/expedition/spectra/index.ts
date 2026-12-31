import {icon as i,esc,fmt} from '../../ui/icons'
import type {Key} from '../../sim/world'
import {galaxyAddress} from '../galaxy/ids'
import {ensureGalaxyBody} from '../galaxy/install'
import type {Journal} from '../journal'
import {button} from '../cards'
import {examples,targetFor} from './targets'
import {channelAt,chart,transit} from './plot'
import {bands,spectrum,identify,interpret,indexAt,stacks,scaleHeight,type Target} from './model'
import './spectra.css'

const units=(v:number)=>Math.abs(v)>1000?fmt(v):Math.abs(v)>10?fmt(v,1):v.toFixed(2)
const signed=(v:number)=>(v>0?'+':'')+units(v)
const state=(on:boolean)=>' aria-pressed="'+on+'"'
const out=(id:string)=>document.getElementById('sp-'+id)!
export class Spectrometer {
 private selected=targetFor('earth')!
 private primary:string='earth'
 private data=spectrum(this.selected,16)
 private lines=identify(this.data)
 private bin=indexAt(1.40)
 private species=0
 private visits=16
 private clear=false
 private showModel=true
 private observer?:ResizeObserver
 private canvas?:HTMLCanvasElement
 private changed=()=>{}
 private notify=(_text:string)=>{}
 private plot=()=>{if(this.canvas?.isConnected)chart(this.canvas,this.data,this.bin,this.species,this.showModel)}
 private redraw=()=>{
  if(!this.canvas?.isConnected)return
  this.plot()
  transit(out('photo') as HTMLCanvasElement,this.selected)
 }
 open(current:string,id?:string){
  const first=targetFor(current)
  this.primary=first?.id??'earth'
  this.selected=id&&targetFor(id)||first||targetFor('earth')!
  this.clear=false;this.species=0;this.bin=indexAt(1.4)
 }
 close(){this.observer?.disconnect();this.canvas=undefined}
 private describe(){
  const p=this.data[this.bin],m=this.selected
  out('lambda').textContent=p.x.toFixed(2)+' µm'
  out('signal').textContent=signed(p.observed)+' ± '+units(p.sigma)+' ppm'
  out('depth').textContent=units(p.baseline+p.observed)+' ppm'
  const el=out('index') as HTMLInputElement
  el.value=String(this.bin)
  el.setAttribute('aria-valuetext',p.x.toFixed(2)+' micrometers, '+signed(p.observed)+' parts per million above the disk of '+m.name)
 }
 attach(changed:()=>void,notify:(message:string)=>void){
  this.changed=changed;this.notify=notify
  this.canvas=out('chart') as HTMLCanvasElement
  this.observer??=new ResizeObserver(this.redraw)
  this.observer.observe(this.canvas)
  const canvas=this.canvas
  const set=(bin:number)=>{this.bin=bin;this.plot();this.describe()}
  canvas.onpointerdown=e=>{
   if(e.isPrimary){canvas.setPointerCapture(e.pointerId);set(channelAt(canvas,e.clientX))}
  }
  canvas.onpointermove=e=>{if(canvas.hasPointerCapture(e.pointerId))set(channelAt(canvas,e.clientX))}
  const range=out('index') as HTMLInputElement
  range.oninput=()=>set(range.valueAsNumber)
  const target=out('target') as HTMLSelectElement
  target.onchange=()=>{
   const t=targetFor(target.value)
   if(!t)return
   this.selected=t;this.clear=false;this.changed()
   out('target').focus({preventScroll:true})
  }
  this.redraw();this.describe()
 }
 get id(){return this.selected.id}
 private save(j:Journal){
  const a=this.lines.filter(l=>l.flag).map(l=>l.symbol).join(', ')
  const t=this.selected
  if(galaxyAddress(t.id)&&!ensureGalaxyBody(t.id)){this.notify('Could not locate this simulation.');return}
  j.add('Transmission spectrum of '+t.name+' · '+this.visits+' simulated transits'+(this.clear?' · Clouds removed':'')+
   '. Band matches at 4σ or higher — '+(a||'none')+'. '+interpret(t,this.lines),'science',t.id as Key)
  this.notify(j.persistent?'Observation saved to the journal.':'Observation kept for this session.')
 }
 private csv(){
  const t=this.selected
  const rows=['simulation_target,scenario,transits,wavelength_um,solid_disk_ppm,atmosphere_model_ppm,simulated_excess_ppm,one_sigma_ppm']
  for(const p of this.data)rows.push([t.id,this.clear?'clear':'nominal',this.visits,p.x.toFixed(2),
    p.baseline.toFixed(6),p.model.toFixed(6),p.observed.toFixed(6),p.sigma.toFixed(6)].join(','))
  const a=document.createElement('a'),url=URL.createObjectURL(new Blob([rows.join('\r\n')+'\r\n'],{type:'text/csv;charset=utf-8'}))
  a.href=url;a.download='Perilune-'+t.id+'-spectrum.csv';a.click()
  window.setTimeout(()=>URL.revokeObjectURL(url),20000)
 }
 action(option:string,journal:Journal){
  if(option==='save'){this.save(journal);return}
  if(option==='csv'){this.csv();return}
  if(option==='clear')this.clear=!this.clear
  if(option==='curve')this.showModel=!this.showModel
  if(option.startsWith('n')&&stacks.some(k=>k===+option.slice(1)))this.visits=+option.slice(1)
  if(option.startsWith('g')&&bands[+option.slice(1)]){
   this.species=+option.slice(1);this.bin=indexAt(bands[this.species].center)
  }
  this.changed()
 }
 markup(){
  const t=this.selected
  this.data=spectrum(t,this.visits,this.clear)
  this.lines=identify(this.data)
  const b=this.lines[this.species],air=t.molar>0
  const primary=targetFor(this.primary)!
  const choices=[...new Set([primary.id,t.id,...examples])].map(id=>targetFor(id)!).filter(Boolean)
  const detail='The graph shows light blocked by the atmosphere above the planet’s disk, in parts per million. The line is a model. Dots show simulated measurements with one standard deviation of noise.'
  return '<div class="sp">'+
    '<div class="sp-top"><button data-ex="tab/lab">'+i('ArrowLeft',16)+'Science</button><small>Transmission spectroscopy</small></div>'+
    '<div class="sp-grid"><section class="sp-main"><header><canvas id="sp-photo" aria-hidden="true"></canvas>'+
     '<div><small>'+esc(t.label)+'</small><label><select id="sp-target" aria-label="Spectrum target">'+choices.map(k=>
       '<option value="'+k.id+'"'+(t.id===k.id?' selected':'')+'>'+esc(k.name)+'</option>').join('')+'</select>'+i('ChevronDown',19)+'</label>'+
     '<p>'+esc(t.host)+(t.companion?' + companion':'')+' &nbsp; / &nbsp; '+fmt(t.starTemp)+' K</p></div></header>'+
     '<div class="sp-tune"><small>Simulated transits</small><div>'+stacks.map(n=>'<button data-ex="sp/n'+n+'"'+state(this.visits===n)+'>'+n+'</button>').join('')+'</div>'+
     '<button data-ex="sp/curve"'+state(this.showModel)+'>'+i('Activity',15)+'Model</button>'+
     (air?'<button data-ex="sp/clear"'+state(this.clear)+'>'+i('Cloud',15)+'Clear sky</button>':'')+'</div>'+
     '<div class="sp-caption"><strong>Atmospheric signal</strong><span>parts per million</span></div>'+
     '<canvas id="sp-chart" role="img" aria-label="'+detail+'"></canvas><div class="sp-adjust">'+
     '<input type="range" min="0" max="'+(this.data.length-1)+'" step="1" id="sp-index" aria-label="Inspect wavelength"></div>'+
     '<footer><div><small>Wavelength</small><span id="sp-lambda"></span></div><div><small>Atmosphere</small><span id="sp-signal"></span></div>'+
     '<div><small>Total depth</small><span id="sp-depth"></span></div></footer></section>'+
     '<section class="sp-bands"><header><strong>Molecular bands</strong><small>Contrast</small></header>'+
     this.lines.map((l,n)=>'<button data-ex="sp/g'+n+'"'+state(n===this.species)+' style="--spt:'+l.tone+'"><b>'+l.symbol+'</b><span>'+l.name+'</span>'+
     '<em class="'+(l.flag?'sp-good':'')+'">'+(l.flag?'◆ ':'')+fmt(l.z,1)+'σ</em></button>').join('')+
     '<div><small style="color:'+b.tone+'">'+b.name+' &nbsp; / &nbsp; '+b.center.toFixed(2)+' µm</small><p>'+esc(b.info)+'</p>'+
     '<p class="sp-measure">'+signed(b.contrast)+' ± '+units(b.uncertainty)+' ppm above local continuum</p></div></section></div>'+
    '<section class="sp-result"><div><small>Interpretation &nbsp; / &nbsp; Simulation only</small><p>'+interpret(t,this.lines)+'</p></div>'+
      '<div class="ex-actions">'+button('sp/save','Save observation','NotebookPen',true)+button('sp/csv','CSV','Download')+
      (this.primary!==t.id?button('sp-route','Review route','Route'):'')+'</div></section>'+
    '<details><summary>How to read a spectrum</summary><p>'+detail+' Drag the cursor to inspect the wavelengths, or select a molecule. Stack more transits to reduce independent noise. Clear sky removes the simulated cloud deck.</p>'+
    '<p>The diamond marks a band whose center rises four standard deviations above its two side samples. Absorption from a different molecule can overlap. A match is a clue, never a detection of life.</p>'+
    '<p>Illustration enlarged. These idealized central transits use smooth molecular bands and an arbitrary precision budget. They do not predict actual transit alignments or the performance of an observatory. Simulations outside the Solar System assume hypothetical atmospheres.'+
     (air?' The adopted limb temperature is '+fmt(t.temp)+' K and its scale height is '+units(scaleHeight(t)/1000)+' km.':'')+
     (t.companion?' Light from the second star dilutes the transit signal.':'')+'</p>'+
     '<a href="'+import.meta.env.BASE_URL+'sources.html#spectroscopy" target="_blank" rel="noopener">Science notes and references '+i('ArrowUpRight',14)+'</a></details>'+
    '<p class="sp-hint">Fly to another world, then open the spectrometer to study it. The list also includes reference planets. Stars and unsupported locations use Earth as the reference.</p></div>'
 }
}
