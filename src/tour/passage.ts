// Passage is recorded frame by frame at 24 fps and ends with the jump.
export {stamp} from './program.ts'
export const fps=24,total=432,endCard=total
const scenes=[
 [0,'entry','Atmospheric entry','Earth','practice=plasma','Fly the entry','Follow the PL-01 into Earth’s atmosphere. Watch the heat shield as the air thickens.'],
 [96,'weather','The Great Red Spot','Jupiter','start=jupiter&weather=1','Watch Jupiter’s weather','Follow the Great Red Spot and neighboring cloud bands. The film shows Jupiter’s weather at 43,200×.'],
 [180,'rings','Through the A ring','Saturn','rings=1','Review the ring pass','Watch ice grains and elongated wakes slide past the ship. Review the proposed flight through Saturn’s A ring in the simulator.'],
 [276,'jump','Dimensional jump','Earth to Cygnus X-1','start=earth&plan=cygnus','Plan the jump','Depart Earth orbit and watch the view open onto the Cygnus X-1 system.']
] as const
export const chapters=scenes.map(([frame,clip,title,where,route,action,description],i)=>{
 const next=scenes[i+1]?.[0]??endCard
 return {i,frame,at:frame/fps,next,length:next-frame,clip,offset:0,title,where,route:'./?'+route,action,description}
})
export const atTime=(sec:number)=>chapters.reduce((c,n)=>sec+.002>=n.at?n:c,chapters[0])
