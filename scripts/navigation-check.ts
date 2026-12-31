import './terrain'
import {Flight} from '../src/sim/flight'
import {B,Id,limits} from '../src/sim/world'
import {Mission} from '../src/sim/guidance'
import {elements} from '../src/sim/orbit'
const dt=Number(process.env.DT||.104)
for(const route of process.argv.slice(2)){
 const [initial,...legs]=route.split(',')
 const [body,km]=initial.split(':') as [Id,string]
 const f=new Flight(body==='moon'||body==='io'?body:'earth')
 let ticks=0
 function fly(mode:Mission,target:Id,alt?:number,inc?:number){
  const before=f.s.deltaV
  const started=f.time
  const msg=f.navigate(mode,target,alt,inc)
  let count=0
  while(count*dt<480&&f.guidance){f.advance(dt);count++}
  const el=elements(f.d.b,f.s.p,f.s.u)
  const status=f.s.destroyed||f.guidance?.label||f.events[0]?.text||msg
  console.log(initial,mode,target,alt||'',status,'dv',Math.round(before-f.s.deltaV),'rem',Math.round(f.s.deltaV),'h',Math.round(f.d.alt/1000),'pe',Math.round(el.pe/1000),'ap',Math.round(el.ap/1000),'inc',(el.inc*180/Math.PI).toFixed(3),'sec',(count*dt).toFixed(1),Math.round(f.time-started))
  ticks+=count
 }
 if(f.d.id!==body||km)fly('warp',body,+km||undefined)
 for(const leg of legs){
  if(f.s.destroyed||f.ap)break
  const [mode,id,h,inc]=leg.split(':')
  fly(mode as Mission,(id||f.d.id) as Id,+h||undefined,inc?+inc:undefined)
 }
}
