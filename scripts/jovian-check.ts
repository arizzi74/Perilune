import './terrain'
import {Flight} from '../src/sim/flight'
import {Id,B} from '../src/sim/world'
const list=(process.argv.length>2?process.argv.slice(2):['io','europa','ganymede','callisto']) as Id[]
for(const from of list)for(const to of ['jupiter','io','europa','ganymede','callisto'] as Id[]){
 if(from===to)continue
 const f=new Flight('io')
 const dt=Number(process.env.DT||.1)
 if(from!=='io'||process.env.JUMP){
  f.navigate('warp',from)
  while(f.ap)f.advance(dt)
 }
 const wait=Number(process.env.WAIT||0)
 if(wait){
  const end=f.time+wait;f.setRate(2000)
  while(f.time<end-1e-4&&!f.s.destroyed)f.advance(Math.min(.2,(end-f.time)/2000))
  f.setTimeAuto()
 }
 const start=f.time
 const t=f.navigate('transfer',to)
 let i=0,stages=[],last=''
 while(i<400/dt&&f.ap){
  f.advance(dt);i++
  if(process.env.DETAIL&&last!==f.guidance?.label){last=f.guidance?.label||'done';if(!last.includes('window')&&!last.includes('Departure'))stages.push([Math.round(i*dt),last,Math.round(f.d.alt/1e3),Math.round(f.d.vr),Math.round(f.s.deltaV)])}
 }
 console.log(from,'→',to,i*dt<400?Math.round(i*dt)+'s':'TIMEOUT',Math.round((f.time-start)/3600)+'h',f.d.id,Math.round(f.d.alt/1000)+'km',Math.round(f.s.impulse)+'m/s',f.events[0].text)
 if(process.env.DETAIL)console.log(stages)
}
