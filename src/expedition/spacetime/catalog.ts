export const families=['Gravity','Higher dimensions','Time & motion','Quantum worlds'] as const
export const chapters=[
 {id:'bridge',family:0,name:'Through the wormhole',concept:'Traversable wormhole',kind:'Hypothesis',color:0x74dfff,hero:.623,
  clue:'Watch a ringed world fill the throat between two skies.',
  note:'The circular rim separates light that turns back from light that crosses the throat. The viewing angles use a simplified Ellis geometry. Keeping a real wormhole open would require extraordinary conditions.'},
 {id:'ergosphere',family:0,name:'The turning dark',concept:'Frame dragging',kind:'Observed effect',color:0xff9f58,hero:.46,
  clue:'Skim the twisted light of a spinning black hole.',
  note:'A rotating mass drags nearby inertial frames. In the ergosphere every possible future path must turn with the hole. The bright loops are images of the hot disk bent by gravity. This flyby exaggerates the twist.'},
 {id:'strain',family:0,name:'The last orbit',concept:'Gravitational waves',kind:'Observed effect',color:0xbb9eff,hero:.43,
  clue:'Follow a pair of stars into their final, rising chirp.',
  note:'Passing waves stretch distances along one axis and squeeze them along the other. The ripples make that tiny strain visible. The wave spacing closes as the pair spirals together.'},
 {id:'string',family:0,name:'A split in the sky',concept:'Cosmic string lens',kind:'Hypothesis',color:0xff8a82,hero:.44,
  clue:'Watch a single spiral galaxy appear on both sides of a seam.',
  note:'A straight cosmic string would leave a wedge missing from the geometry of space. Light from a distant object could reach you along two paths. The bright line marks the hypothetical string.'},
 {id:'hypercube',family:1,name:'The fourth axis',concept:'Tesseract',kind:'Mathematics',color:0x96dfff,hero:.476,
  clue:'Fly inside the shadow of a four-dimensional cube.',
  note:'Sixteen vertices rotate in four spatial dimensions and project into three. Follow the cyan and gold cubes as their connecting edges turn through the fourth axis. Their apparent size changes during projection.'},
 {id:'branes',family:1,name:'Between worlds',concept:'Brane cosmology',kind:'Hypothesis',color:0x89e2cc,hero:.43,
  clue:'Leave one sheet of space and cross the gap to another.',
  note:'Some models confine ordinary matter to a lower-dimensional space within a higher-dimensional bulk. The luminous sheets stand in for whole universes. Crossing between them is an imagined journey.'},
 {id:'compact',family:1,name:'The hidden garden',concept:'Compact dimensions',kind:'Hypothesis',color:0xf9a3df,hero:.45,
  clue:'Trace the curled folds of dimensions too small to see.',
  note:'In some string models extra spatial dimensions curl into a tiny shape at every point. These glasslike flowers are an artistic projection inspired by Calabi–Yau geometry.'},
 {id:'torus',family:1,name:'Infinite return',concept:'Three-torus topology',kind:'Mathematics',color:0x72e7cf,hero:.43,
  clue:'Keep track of one ringed planet as it fills a repeating sky.',
  note:'In a three-torus the opposite faces of a volume join. A straight flight can lead back to its starting point. The repeated planets represent the same object seen along different paths.'},
 {id:'aberration',family:2,name:'The forward sky',concept:'Relativistic aberration',kind:'Observed effect',color:0xa8d4ff,hero:.245,
  clue:'Reach 97.7% of light speed, then slow down again.',
  note:'As you speed up, more of the sky crowds into your forward view. The ray directions and Doppler factor follow special relativity. The palette compresses the spectral shift so it stays visible.'},
 {id:'metric',family:2,name:'Inside the bubble',concept:'Alcubierre metric',kind:'Hypothesis',color:0x78edc6,hero:.65,
  clue:'Look aft to see the expanding wake of a warp bubble.',
  note:'In this mathematical spacetime the region around the pilot stays locally calm while space contracts ahead and expands behind. The luminous contours visualize the change in spacing. No working warp drive exists.'},
 {id:'loop',family:2,name:'An earlier self',concept:'Closed timelike curve',kind:'Mathematics',color:0xffb875,hero:.46,
  clue:'Follow a beacon as its earlier signals meet its own path.',
  note:'Certain solutions of general relativity contain paths that lead back to an earlier event while a traveler’s watch keeps advancing. The ribbon diagrams this loop. Each light is a different sighting of one beacon.'},
 {id:'boundary',family:2,name:'The outer surface',concept:'Holographic duality',kind:'Theoretical model',color:0x87baff,hero:.426,
  clue:'See a luminous boundary echo through the space it encloses.',
  note:'In holographic dualities, two physical descriptions with different numbers of dimensions can encode the same information. The luminous patterns trace this correspondence in a simplified curved space.'},
 {id:'foam',family:3,name:'Quantum foam',concept:'Planck-scale geometry',kind:'Hypothesis',color:0xf097c4,hero:.42,
  clue:'Move through a shifting web of iridescent cavities.',
  note:'One proposal imagines large fluctuations of geometry at very small scales. The changing surfaces are a visual analogy. Astronomers have already constrained some versions of this idea.'},
 {id:'branches',family:3,name:'Diverging histories',concept:'Many worlds',kind:'Interpretation',color:0xffbd62,hero:.435,
  clue:'Ride one river of light as alternative histories diverge.',
  note:'In the many-worlds interpretation, different outcomes become effectively independent through decoherence. The strands represent histories. They do not predict a route for travel between branches.'},
 {id:'bubbles',family:3,name:'A sea of universes',concept:'Eternal inflation',kind:'Hypothesis',color:0xe798ff,hero:.478,
  clue:'Pass between two expanding universes as their walls meet.',
  note:'Some models predict that inflation could continue in one region while ending in others. Each colored bubble suggests one such region. The outside view and the galaxies inside are imagined.'},
 {id:'bounce',family:3,name:'The great rebound',concept:'Loop quantum cosmology',kind:'Hypothesis',color:0xffacea,hero:.504,
  clue:'Watch a contracting cosmos turn into an expanding one.',
  note:'In some models quantum effects halt contraction at high density and lead to renewed expansion. The visible cosmic web and burst of light compress that speculative history into a single flight.'}
] as const
export type Chapter=typeof chapters[number]
export type ChapterId=Chapter['id']
// Only journeys that represent an extra spatial coordinate expose this
// control. Moving through it is independent of route time or orientation.
export function extraAxis(entry:Chapter){
 switch(entry.id){
  case 'hypercube':return 'Move along the fourth axis to change the projection of all eight cells.'
  case 'branes':return 'Cross the gap between sheets along the extra axis.'
  case 'compact':return 'Explore different folds of the curled dimension.'
 }
}
export const chapter=(id:unknown)=>chapters.find(c=>c.id===id)
export const chapterNumber=(c:Chapter)=>String(chapters.indexOf(c)+1).padStart(2,'0')
export const seconds=20
export const speeds=[.25,.5,1,2,4] as const
export function neighbour(id:ChapterId,offset:number){
 const i=chapters.findIndex(c=>c.id===id)
 return chapters[((i+offset)%chapters.length+chapters.length)%chapters.length]
}
export function arrivalAt(at:string|null){
 if(at===null||at.trim()==='')return
 const t=Number(at)
 if(Number.isFinite(t)&&t>=0&&t<=1)return t
}
export function linkForScene(href:string,entry:Chapter,position:number,withShip:boolean){
 const url=new URL(href)
 const previous=new URLSearchParams(url.search)
 url.search=''
 url.hash=''
 for(const key of ['vehicle','renderer'])if(previous.has(key))url.searchParams.set(key,previous.get(key)!)
 url.searchParams.set('spacetime',entry.id)
 url.searchParams.set('at',position.toFixed(4))
 if(!withShip)url.searchParams.set('ship','0')
 return url
}
