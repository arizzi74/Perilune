import {ENCLOSURE,SECOND_SUN} from './state'

export const odysseyChapters=[
 {id:'odyssey',title:'The lunar monolith',place:'Moon',label:'I · Landing',image:'explore/sites/monolith.webp',
  description:'Walk the polar highlands or send a pulse from your lander. Follow the signal to Jupiter.',start:-1},
 {id:'swarm',title:'The swarm',place:'Jupiter',label:'II · Orbit',image:'explore/swarm.webp',
  description:'Fly alongside multiplying monoliths as they eclipse the clouds of Jupiter.',start:0},
 {id:'nova',title:'A second sun',place:'Jupiter',label:'III · Ignition',image:'explore/nova.webp',
  description:'Arrive moments before the nova. Ride the shock front and explore the moons in a new light.',start:ENCLOSURE-5}
] as const

export function odysseyFor(id:string){
 if(id==='europa-dawn')return {id,start:SECOND_SUN}
 if(id==='second-sun')return {...odysseyChapters[2],id,start:SECOND_SUN}
 return odysseyChapters.find(c=>c.id===(id==='monolith'?'odyssey':id))
}

export function searchOdyssey(q:string){
 const terms=q.toLowerCase().match(/[\p{L}\p{N}]+/gu)??[]
 if(!terms.length)return q.trim()?[]:odysseyChapters.slice()
 if(terms.length===1&&terms[0].length<3)return []
 return odysseyChapters.filter(c=>{
  const aliases='2001 a space odyssey 2010 the year we make contact monolith science fiction'
  const text=[c.id,c.title,c.description,c.place,c.label,aliases].join(' ').toLowerCase()
  const words:string[]=text.match(/[\p{L}\p{N}]+/gu)??[]
  return terms.every(t=>t.length<3?words.includes(t):text.includes(t))
 })
}
