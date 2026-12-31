import './terrain'
import {Flight} from '../src/sim/flight'
for(const name of process.argv.slice(2)){
 const [type,delay,frame,alt,hold]=name.split(':')
 const dt=Number(frame)||.1
 const a=new Flight(type==='lunar'?'moon':'earth')
 const wait=(seconds:number)=>{
  a.setRate(2000)
  const until=a.time+seconds
  while(a.time<until-1e-4&&!a.s.destroyed)a.advance(Math.min(.2,(until-a.time)/2000))
  a.setTimeAuto()
 }
 wait(+delay||0)
 if(type!=='lunar'){
  a.navigate('transfer','moon',+alt||100)
  for(let i=0;i<350/dt&&a.ap;i++)a.advance(dt)
  if(a.s.primary!=='moon'||a.s.destroyed||a.ap||!a.events[0].text.includes('established')){console.log(name,'OUT FAIL',a.s.primary,a.d.alt,a.events[0].text);continue}
  wait(+hold||0)
 }
 const pre=a.s.deltaV,origin=a.time
 a.navigate('return','earth')
 let angle:number|undefined=undefined,vi=0,peakHeat=0,peek=false,maxVr=-1e9
 for(let i=0;i<500/dt&&a.ap;i++){
  a.advance(dt)
  if(a.d.id==='earth'){
   if(!peek&&a.d.alt<121920){
    angle=Math.asin(a.d.vr/a.d.speed)*180/Math.PI
    vi=a.d.speed;peek=true
   }
   if(peek)maxVr=Math.max(maxVr,a.d.vr)
   peakHeat=Math.max(peakHeat,a.s.heat)
  }
 }
 console.log(name,Math.round(pre),Math.round(pre-a.s.deltaV),Math.round((a.time-origin)/3600)+'h',angle?.toFixed(2),vi.toFixed(1),Math.round(maxVr),'peak',a.s.peakG.toFixed(2),'temp',(peakHeat/1e6).toFixed(2),'alt',Math.round(a.d.alt),a.events[0].text)
}
