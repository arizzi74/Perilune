// The ascent is recorded at 24 fps. Practice links rebuild the launch
// and open the selected checkpoint in Director camera.
export {stamp} from './program.ts'
export const fps=24,total=864,endCard=828
const scenes=[
 [0,'pad','On the pad','Texas coast','Open launch pad','Starship stands on Super Heavy beside the launch tower. Start countdown to watch the stack lift off from the Texas coast.'],
 [96,'ignition','Booster ignition','Launch mount','Fly from here','Resume just before ignition. Super Heavy’s engines light beneath the stack. Exhaust and steam spread across the pad as thrust builds.'],
 [192,'tower','Clearing the tower','Above the launch pad','Fly from here','Watch the stack rise past the tower. Once it clears the launch site, it tips toward the horizon and begins to build sideways speed.'],
 [288,'sound','Through Mach 1','Lower atmosphere','Fly from here','Look down from the ship as it approaches the speed of sound. Watch the Mach readout pass 1. Max Q comes later, when the combination of air density and speed produces the highest dynamic pressure.'],
 [396,'staging','Hot staging','Upper atmosphere','Fly from here','Super Heavy throttles down as Starship lights its own engines. The stages are still joined when the upper stage starts firing.'],
 [516,'separation','Stage separation','Above Earth','Fly from here','Look up from Super Heavy as Starship pulls away under power. The booster follows a separate arc back toward Earth.'],
 [612,'upper','Starship ascent','Above the atmosphere','Fly from here','Watch Earth’s curved horizon behind Starship. The ship keeps climbing as it turns toward the horizon to build the sideways speed it needs for orbit.'],
 [720,'orbit','Orbit insertion','About 300 km above Earth','Fly from here','Starship coasts to the top of its climb, then burns to raise the low point of its path above the atmosphere. After cutoff, choose Take control in orbit or Guided return.']
] as const
export const chapters=scenes.map(([frame,clip,title,where,action,description],i)=>{
 const next=scenes[i+1]?.[0]??endCard
 const route='./?launch=day'+(i?'&step='+clip:'')
 return {i,frame,at:frame/fps,next,length:next-frame,clip,offset:0,title,where,route,action,description}
})
export const atTime=(sec:number)=>chapters.reduce((c,n)=>sec+.002>=n.at?n:c,chapters[0])
