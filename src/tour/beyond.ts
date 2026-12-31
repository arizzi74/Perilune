// The eight Beyond cuts are exact frame boundaries in the 42-second film.
// Each flight link opens a playable take on the corresponding scene.
export {stamp} from './program.ts'
export const fps=24,total=1008,endCard=total
const scenes=[
 [0,'andromeda','Above Andromeda','Andromeda · M31','vehicle=aurora&deep=andromeda','Fly Aurora','Take Aurora across the bright core and dust lanes of Andromeda. Switch to the telescope for a closer view of the spiral.'],
 [144,'polar','Whirlpool from above','Whirlpool · M51','vehicle=aurora&deep=whirlpool&side=pole&camera=cockpit','Enter the bridge','Look out from Aurora’s bridge above the Whirlpool Galaxy. The smaller galaxy beside its spiral arms is its companion.'],
 [264,'midpoint','Between galaxies','Local Group midpoint','vehicle=aurora&deep=midpoint','Survey the midpoint','Coast halfway between the Milky Way and Andromeda. Use the telescope to look back at either galaxy.'],
 [360,'passage','Opening a passage','Andromeda to the Choir','vehicle=aurora&beyond=choir&deep=andromeda','Plan the passage','Open the intergalactic atlas aboard Aurora to review the jump from Andromeda to the Choir Gate.'],
 [504,'city','A reply from the Choir','Choir Gate','vehicle=aurora&deep=choir','Contact the Choir','Enter the outskirts of the Choir Gate and send a beacon from Aurora. Watch the structure for a reply.'],
 [624,'transit','Through the gate','Choir · Passage','vehicle=aurora&deep=gate','Approach the gate','Bring Aurora through the aperture. Signal the Choir and use the passage assist, or hold the marked course under manual thrust.'],
 [768,'lyra','Lyra at Sombrero','Sombrero · M104','vehicle=lyra&deep=sombrero','Fly Lyra','Take Lyra along Sombrero’s dust lane and light the magnetic nozzle against the galaxy’s bright central bulge.'],
 [888,'pelagos','Orbit over Pelagos','Aster Vale · Pelagos','vehicle=lyra&start=mw900000000001w2','Orbit Pelagos','Fly Lyra over Pelagos in the Aster Vale system. Watch the planet’s curved horizon and choose your next orbit.']
] as const
export const chapters=scenes.map(([frame,clip,title,where,route,action,description],i)=>{
 const next=scenes[i+1]?.[0]??endCard
 return {i,frame,at:frame/fps,next,length:next-frame,clip,offset:0,title,where,route:'./?'+route,action,description}
})
export const atTime=(sec:number)=>chapters.reduce((c,n)=>sec+.002>=n.at?n:c,chapters[0])
