import {B,Id,Key,Region,regions,systems,regionOf,fictionalLink,LIGHT_YEAR} from '../sim/world'
import {installGalaxy} from '../expedition/galaxy/install'
import {destinationLabel,fromId,mapSelections} from '../expedition/galaxy/lookup'
import {DiscoveryLog} from '../expedition/galaxy/log'
import type {Selection} from '../expedition/galaxy/chart'
import {$,esc,fmt,icon,dist} from './icons'
import {thumb} from './layout'
import {imperialBody,isImperialStar} from '../imperium/orbits'
import {gateMatches} from './heighliner-search'
import {featuredWorlds,imperialMatches,searchKey as clean} from './map-imperium'

export function chartDistance(m:number){
 const ly=Number((m/LIGHT_YEAR).toPrecision(12))
 if(ly>=1e9)return fmt(ly/1e9,ly%1e9?2:0)+' Gly'
 if(ly>=1e6)return fmt(ly/1e6,ly%1e6?2:0)+' Mly'
 if(ly>=1e4)return fmt(ly/1e3,ly%1e3?1:0)+' kly'
 if(ly>=.01)return fmt(ly,ly<1?3:ly>=100||Number.isInteger(ly)?0:2)+' ly'
 return dist(m)
}

export function systemRange(region:Region){
 const s=systems[region]
 return region==='sol'?'Origin':fictionalLink(s.main,'sun')?'Fictional':chartDistance(s.lightYears*LIGHT_YEAR)
}

export const searchControl=`
  <div id="map-find">
   <label for="map-search">
    <svg class="icon" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true">
     <circle cx="10.5" cy="10.5" r="7"/><path d="m16 16 5 5"/>
    </svg>
    <input id="map-search" type="search" autocapitalize="off" autocomplete="off" spellcheck="false"
     placeholder="System, world or MW address" aria-label="Find a system or world" role="combobox"
     aria-autocomplete="list" aria-controls="map-results" aria-expanded="false">
   </label>
   <div id="map-results" role="listbox" aria-label="Map destinations" hidden></div>
  </div>`

type Match={id:Id,name:string,note:string,system:boolean,terms:string[],point?:Selection,score?:number,action?:string}

function fictionalSystem(id:Key,score:number):Match{
 const s=systems[regionOf(id)]
 return {id:s.main,name:s.name,note:'Fictional system',terms:[],system:true,score}
}

