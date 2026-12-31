import {stamp as wholeSeconds} from './program'

export const fps=24,total=20*fps,endCard=total
const transitStart=3,transitEnd=15,aftCut=17
const scenes=[
 [0,'exterior','Exterior','Earth orbit','See the Heighliner from outside before Asterion flies toward its open bore.'],
 [72,'approach','Earth approach','Earth orbit','Asterion waits on the axis of the entrance with Saturn already visible through the tunnel.'],
 [168,'passage','Inside passage','Heighliner bore','Running lights trace the walls as Asterion travels toward the junction.'],
 [228,'emergence','Emerging toward Saturn','Saturn end of the bore','The far mouth opens onto Saturn and its rings as Asterion clears the junction.'],
 [372,'arrival','Saturn arrival','Saturn orbit','The Heighliner matches Asterion to its orbit before releasing the ship.'],
 [408,'aft','Looking back at Earth','Saturn orbit','Turn toward the exit to see Earth framed by the same tunnel.'],
] as const

export function takeControls(seconds:number){
 const time=Number.isFinite(seconds)?seconds:0
 // The recorder advances the flight before painting each transit frame.
 // Sampling its end keeps frame 216 on Saturn's side of the junction.
 const advanceCount=Math.floor(time*fps+1e-6)-transitStart*fps+1
 const fraction=Math.min(1,Math.max(0,advanceCount/((transitEnd-transitStart)*fps)))
 const query=new URLSearchParams({
  renderer:'webgpu',vehicle:'asterion',start:'earth',heighliner:'saturn',linerAt:String(fraction),
 })
 if(time<transitStart)query.set('linerView','exterior')
 if(time>=aftCut)query.set('linerView','aft')
 return './?'+query
}

export const chapters=scenes.map(([frame,clip,title,where,description],i)=>{
 const next=scenes[i+1]?.[0]??endCard,at=frame/fps
 return {i,frame,at,next,length:next-frame,clip,offset:0,title,where,description,route:takeControls(at),action:'Pilot Asterion'}
})

export const atTime=(sec:number)=>chapters.reduce((current,next)=>sec>=next.at?next:current,chapters[0])
export function stamp(sec:number){
 const tenths=Math.round(sec*10),digit=tenths%10
 return wholeSeconds(tenths/10)+(digit?'.'+digit:'')
}
