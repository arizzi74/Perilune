import {startBurn} from '../../sim/burn'
import type {Flight} from '../../sim/flight'
import {initialOrder} from './inputs'

export const practiceStages={
 ignition:'Retrograde burn',
 entry:'Atmospheric entry',
 plasma:'Peak heating',
 chutes:'Main parachutes',
 landing:'Pacific splashdown',
 'starship-entry':'Starship reentry',
 'starship-descent':'Starship descent'
}
export type Practice=keyof typeof practiceStages
const starshipAltitudes={'starship-entry':79000,'starship-descent':12000}
type StarshipPractice=keyof typeof starshipAltitudes
function isStarshipPractice(stage:Practice):stage is StarshipPractice{
 return Object.hasOwn(starshipAltitudes,stage)
}
export function practiceStart(stage:Practice){
 return isStarshipPractice(stage)?{scenario:'earth-entry',vehicle:'starship'} as const:{scenario:'earth',vehicle:'pl01'} as const
}
export function practiceAt(value:string|null):value is Practice{
 return !!value&&Object.hasOwn(practiceStages,value)
}
function arrived(f:Flight,stage:Exclude<Practice,StarshipPractice>){
 switch(stage){
  case 'ignition':return f.elapsed>=55
  case 'entry':return f.d.alt<=125000
  case 'plasma':return f.d.alt<=61000
  case 'chutes':return f.d.height<=3410
  case 'landing':return f.d.height<=23
 }
}

async function rehearseStarship(f:Flight,altitude:number,yieldControl?:()=>Promise<void>){
 if(f.time!==0||f.scenario!=='earth-entry'||f.s.vehicle!=='starship'||!f.ap)return false
 f.setTimeAuto()
 let budget=performance.now()+12
 for(let i=0;i<10000;i++){
  f.advance(1/30)
  if(!f.ap||f.s.onGround||f.s.destroyed||f.d.id!=='earth')return false
  if(f.d.alt<=altitude){
   f.setRate(1)
   f.paused=true
   return true
  }
  if(yieldControl&&performance.now()>=budget){
   await yieldControl()
   budget=performance.now()+12
  }
 }
 return false
}

// Replay the same flight steps used for the film instead of teleporting the
// ship. This preserves shield temperature, canopy state and the entry trace.
export async function rehearse(f:Flight,stage:Practice,yieldControl?:()=>Promise<void>){
 if(isStarshipPractice(stage))return rehearseStarship(f,starshipAltitudes[stage],yieldControl)
 const order=initialOrder(f,'entry')
 if(f.time!==0||f.s.vehicle!=='pl01'||f.d.id!=='earth'||order.along!==-135||startBurn(f,order))return false
 f.pending={mode:'entry',target:'earth',km:420,vehicle:'pl01'}
 let mode=0
 let budget=performance.now()+12
 for(let i=0;i<3500;i++){
  if(mode===0&&f.d.height<3650){f.setRate(5);mode=1}
  if(mode===1&&f.d.height<2540){f.setTimeAuto();mode=2}
  f.advance(1/24)
  if(!f.ap||f.s.onGround||f.s.destroyed||f.d.id!=='earth')return false
  if(arrived(f,stage)){
   if(stage==='landing')f.setRate(1)
   else if(stage==='plasma')f.setRate(5)
   f.paused=true
   return true
  }
  if(yieldControl&&performance.now()>=budget){
   await yieldControl()
   budget=performance.now()+12
  }
 }
 return false
}
