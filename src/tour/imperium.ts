export {stamp} from './program'

// Native 24 fps edit. The playable links start at the gate or at the
// world's approach fix, so the pilot can fly the chapter at their own pace.
export const fps=24,total=32*fps,endCard=total
const descent=(id:string,ship:'ornithopter'|'lighter'|'ixian',light:'day'|'sunset'='day')=>
 'imperium='+id+'&vehicle='+ship+'&descent=1&light='+light
const scenes=[
 [0,'gate','Through the Heighliner','Caladan to Arrakis','Fly the passage',
  'from=caladan&heighliner=arrakis&vehicle=lighter&linerAt='+7.72/24,
  'Take the helm of a Spice lighter inside the Heighliner. Steer through the illuminated passage or select Autopilot to ride the lane to Arrakis.'],
 [5,'arrakis','Arrakis','Arrakeen · Shield Wall','Fly the ornithopter',
  descent('arrakis','ornithopter'),
  'Follow the beacons over the dunes to the landing pad below the Shield Wall. Select Auto land to settle the Kite and recover a Fremen thumper.'],
 [10,'caladan','Caladan','Castle Caladan · Headland','Fly the lighter',
  descent('caladan','lighter'),
  'Bring the Spice lighter across the bay to Castle Caladan. Follow the line of markers toward the headland and brake above the round pad.'],
 [15,'giedi','Giedi Prime','Harko · Slag terrace','Fly the lighter',
  descent('giedi','lighter'),
  'Watch the sky above Harko’s arena for black fireworks. Keep the stands on your right and follow the beacons to the pad on the slag terrace.'],
 [19,'salusa','Salusa Secundus','Zimia · Parade ground','Fly the lighter',
  descent('salusa','lighter'),
  'Look through the storm for the outer parade ground. Bring the lighter to a hover above the pad, then let guidance finish the descent.'],
 [23,'ix','Ix','Vernii · Vent field','Fly the courier',
  descent('ix','ixian'),
  'Plumes of steam mark the underground workshops. Fly the Ixian courier toward the circular doors and land below them to inspect an Ixian micrometer.'],
 [28,'sunset','Arrakis at sunset','Arrakeen · Shield Wall','Fly at sunset',
  descent('arrakis','ornithopter','sunset'),
  'Return to Arrakeen in the last light of day. Cycle the camera to Horizon and drag to look around as the ornithopter descends.'],
] as const

export const chapters=scenes.map(([at,clip,title,where,action,query,description],i)=>{
 const frame=at*fps,next=(scenes[i+1]?.[0]??total/fps)*fps
 return {i,clip,at,frame,next,length:next-frame,offset:0,title,where,action,description,route:'./?renderer=webgpu&'+query}
})
export const atTime=(sec:number)=>chapters.reduce((current,next)=>sec>=next.at?next:current,chapters[0])
