// Timeline in 24 fps output frames. Both editions (the movie and the
// interactive explorer) use these edit points and the same chapter names.
export const fps=24,total=2028,endCard=1928
export const scenes=[
 [0,'core/sunrise',3,'Orbital dawn','Earth','pass=sunrise','Review sunrise pass','Sunlight spills over the limb of Earth. Confirm the proposed orbit to watch the Sun emerge behind the atmosphere.'],
 [128,'eva/bridge',5,'The observation deck','Galactica','vehicle=galactica&start=earth&eva=1','Visit the bridge','Walk to the forward rail and look down on Earth. Follow the corridor to the flight pod to depart in a landing craft.'],
 [240,'eva/dragon',7,'Final approach','International Space Station','mission=dock','Fly the supply run','Guide Crew Dragon into the station port. Match the closing speed and orientation, dock, then unload the new hardware.'],
 [348,'eva/eva',3,'Outside the airlock','Earth orbit','start=earth&eva=suit','Start a spacewalk','Use short bursts from your suit thrusters to move around the hull. Watch the tether and keep enough oxygen to get back.'],
 [450,'core/aurora',25,'The auroral oval','Earth','pass=aurora','Review auroral pass','Approach the magnetic pole from the night side. Thin curtains of green and red light rise high above the darkened planet.'],
 [546,'eva/eagle',0,'Ascent stage','The Moon','mission=eagle','Fly the lunar sortie','Lift off from the descent stage and rejoin the command module in orbit. The landing legs and lower engine stay behind.'],
 [654,'surface/ocean',5,'Open water','Arabian Sea','site=ocean','Start at sea','Step out at sea after a splashdown. Use the boat to cross the swell and look back at the landing craft.'],
 [762,'core/jump',0,'The crossing','Earth to Saturn','start=earth&vehicle=starship&plan=saturn','Plan a jump','Take Starship from Earth orbit to Saturn. The fictional jump drive connects two points without accelerating across the distance.'],
 [882,'surface/enceladus',5,'South polar vents','Enceladus','site=enceladus','Land near the vents','Drive the rover toward the jets above the ice. The material ejected from the south polar fractures feeds Saturn’s E ring.'],
 [990,'surface/methane',0,'Methane sea','Titan','site=mare','Visit the sea','Board the boat to explore an imagined coast under Titan’s haze. The cold surface supports lakes of liquid hydrocarbons.'],
 [1062,'surface/fissure',7,'Under the ice','Europa','mission=rift','Explore the fissure','Take a submersible through a modeled opening in Europa’s ice. Follow the markers to survey three sites in the imagined ocean below.'],
 [1167,'surface/io',6,'Volcanic twilight','Io','site=io','Land on Io','Jupiter hangs over a field of active vents. Explore the lava flows in a suit or launch the lander back into orbit.'],
 [1272,'environment/comet',13,'A comet at close range','67P / Churyumov–Gerasimenko','events=67p','Follow the flyby','Pass the two lobes of the nucleus. Its shape comes from Rosetta observations. The dust and gas jets are an illustration.'],
 [1368,'environment/solar',4,'Eruption','The Sun','events=cme','Observe the eruption','Watch a coronal mass ejection expand into space. Pause the demonstration or scrub through the eruption to follow the front.'],
 [1476,'environment/eagle',6,'Inside the pillars','Eagle Nebula','events=eagle','Enter the nebula','Move through an artistic volume of dust and glowing gas inspired by the Pillars of Creation. Change your angle to see the gaps between pillars.'],
 [1584,'environment/kilonova',3,'A neutron star merger','Kilonova','events=kilonova','Watch the merger','Two neutron stars spiral together. The demonstration compresses the encounter and the resulting outflow into a single sequence.'],
 [1680,'core/kerr',11,'Bent light','Kerr observatory','gravity=gargantua','Trace the light','Vary the spin and inclination. Watch rays from the far side of the disk curve over and under the black hole.'],
 [1800,'core/plunge',15,'Across the horizon','Cygnus X-1','start=cygnus','Approach Cygnus X-1','Choose Enter horizon to begin the fall. Tidal forces tear the hull apart. A virtual observer continues across the horizon. A confirmed descent is one way.']
] as const
export const chapters=scenes.map(([frame,clip,offset,title,where,route,action,description],i)=>{
 const next=scenes[i+1]?.[0]??endCard
 return {i,frame,at:frame/fps,next,length:next-frame,clip,offset,title,where,route:'./?'+route,action,description}
})
export type Chapter=typeof chapters[number]
export const stamp=(sec:number)=>Math.floor(sec/60)+':'+String(Math.floor(sec%60)).padStart(2,'0')
export const atTime=(sec:number)=>chapters.reduce((c,n)=>sec+.002>=n.at?n:c,chapters[0])
