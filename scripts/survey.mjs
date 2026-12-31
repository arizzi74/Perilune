// Download a compact, reviewable snapshot of NASA Exoplanet Archive PSCompPars.
// Run with node scripts/survey.mjs. Static flight requires no network data service.
import {readFile,writeFile} from 'node:fs/promises'
const systems={
 proxima:['Proxima Cen','Proxima Centauri','b','Our nearest stellar neighbor'],
 trappist:['TRAPPIST-1','TRAPPIST-1','e','Seven rocky planets in tight formation'],
 toi700:['TOI-700','TOI-700','d','Two worlds in the habitable zone'],
 kepler186:['Kepler-186','Kepler-186','f','A cold, Earth-sized outer world'],
 lhs1140:['LHS 1140','LHS 1140','b','A possible water-rich super-Earth'],
 teegarden:["Teegarden's Star","Teegarden’s Star",'b','Three small planets around a faint red dwarf'],
 ross128:['Ross 128','Ross 128','b','A nearby temperate candidate'],
 kepler442:['Kepler-442','Kepler-442','b','A small world under an orange sun'],
 gliese12:['Gliese 12','Gliese 12','b','A warm planet about the size of Venus'],
 cancri:['55 Cnc','55 Cancri','e','A glowing lava world and four giants'],
 hr8799:['HR 8799','HR 8799','b','Four young giants and a debris disk'],
 wasp12:['WASP-12','WASP-12','b','A giant losing gas to its star'],
 hd189733:['HD 189733','HD 189733','b','A hot blue giant with silicate haze'],
 betapic:['bet Pic','Beta Pictoris','b','A sculpted dust disk and young giants']
}
const columns='pl_name,hostname,ra,dec,sy_dist,pl_orbper,pl_orbsmax,pl_orbeccen,pl_orbeccenlim,pl_rade,pl_bmasse,pl_bmassprov,pl_eqt,st_rad,st_mass,st_teff,st_rotp,pl_insol,pl_insollim,pl_orbsmaxlim,pl_orbperlim'
const names=Object.values(systems).map(([v])=>"'"+v.replaceAll("'","''")+"'").join(',')
const query='select '+columns+' from pscomppars where hostname in ('+names+') order by pl_name'
const rows=process.argv[2]?JSON.parse(await readFile(process.argv[2],'utf8')):await (await fetch('https://exoplanetarchive.ipac.caltech.edu/TAP/sync?'+new URLSearchParams({query,format:'json'}))).json()
const stars={},planets={}
for(const [id,[hostname,name,main,caption]] of Object.entries(systems)){
 const list=rows.filter(v=>v.hostname===hostname)
 const first=list.find(v=>v.pl_name===hostname+' '+main)
 if(!first)throw Error('Missing host '+id)
 const {st_mass:mass,st_rad:radius,st_teff:temperature,st_rotp:spin,ra,dec,sy_dist:pc}=first
 stars[id]={name,caption,main:id+main,mass,radius,temperature,spin,ra,dec,pc}
 for(const v of list){
  const suffix=v.pl_name.split(' ').pop()
  const {pl_orbper:days,pl_orbsmax:au,pl_orbeccen:e,pl_rade:r,pl_bmasse:m,pl_bmassprov:source,pl_eqt:temp,pl_insol:flux}=v
  if(!days||!au||!r||!m)throw Error('Review missing data for '+v.pl_name)
  if(v.pl_orbperlim||v.pl_orbsmaxlim||v.pl_insollim)throw Error('Review new bound on period, distance or flux for '+v.pl_name)
  const limit=v.pl_orbeccenlim
  planets[id+suffix]={host:id,name:name+' '+suffix,days,au,e:e??null,...(limit?{limit}:{}),r,m,source,temp,flux}
 }
}
await writeFile('src/sim/survey-data.json',JSON.stringify({stars,planets},null,1)+'\n')
console.log(Object.keys(stars).length,'stars and',Object.keys(planets).length,'planets')
