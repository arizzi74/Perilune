// The return flight is recorded at 24 fps. Practice links rebuild the same
// PL-01 flight from orbit and pause at the start of the selected phase.
export {stamp} from './program.ts'
export const fps=24,total=960,endCard=924
const scenes=[
 [0,'dawn','Your starting orbit','Earth orbit','start=earth','Start in orbit','Start 420 km above Earth in the PL-01. The goal is to slow down enough to reach the atmosphere, deploy the heat shield and land in the Pacific.'],
 [84,'planner','Plan a burn','Map → Burn','burn=raise','Open the planner','Choose Entry. The planned burn will slow the ship by 135 m/s. Follow the orange path to the red dot where it meets the atmosphere.'],
 [252,'guidance','Arm entry guidance','One minute to ignition','burn=entry','Prepare entry','Check Guide entry after cutoff. Select Review risk, then Confirm burn. The computer will handle the shield, descent and parachutes.'],
 [420,'engine','Retrograde burn','420 km above Earth','practice=ignition','Fly the burn','Resume just before ignition. The engine fires opposite the direction of travel for about 5.6 seconds. The ship then coasts behind its heat shield.'],
 [552,'air','Atmospheric entry','Upper atmosphere','practice=entry','Fly the entry','Resume at 125 km. Watch the airspeed and heating rate as the atmosphere thickens. The ship is still moving at more than 7 km/s relative to the air.'],
 [672,'heat','Peak heating','Over the Pacific','practice=plasma','Ride through peak heat','Resume just before peak heating. The shield reaches about 455 kW/m² of heat flux. The largest load on the crew comes later, around 45 km up.'],
 [732,'parachutes','Main parachutes','3 km above the ocean','practice=chutes','Fly under parachutes','Watch the small drogues give way to three large canopies. Their lines follow the airflow. Rotate the view to see how the ship hangs beneath them.'],
 [852,'water','Pacific splashdown','North Pacific Ocean','practice=landing','Finish the descent','Resume near the water. After recovery, open Settings → Entry data to compare the heating and load peaks. Look for both stages of the parachutes.']
] as const
export const chapters=scenes.map(([frame,clip,title,where,route,action,description],i)=>{
 const next=scenes[i+1]?.[0]??endCard
 return {i,frame,at:frame/fps,next,length:next-frame,clip,offset:0,title,where,route:'./?'+route,action,description}
})
export const atTime=(sec:number)=>chapters.reduce((c,n)=>sec+.002>=n.at?n:c,chapters[0])
