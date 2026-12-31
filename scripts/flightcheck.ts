import './terrain'
import {Flight,Scenario} from '../src/sim/flight'
import {elements} from '../src/sim/orbit'
const list=process.argv.slice(2)
for(const name of (list.length?list:['earth:entry:earth','io:land:io','earth:land:moon','earth-entry','jupiter-entry','io:entry:jupiter','earth:transfer:moon'])){
 const [scen,mode,target,alt]=name.split(':')
 const a=new Flight(scen as Scenario)
 if(mode)a.navigate(mode as any,target as any,+alt||undefined)
 let status='',t=0
 const log=()=>{
  const {s,d,guidance:g}=a
  const el=elements(d.b,s.p,s.u)
  console.log(name, t.toFixed(1),Math.round(a.time),s.primary,g?.tour?.phase||g?.transfer?.phase||g?.stage||a.events[0]?.text, 'h',d.height.toFixed(0),'vr',d.vr.toFixed(1),'vh', d.horizontal.toFixed(1),'dv',Math.round(s.deltaV),'pe',Math.round(el.pe/1000),'ap',Math.round(el.ap/1000),'load',s.load.toFixed(2),'peak',s.peakG.toFixed(1),'skin',Math.round(s.skin),'shield',s.ablation.toFixed(2),'p',d.air.pressure.toFixed(0))
 }
 log()
 const dt=Number(process.env.DT||.1)
 while(t<300&&a.guidance){
  a.advance(dt);t+=dt
  const i=a.guidance?.tour?.phase||a.guidance?.transfer?.phase||a.guidance?.stage
  if(i!==status||Math.floor(t/10)>Math.floor((t-dt)/10)){if(i)status=i;log()}
 }
 if(process.env.LAUNCH&&a.s.onGround&&a.s.primary!=='earth'){
  a.navigate('launch',a.s.primary as any)
  while(t<550&&a.guidance){a.advance(dt);t+=dt;if(Math.floor(t/5)>Math.floor((t-dt)/5))log()}
  log()
 }
}
