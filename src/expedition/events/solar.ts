import {clamp,smooth} from '../../sim/math'

// A repeatable activity sequence for the simulated Sun. The calendar,
// flight sky and observer lens all read this same clock. These dates
// are invented and must never be shown as space weather predictions.
const cycle=22*3600
const center=(i:number)=>i*cycle+1050+Math.sin(4.79*i)*11520
export function solarBursts(t:number,horizon:number){
 const out:number[]=[]
 for(let i=Math.floor(t/cycle)-1;i<=Math.ceil((t+horizon)/cycle)+1;i++){
  const peak=center(i)
  if(peak+7800>=t&&peak<=t+horizon)out.push(peak)
 }
 return out
}
export function solarActivity(t:number){
 const i=Math.round(t/cycle)
 let peak=center(i)
 for(const j of [i-1,i+1])if(Math.abs(center(j)-t)<Math.abs(peak-t))peak=center(j)
 const age=t-peak
 const flare=smooth(age,-690,0)*Math.exp(-Math.max(0,age)/510)
 const mass=smooth(age,-440,470)*smooth(age,7800,4130)
 const reach=clamp((age+440)/8240)
 return {peak,flare,mass,reach,age}
}