// Search the same list that drives the actual map. A star system is a
// separate result, so e.g. searching for Sol still offers the whole chart.
export function mapSearch(choose:(id:Id,system:boolean)=>void,current:()=>Key){
 const field=$<HTMLInputElement>('#map-search'),list=$('#map-results')
 const index:Match[]=[]
 for(const region of [...regions].sort((a,b)=>systems[a].lightYears-systems[b].lightYears)){
  const s=systems[region]
  index.push({id:s.main,system:true,name:s.name,note:systemRange(region),terms:[s.name,s.short,region].map(clean)})
  for(const id of s.members){
   const name=B[id].name
   index.push({id,system:false,name,note:s.name,terms:[name,id,s.name,s.short].map(clean)})
  }
 }
 let results:Match[]=[],selected=0,discoveries:Selection[]=[]
 const close=()=>{
  field.setAttribute('aria-expanded','false')
  field.removeAttribute('aria-activedescendant')
  list.hidden=true
  field.value=''
  field.blur()
 }
 const activate=(i:number)=>{
  if(!results.length)return
  list.children[selected]?.setAttribute('aria-selected','false')
  selected=(i+results.length)%results.length
  const row=list.children[selected]
  field.setAttribute('aria-activedescendant',row.id)
  row.setAttribute('aria-selected','true')
  row.scrollIntoView({block:'nearest'})
 }
 const render=()=>{
  const q=clean(field.value)
  function rank(m:Match){
   if(m.score!=null)return m.score
   if(m.terms[0]===q)return 0
   if(m.terms[0].startsWith(q))return 1
   if(m.terms[0].includes(q)||m.terms[1]===q)return 2
   return m.terms.some(term=>term.includes(q))?3:4
  }
  const generated:Match[]=mapSelections(field.value,discoveries).map(({point,whole})=>{
   const {body,system}=point,name=whole?system.name:body.name
   return {id:body.id,name,system:whole,point,terms:[clean(name),body.id],
    note:whole?'Simulated · MW '+system.address:destinationLabel(point)}
  })
  const gates=q&&gateMatches(field.value)
  if(gates){
   results=gates.map(id=>({id,name:B[id].name+' Heighliner',note:'Orbital station · Approach',system:false,action:'gate-target/'+id,terms:[]}))
  }else if(q){
   const imperial:Match[]=[]
   for(const {id,rank:score,alias} of imperialMatches(field.value)){
    const star=isImperialStar(id)
    if(star)imperial.push(fictionalSystem(id,score))
    imperial.push({id,name:B[id].name+(alias?' · '+alias:''),note:star?'Fictional star':'Fictional · '+systems[regionOf(id)].short,system:false,terms:[],score})
   }
   results=[...index.filter(m=>rank(m)<4),...generated,...imperial].sort((a,b)=>rank(a)-rank(b))
   if(q==='dune'||q==='imperium')results.push({id:'arrakis',name:'All landing sites',note:'Interstellar journeys',system:false,action:'expedition/journeys',terms:[]})
  }else{
   results=[...index.filter(m=>m.system),...generated]
   const here=current()
   if(imperialBody(here))results.unshift(fictionalSystem(here,0))
   for(const [index,id] of featuredWorlds.entries()){
    if(regionOf(here)===regionOf(id))continue
    results.splice(1+index*3,0,{id,name:B[id].name,note:'Fictional · '+systems[regionOf(id)].short,system:false,terms:[]})
   }
  }
  list.innerHTML=results.map(({id,name,note,system,point,action},i)=>
   `<button role="option" aria-selected="false" tabindex="-1" id="map-result-${i}" ${action?`data-action="${action}"`:`data-index="${i}" data-body="${id}" data-system="${point?.system.region??regionOf(id)}"`} ${imperialBody(id)?'class="map-fiction"':''}>
    ${system?icon('Orbit',20):'<img alt="" src="'+thumb(id)+'">'}
    <strong>${esc(name)}</strong><span>${esc(note)}</span></button>`
  ).join('')||'<p>No matching systems or worlds</p>'
  list.hidden=false
  list.scrollTop=0
  field.setAttribute('aria-expanded','true')
  field.removeAttribute('aria-activedescendant')
  activate(0)
 }
 const pick=(i:number)=>{
  const match=results[i]
  if(!match)return
  if(match.action){(list.children[i] as HTMLElement).click();return}
  close()
  if(match.point)installGalaxy(match.point.system)
  choose(match.id,match.system)
 }
 field.addEventListener('focus',()=>{
  const local=fromId(current()),log=new DiscoveryLog()
  discoveries=[...(local?[local]:[]),...log.list('saved'),...log.list('visited')]
  render()
 })
 field.addEventListener('input',render)
 field.addEventListener('keydown',e=>{
  // Consume chart keys before they reach the flight controls.
  e.stopPropagation()
  if(e.key==='Escape'){e.preventDefault();close()}
  if(e.key==='ArrowDown'||e.key==='ArrowUp'){
   e.preventDefault();activate(selected+(e.key==='ArrowDown'?1:-1))
  }
  if(e.key==='Enter'){e.preventDefault();pick(selected)}
 })
 list.addEventListener('mousedown',e=>e.preventDefault())
 list.addEventListener('click',e=>{
  const button=(e.target as HTMLElement).closest<HTMLElement>('[data-index]')
  if(button)pick(Number(button.dataset.index))
  else if((e.target as HTMLElement).closest('[data-action]'))close()
 })
 document.addEventListener('pointerdown',e=>{
  if(!list.hidden&&!(e.target as Element).closest('#map-find'))close()
 })
 field.addEventListener('keydown',e=>{if(e.key==='Tab')close()})
 return close
}
