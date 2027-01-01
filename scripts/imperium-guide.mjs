// Build the field guide with node scripts/imperium-guide.mjs.
// Add --pilot to republish the pilot guide using the same latest plates.
// Use --proof to check layout without writing to public/.
// Six artifact portraits are cached by source digest. No server is needed.
import assert from 'node:assert/strict'
import {existsSync} from 'node:fs'
import {mkdir,readFile,writeFile,chmod} from 'node:fs/promises'
import {createHash} from 'node:crypto'
import {execFileSync} from 'node:child_process'
import {build} from 'esbuild'
import {chromium} from 'playwright'
import sharp from 'sharp'
import 'tsx/esm'
import {linerPlate,publicationPdf} from './guide-plates.mjs'
const {journeys}=await import('../src/imperium/journeys.ts')
const {imperiumWorlds,imperiumById}=await import('../src/imperium/worlds.ts')
const {imperiumSources}=await import('../src/imperium/sources.ts')
const {imperialHosts,imperialOrbits,imperialSystems}=await import('../src/imperium/orbits.ts')
const {defaultDuneShip}=await import('../src/imperium/approach.ts')
const {vehicles}=await import('../src/sim/vehicles.ts')
const {ports,solarPorts}=await import('../src/sim/heighliner.ts')
const {collectionLabel,findWorlds}=await import('../src/imperium/search.ts')
const {shaftDepth,liftDuration}=await import('../src/imperium/lift.ts')
const {huntDuration,escapeLimit}=await import('../src/imperium/hunt.ts')
const {lighting}=await import('../src/imperium/sun.ts')
const {districts}=await import('../src/imperium/districts.ts')
const temp='checks/imperium-guide'
const proof=process.argv.includes('--proof')
const out=proof?temp+'/proof.pdf':'public/imperium-guide.pdf'
const home='https://arizzi74.github.io/perilune/play/'
const world=id=>{assert.ok(imperiumById.has(id),id);return imperiumById.get(id)}
const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const num=(n,d=2)=>String(n).padStart(d,'0')
const url=fields=>home+'?'+new URLSearchParams(fields)
const directory=url({imperium:'all'})
const collection=url({expedition:'journeys'})
const journey=id=>url({journey:id})
const localPlan=url({gate:'earth',exit:'arrakis'})
const throughPlan=url({start:'io',vehicle:'ixian',plan:'moon',propulsion:'heighliner'})
const ioPlan=url({start:'moon',vehicle:'pl01',plan:'io',propulsion:'heighliner',refuel:1})
const caladanPlan=url({imperium:'caladan',gate:'caladan',exit:'arrakis',vehicle:'lighter'})
const film=home+'tour.html?lesson=imperium'
const district=id=>url({imperium:'arrakis',district:id,descent:1})
const flight=(id,landing=true,vehicle=defaultDuneShip(id))=>url({imperium:id,...landing?{descent:1}:{},vehicle})
const flyby=(id,autoland=true)=>url({imperium:id,descent:1,vehicle:defaultDuneShip(id),camera:'flyby',...autoland?{autoland:1}:{}})
const vernii=city=>url({imperium:'ix',vernii:city?'city':'1',vehicle:'ixian'})
const atlas=id=>url({imperium:'all',world:id})
const link=(href,title)=>`<a href="${esc(href)}">${esc(title)}</a>`
const ships=['ornithopter','ixian','lighter']
const galleries=[
 {title:'Where the trees end',label:'Forests and rivers',
  lead:'Look for movement above the canopy. Rising seeds reveal the air currents on Rossak. On Chapterhouse a flock of birds circles the last irrigated rows.',
  tip:'Select <strong>Flyby</strong> beside the instruments for a tracking view. '+link(flyby('chapterhouse',false),'Fly Chapterhouse by hand')+' or choose <strong>Guided flyby</strong> to watch an automatic landing.',
  rows:[
   ['chapterhouse','Green orchards meet the desert outside the folded stone walls. Follow the empty rows east to see where the water ran out.'],
   ['ecaz','A giant tree rises from the fog. Follow its divided trunk to the branches that carry whole gardens high above the forest.'],
   ['rossak','Cliff dwellings hang above a purple jungle. Trace the slender bridges from one crag to the next through the drifting mist.'],
   ['poritrin','Sails pass beneath the great span outside Starda. Look for the two bronze poles above the workshops on the hill.']
  ]},
 {title:'Machines on the skyline',label:'Quarries and shipyards',
  lead:'A quarry wheel, a ship on the stocks, an orange furnace, a door set into a volcano. Each landmark tells you where to begin looking for the pad.',
  tip:'Choose '+link(url({imperium:'junction',descent:1,camera:'horizon'}),'Horizon at Junction')+' and drag to compare the size of the shipyard with the vessel in its cradle. The ship waits until you take control.',
  rows:[
   ['hagal','Crystal faces rise beyond the wheel of a mining machine. Turn across the quarry to catch the light moving along the edges.'],
   ['junction','The hull between the gantries dwarfs the ships that cross the apron. Keep the line of approach markers in sight.'],
   ['corrin','Use the lit face of the works to orient yourself under a red sky. The round pad lies in the shadow of the machine stronghold.'],
   ['tupile','Two curved walls enclose a single disk above the steps. This volcanic refuge is one interpretation of the Guild’s hidden sanctuary.']
  ]},
 {title:'From sea ice to cloud tops',label:'Water and weather',
  lead:'When the ground is water or a deep layer of gas, the deck is your whole walking area. After touchdown, open the airlock and look back at the ship.',
  tip:'Open '+link(atlas('lankiveil'),'Lankiveil')+' in the atlas. Filter by <strong>On screen</strong> for '+findWorlds('','filmed').length+' settings from the films and <em>Dune: Prophecy</em>, or choose <strong>Landmark views</strong> for the '+findWorlds('','landmarks').length+' destinations pictured in this guide.',
  rows:[
   ['ginaz','Look for two tall blades on the Swordmaster strand. A straight causeway leads from the water’s edge toward the school.'],
   ['buzzell','The dome stands out against the low clouds. Descend alongside the towers that mark the shoals of the soostone collectors.'],
   ['lankiveil','Along the winter strand, the sea has frozen around the docks. Watch the ships above the ice against the dark mountain walls.'],
   ['ven','The balloons carry a station at the one-bar level of this pink gas giant. Look below the cables for the round landing deck.']
  ]}
]
const plates=['arrakis','ix','caladan','giedi','salusa','kaitain','tleilax','richese','wallach','palace','ruins','enfeil',
 ...galleries.flatMap(page=>page.rows.map(([id])=>id)),'arvon','krelln','vernii','vernii-lift','wormsign','wormsign-approach']
for(const w of findWorlds('','landmarks'))assert.ok(plates.includes(w.id),'Missing landmark '+w.id)
const finds=['arrakis','ix','caladan','giedi','kaitain','wallach']
const sorted=[...imperiumWorlds].sort((a,b)=>a.name.localeCompare(b.name,'en'))
const chunks=Array.from({length:Math.ceil(sorted.length/20)},(_,i)=>sorted.slice(i*20,i*20+20))
const firstIndex=10,localFlights=firstIndex+chunks.length,firstGallery=localFlights+1
const moons=firstGallery+galleries.length,underground=moons+1,roam=underground+1,wormPage=roam+1,final=wormPage+1
const executablePath=[process.env.CHROMIUM,chromium.executablePath(),
 process.env.HOME+'/.cache/ms-playwright/chromium-1243/chrome-linux-arm64/chrome',
 process.env.HOME+'/.cache/ms-playwright/chromium_headless_shell-1243/chrome-headless-shell-linux-arm64/chrome-headless-shell'].find(p=>p&&existsSync(p))
await mkdir(temp,{recursive:true})
const jpeg=data=>'data:image/jpeg;base64,'+data.toString('base64')
const pics=new Map()
function image(key,alt='',cls=''){
 assert.ok(pics.has(key),key)
 return `<img src="${pics.get(key)}" alt="${esc(alt)}" class="${cls}">`
}

// Use the actual 3D exhibit with the same pose and light as the collection.
async function photograph(){
 const digest=createHash('sha256')
 for(const src of ['src/view/imperial-artifacts.ts','src/imperium/worlds.ts'])digest.update(await readFile(src))
 const stamp=digest.digest('hex').slice(0,12)
 const path=id=>temp+'/artifact-'+stamp+'-'+id+'.jpg'
 const missing=finds.filter(id=>!existsSync(path(id))||process.argv.includes('--refresh'))
 if(missing.length){
  const js=await build({stdin:{contents:`
   import {ArtifactExhibit} from './src/view/imperial-artifacts.ts'
   import {imperiumById} from './src/imperium/worlds.ts'
   const room=new ArtifactExhibit(document.querySelector('main'),()=>{})
   window.pose=id=>new Promise(resolve=>{
    room.show(imperiumById.get(id))
    if (id==='arrakis'||id==='wallach')room.magnify(1.07)
    requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))
   })
   window.release=()=>room.dispose()`,resolveDir:process.cwd()},bundle:true,format:'iife',write:false})
  const browser=await chromium.launch({executablePath,args:['--no-sandbox','--enable-unsafe-swiftshader','--use-angle=swiftshader']})
  try{
   const p=await browser.newPage({viewport:{width:520,height:520},reducedMotion:'reduce'})
   await p.setContent('<style>body{margin:0}main{width:520px;height:520px;background:radial-gradient(circle,#3c3735 0,#12161d 69%)}canvas{display:block;width:100%;height:100%}</style><main></main>')
   await p.addScriptTag({content:js.outputFiles[0].text})
   for(const id of missing){
    await p.evaluate(id=>window.pose(id),id)
    const capture=await p.screenshot({type:'jpeg',quality:94,timeout:90000})
    const {entropy}=await sharp(capture).stats()
    assert.ok(entropy>4,'Missing exhibit '+id)
    await writeFile(path(id),capture)
   }
   await p.evaluate(()=>window.release())
  }finally{await browser.close()}
 }
 for(const id of finds)pics.set('artifact-'+id,jpeg(await readFile(path(id))))
}
await photograph()
if(process.argv.includes('--plates'))process.exit(0)

for(const id of plates){
 const source='public/imperium/'+id+'.webp'
 pics.set(id,jpeg(await sharp(source).resize({width:1550,withoutEnlargement:true}).jpeg({quality:94,chromaSubsampling:'4:4:4'}).toBuffer()))
}
pics.set('heighliners',jpeg(await linerPlate('Guild')))
for(const key of ships)pics.set(key,'data:image/webp;base64,'+(await readFile('public/vehicles/'+key+'.webp')).toString('base64'))
for(const w of sorted){
 const portrait=sharp('public/globes/'+w.id+'.webp')
 if(w.id==='arrakis')pics.set('orb-night',jpeg(await portrait.clone().resize(180).flatten({background:'#10151d'}).jpeg({quality:94}).toBuffer()))
 const globe=await portrait.resize(96).flatten({background:'#f7f5ef'}).jpeg({quality:90}).toBuffer()
 pics.set('orb-'+w.id,jpeg(globe))
}
const font=async path=>'data:font/woff2;base64,'+(await readFile('node_modules/'+path)).toString('base64')
const mark=(await readFile('public/mark.svg','utf8')).trim()
const css=`
@page{size:A4;margin:0}
@font-face{font-family:Space;src:url(${await font('@fontsource-variable/space-grotesk/files/space-grotesk-latin-wght-normal.woff2')});font-weight:300 700}
@font-face{font-family:Inter;src:url(${await font('@fontsource-variable/inter/files/inter-latin-wght-normal.woff2')});font-weight:100 900}
@font-face{font-family:Plex;src:url(${await font('@fontsource/ibm-plex-mono/files/ibm-plex-mono-latin-500-normal.woff2')});font-weight:500}
*{box-sizing:border-box;margin:0}
:root{--ink:#131923;--copy:#324051;--gold:#ffcf8e;--accent:#8d461b;--rule:#c9c7bc;--paper:#f7f5ef}
body{background:var(--ink);font:440 15px/1.53 Inter,sans-serif;color:var(--copy);print-color-adjust:exact;-webkit-print-color-adjust:exact}
article{width:210mm;height:296.8mm;position:relative;page-break-after:always;overflow:hidden;background:var(--paper);padding:0 45px}
article:last-of-type{page-break-after:auto}
article.dark{background:#10151d;color:#c5cfda;--ink:#fff5e3;--accent:#ffd090;--rule:#46464a}
a{color:var(--accent);font-weight:580;text-underline-offset:3px;text-decoration-thickness:1px}
img{display:block;object-fit:cover}
header,footer,.brand,.inline,.metrics,.platehead{display:flex;align-items:center}
header,footer,.inline,.platehead{justify-content:space-between}
header,footer,.brand,small,.overline,.launch,.metrics,.micro{font:500 11.6px/1.4 Plex,monospace;text-transform:uppercase;letter-spacing:1.04px;color:var(--accent)}
.brand{font:680 15px Space,sans-serif;letter-spacing:3.2px;gap:10px;color:var(--ink)}
.brand svg{height:27px;width:27px}
article:not(.dark) .brand svg g{stroke:#24394a}
article:not(.dark) .brand svg path[fill]{fill:#9d5122}
header{height:73px;border-bottom:1px solid var(--rule)}
footer{position:absolute;bottom:25px;left:45px;right:45px;border-top:1px solid var(--rule);padding-top:14px;letter-spacing:.7px;font-size:11px}
footer a,header a{font-weight:500;color:inherit;text-decoration:none}
footer span{color:var(--ink)}
h1,h2,h3,b,strong{color:var(--ink)}
h1,h2,h3{font-family:Space,sans-serif;letter-spacing:-.036em;font-weight:580;line-height:1.055}
h1{font-size:48px;margin:21px 0 15px}
h2{font-size:29px}
h3{font-size:20.5px}
strong,b{font-weight:650}
p+p{margin-top:10px}
.lead{font-size:17px;line-height:1.49}
.strip{width:calc(100% + 90px);margin:22px -45px 19px;height:319px}
.caption{margin-top:12px;font-size:13px}
.kicker{margin:25px 0 8px}
.cols{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:26px}
.cols h3{margin:0 0 8px}
.cols p{font-size:14.5px}
.rule{border-top:1px solid var(--rule);margin-top:22px;padding-top:21px}
.launch{display:inline-block;font-size:12px;letter-spacing:.3px}
.launch a{text-decoration:none;border-bottom:1px solid currentColor;padding-bottom:3px}
.shortcut{display:flex;gap:14px;align-items:center}
.shortcut a{font:500 12px Plex,monospace}
.metrics{gap:20px;margin-top:12px;letter-spacing:0;font-size:12px;text-transform:none}
.key{color:var(--accent);font:500 .92em Plex,monospace}
.hero-row{display:flex;align-items:center;gap:16px}
.hero-row img{width:72px;height:72px}
.hero-row h2{margin-bottom:4px}
.cover{background:#12151a;color:#c7c5c2}
.cover header{height:87px}
.cover h1{font-size:91px;letter-spacing:-.069em;margin:28px 0 11px;font-weight:510}
.cover .lead{max-width:592px;color:#c5cbd0;font-size:19.5px}
.cover .strip{height:438px;margin:32px -45px 13px}
.cover .inline{font:500 11px Plex,monospace;text-transform:uppercase;letter-spacing:1px;color:#f7ce98}
nav{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));column-gap:32px;margin-top:27px}
nav a,.index a,.reading a{display:flex;align-items:center;font-weight:540;gap:14px;color:var(--ink);border-bottom:1px solid var(--rule);text-decoration:none}
nav a{font:510 17px Space,sans-serif;height:29px}
nav a span,.index span,.reading span{font:500 12px Plex,monospace;color:var(--accent)}
nav a b,.index b,.reading b{margin-left:auto;color:var(--accent);font:500 17px Space,sans-serif}
.cover .launch{display:flex;justify-content:space-between;margin-top:22px}
.steps{display:grid;grid-template-columns:43px 1fr;row-gap:19px}
.steps>span{font:500 20px Space,sans-serif;color:var(--accent)}
.steps h3{margin-bottom:5px}
.steps p{font-size:14.5px}
.steps+aside,aside.note{margin-top:24px;padding:17px 21px;background:#eee7d9;border-left:3px solid #aa5a27;font-size:14px}
.ships{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:18px;margin:16px 0 19px}
.ships img{width:100%;height:127px;background:#141a23;padding:14px;object-fit:contain}
.ships a{display:block;font:560 20px Space,sans-serif;letter-spacing:-.025em;margin:9px 0 4px}
.ships small{letter-spacing:.1px;text-transform:none}
.ships p{font-size:13.8px;margin-top:6px;line-height:1.45}
.glide{display:block;width:100%;margin:12px 0 20px}
.glide text{font:500 12px Plex,monospace;fill:#d8e6e9}
.glide .call{fill:#ffd394;font-size:13px}
.controls{width:100%;border-collapse:collapse;font-size:14px}
.controls td{border-block:1px solid var(--rule);padding:8px 0}
.controls td:first-child{width:180px;color:var(--accent);font:500 13px Plex,monospace}
.controls+h2{margin-top:18px}
.gates .strip{height:300px;object-position:center 65%}
.passage{padding:16px 0;border-block:1px solid var(--rule);display:grid;grid-template-columns:repeat(3,1fr);margin:19px 0}
.passage section{padding-left:23px;border-left:1px solid var(--rule)}
.passage section:first-child{padding:0;border:0}
.passage h2{font-size:34px;margin-bottom:7px}
.passage p{font-size:13px}
.artifacts{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:18px;margin:19px 0 16px}
.artifacts img{width:100%;height:auto}
.artifacts h3{font-size:17px;margin:9px 0 3px;letter-spacing:-.025em}
.artifacts a{font:500 12px Plex,monospace}
.exhibit .cols{margin:0 0 12px}
.spread .strip{height:316px;margin-bottom:17px;margin-top:18px}
.spread h1{font-size:37px;margin:17px 0}
.spread h2{font-size:25px}
.spread .inline small{max-width:58%;text-align:right}
.spread .note-text{margin-top:7px;font-size:14.7px;line-height:1.4}
.spread .metrics{font-size:11.5px;margin-top:9px}
.spread .metrics a:first-of-type{margin-left:auto}
.moons h1{margin-block:12px}
.moons .strip{width:608px;height:342px;object-fit:contain;margin:11px auto 10px}
.lift-deck h1{margin-top:22px}
.lift-deck .strip{height:446px;margin:21px -45px}
.lift-deck .cols{align-items:center}
.lift-deck .cols img{width:100%;aspect-ratio:16/9}
.lift-deck .cols p{font-size:14.5px}
.lift-deck .rule{padding-top:17px;margin-top:18px}
.lift-deck .rule h3{margin-bottom:7px}
.lift-deck .rule p{font-size:14.5px}
.triptych section{display:grid;grid-template-columns:358px 1fr;gap:24px;align-items:center;border-bottom:1px solid var(--rule);padding:22px 0}
.triptych section img{width:100%;height:211px}
.triptych p{font-size:14.25px}
.triptych section h2{margin-bottom:7px}
.triptych .caption{margin-top:6px;font-size:13px;color:var(--ink)}
.triptych .shortcut{margin-top:14px}
.gallery h1{font-size:43px}
.gallery .lead{font-size:16px}
.views{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:24px;margin-top:22px}
.views section{display:flex;flex-direction:column;align-items:flex-start}
.views img{width:100%;aspect-ratio:16/9}
.views h2{font-size:25px;margin:12px 0 4px}
.views small{font-size:11px;letter-spacing:.62px}
.views p{font-size:14px;line-height:1.42;margin:7px 0 10px}
.views .shortcut{gap:20px;margin-top:auto}
.gallery .rule{font-size:14px;padding-top:15px;margin-top:21px}
.index{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:0 29px;margin:18px 0 28px}
.index a{height:51px;font:550 16.3px Space,sans-serif;gap:12px;letter-spacing:-.02em}
.index b{font-size:12px}
.key-page .cols{margin-top:18px}
.key-page .cols p{font-size:14.5px}
.key-page .shortcut{font-size:13px;margin-top:20px;padding-top:18px;border-top:1px solid var(--rule);justify-content:space-between}
.catalogue header{height:60px}
.catalogue .inline h1{font-size:25px;margin:15px 0 13px;letter-spacing:-.025em}
.catalogue .inline small{font-size:11px;letter-spacing:.2px}
.catalogue table{width:100%;table-layout:fixed;border-collapse:collapse}
.catalogue th{text-align:left;font:500 10.4px Plex,monospace;text-transform:uppercase;letter-spacing:.72px;color:var(--accent);border-bottom:1.5px solid var(--accent);height:26px}
.catalogue td{height:43px;border-bottom:1px solid #d5d4cb;padding:0 9px 0 0;font-size:12.4px;line-height:1.23}
.catalogue td a{color:var(--ink);text-decoration:none;font:610 14px/1.1 Space,sans-serif;letter-spacing:-.1px}
.catalogue td small{display:block;text-transform:none;letter-spacing:0;font:450 10.4px/1.2 Inter,sans-serif;color:#59606a;margin-top:1.5px}
.catalogue td img{width:34px;height:34px}
.catalogue td:last-child,.catalogue th:last-child{text-align:right;padding-right:0}
.catalogue td:last-child a{color:var(--accent);font:500 11.6px Plex,monospace;text-decoration:underline}
.catalogue td:nth-child(5){font:500 11.3px Plex,monospace;color:#555451}
.catalogue .legend{font-size:12px;line-height:1.52;margin-top:13px}
.reading{display:grid;gap:0;margin:13px 0 23px}
.reading a{min-height:35px;font-size:13.4px;gap:15px}
.reading a:first-child{border-top:1px solid var(--rule)}
.reading b{font-size:14px}
`

const pages=[]
const brand=`<div class="brand">${mark} Perilune</div>`
const add=(cls,section,content)=>{
 const n=pages.length+1
 const footer=`<footer>${link('#p1','Field guide')}<span>${link('#p9','World directory')}</span>${link(directory,'Site atlas')}<span>${num(n)} / ${num(final)}</span></footer>`
 pages.push(`<article class="${cls}" id="p${n}"><header>${brand}<span>${section}</span></header><main>${content}</main>${footer}</article>`)
}
const nav=(n,title)=>`<a href="#p${n}"><span>${num(n)}</span>${title}<b>→</b></a>`
const shot=id=>image(id,world(id).site+' on '+world(id).name,'strip')
const hero=(id,title,copy)=>`<div class="hero-row">${image(id==='arrakis'?'orb-night':'orb-'+id)}<div><h2>${title}</h2><p>${copy}</p></div></div>`
const dossier=(id,note)=>{
 const w=world(id)
 return `<section>${shot(id)}<div class="inline"><h2>${esc(w.name)}</h2><small>${esc(w.site)}</small></div>
  <p class="note-text">${note}</p>
  <div class="metrics">${w.gravity.toFixed(2)} g <span>${Math.round(w.temperature-273.15)} °C</span><span>${(w.pressure/100000).toFixed(2)} bar</span>${link(flight(id),'Fly approach')} ${link(flight(id,false),'Orbit')}</div></section>`
}
add('dark cover','Fictional atlas &nbsp; / &nbsp; Field guide',`
 <h1>Worlds of Dune</h1>
 <p class="lead">Pilot an ornithopter over Arrakeen, cross the sea to Castle Caladan or land a courier beneath the mountain vents of Ix.</p>
 ${shot('arrakis')}
 <div class="inline"><span>Arrakis &nbsp; / &nbsp; Arrakeen · Shield Wall</span><span>${link(district('shield'),'Fly this approach')}</span></div>
 <nav>${nav(2,'First landing')+nav(3,'Ships & controls')+nav(4,'Heighliners & charts')+nav(5,'Artifact collection')+nav(6,'Homeworlds & capitals')+nav(8,'Schools & workshops')+nav(9,'All 240 destinations')+nav(localFlights,'Arrakis & Enfeil')+nav(firstGallery,'Twelve guided flybys')+nav(moons,'The moons of Arrakis')+nav(underground,'Beneath Ix')+nav(roam,'Free roam')+nav(wormPage,'Wormsign')+nav(final,'Sources & scope')}</nav>
 <div class="launch">${link(collection,'Choose one of '+journeys.length+' journeys')}${link(film,'Watch the flight film · 0:32')}</div>`)
add('','01 &nbsp; / &nbsp; First landing',`
 <h1>Into the mountains of Ix</h1>
 <p class="lead">${link(flight('ix'),'Begin in the Ixian courier')}. The ship waits above the valley, 4.64 km from the pad at Vernii. The steam plumes mark the workshops below the rock.</p>
 ${shot('ix')}
 <div class="steps">
 <span>01</span><div><h3>Locate the landing pad</h3><p>Look below the doors for a pale disk on the grass. <strong>To pad</strong> shows horizontal distance. <strong>Radar altitude</strong> shows terrain clearance. Tap the camera or press C for Chase, cockpit, side and Horizon views. Drag to look around or try a ${link(flyby('ix'),'guided flyby')}.</p></div>
 <span>02</span><div><h3>Follow the descent</h3><p>Select <strong>Auto land</strong> or press <strong>.</strong> (period). Guidance turns toward the pad, brakes inside 950 m and settles over the last 100 m. Choose <strong>Take control</strong> to stop and hover. Press period again to resume the approach.</p></div>
 <span>03</span><div><h3>Inspect the micrometer</h3><p>At touchdown, select <strong>Inspect artefact</strong>. Close the viewer and choose <strong>Descend to Vernii</strong> for ${link('#p'+underground,'the underground city')}. At the surface, <strong>Lift off</strong> raises the ship above the pad. <strong>Orbit</strong> starts a powered launch.</p></div>
 </div>
 <aside><p><strong>Find another port.</strong> In <strong>Atlas</strong> or <strong>Start a flight</strong>, choose <strong>Start a journey →</strong> ${link(collection,'Landing sites')}. Search for a world. Choose <strong>Fly</strong> to approach, or its name to set your ship and light.</p>
 <p><strong>Powered descent.</strong> ${link(flight('ix',false),'Start in orbit above Ix')} and select <strong>Autopilot → Land</strong>. All three Imperial craft can fly this maneuver. See ${link('#p'+roam,'Free roam')} to continue a flight.</p></aside>`)

const shipNotes=['Four wing pairs beat at 12–17 Hz under load. Check the cockpit display.','Medium turns. Bank gently to see the vents at Vernii.','Slow turns with a wide hull. Straighten out early.']
add('','02 &nbsp; / &nbsp; Ships & controls',`
 <h1>Take the controls</h1>
 <p class="lead">Try the same approach on Ix in three ships. Each link starts a new flight. Sizes show length and width.</p>
 <div class="ships">${ships.map((id,i)=>{
  const ship=vehicles[id]
  return `<div>${image(id,ship.name)}${link(flight('ix',true,id),ship.name)}<small>${ship.length} m × ${ship.beam} m</small><p>${shipNotes[i]}</p></div>`
 }).join('')}</div>
 <h2>Manual approach</h2>
 <svg class="glide" viewBox="0 0 704 168" role="img" aria-label="Descent from 1.78 km above pad level at a range of 4.64 km. Guidance starts braking at 950 m and settles at 100 m. Diagram is schematic.">
 <rect width="704" height="168" fill="#131b24"/>
 <path d="M37 121 H669 M37 35 V121 M521 99 V121 M632 117 V121" stroke="#9eafbf" stroke-dasharray="3 4"/>
 <path d="M37 35 L521 99 Q584 109 632 117 L658 121" fill="none" stroke="#ffc379" stroke-width="2.3"/>
 <path d="M521 99 V64 H510 M632 117 V80 H620" fill="none" stroke="#667b8d"/>
 <path d="M25 121 H671" stroke="#587187"/>
 <path d="M641 121 H671" stroke="#eee9dd" stroke-width="4"/>
 <g fill="#ffc379"><circle cx="37" cy="35" r="4"/><circle cx="521" cy="99" r="4"/><circle cx="632" cy="117" r="4"/></g>
 <text x="54" y="28" class="call">1.78 km above pad</text>
 <text x="487" y="32" fill="#b9c1cb">PROFILE / SCHEMATIC</text>
 <text x="505" y="68" text-anchor="end" class="call">Brake</text>
 <text x="615" y="84" text-anchor="end" class="call">Settle</text>
 <text x="28" y="148">4.64 km</text><text x="521" y="148" text-anchor="middle">950 m</text>
 <text x="630" y="148" text-anchor="end">100 m</text><text x="672" y="148" text-anchor="end">Pad</text></svg>
 <table class="controls"><tbody>
 <tr><td>Space / Thrust</td><td>Fly forward. Release to slow down or choose <strong>Hover</strong> to brake.</td></tr>
 <tr><td>A D &nbsp; / &nbsp; W S</td><td>Turn left or right, descend or climb. On touch, drag the stick.</td></tr>
 <tr><td>J L &nbsp; / &nbsp; I K</td><td>Slide sideways or make a vertical correction.</td></tr>
 <tr><td>Period (.)</td><td>Start automatic landing, take control or lift off after touchdown.</td></tr>
 <tr><td>Free flight</td><td>Disengage the suspensors. Gravity acts immediately.</td></tr>
 </tbody></table>
 <aside class="note"><strong>Final meters.</strong> Hover over the center of the pad. Hold <strong>W</strong> to descend and let the suspensors limit the sink rate. Both vertical and horizontal speeds must be below 4 m/s at contact. Away from the pad, try ${link('#p'+roam,'Land here')} over clear ground. Hovering uses propellant.</aside>`)

add('dark gates','03 &nbsp; / &nbsp; Interstellar navigation',`
 <h1>Through the Heighliner</h1>
 <p class="lead">${link(journey('crossing'),'Ride a Spice lighter from Caladan to Arrakis')}. In ${link(url({mission:'passage'}),'High passage')}, fly a Kite between the convoys and land at the Shield Wall. A jump ends this mission.</p>
 ${image('heighliners','A Spice lighter in the Heighliner with traffic and Arrakis ahead','strip')}
 <div class="passage">
 <section><h2>${ports.length} gates</h2><p>${solarPorts.length} Solar planets · ${sorted.length} Dune worlds</p></section>
 <section><h2>24 km</h2><p>Entrance to exit</p></section>
 <section><h2>8.5 km</h2><p>Clear interior diameter</p></section>
 </div>
 <div class="cols"><div><h3>Approach a moving gate</h3>
 <p>In Earth orbit, open ${link(localPlan,'Autopilot → Earth Heighliner')}. Pick Arrakis under <strong>Through to</strong>. Try <strong>From orbit</strong> for engine power, <strong>Warp</strong> on an equipped ship or <strong>Jump approach</strong> for a shortcut.</p>
 <p>All stop 10 km before the entrance. Press period for guidance or hold <strong>Thrust</strong> and steer with W A S D. Press X to stop.</p></div>
 <div><h3>Set both ends of a route</h3>
 <p>Press comma for ${link(url({heighliner:'routes'}),'Heighliners')}. Pick two worlds. <strong>Rendezvous</strong> opens the plan. <strong>Link gate</strong> pairs gates without moving your ship.</p>
 <p><strong>Start at gate</strong> puts you at the hold. <strong>Fly through</strong> starts there and guides the crossing. Both can start a new flight.</p></div></div>
 <div class="rule">${hero('arrakis','Gate orders','Say or type “Target the Ix gate”, then “Approach the gate”. At the hold, say “Fly through”. For a whole trip, say “Use the Heighliner to get to Arrakis then land”.')}</div>
 <div class="shortcut rule">${link(caladanPlan,'Caladan to Arrakis plan')} ${link(ioPlan,'Moon to Io')} ${link(throughPlan,'Io to Moon')} ${link(home+'pilot-guide.pdf#page=29','Pilot guide · page 29')} ${link(home+'heighliners-chart.pdf','Flight chart')}</div>`)
add('dark exhibit','04 &nbsp; / &nbsp; Field collection',`
 <h1>Objects left behind</h1>
 <p class="lead">Each world has a different find. Touchdown on a marked pad adds it to your collection. Select a world below to fly to the matching pad.</p>
 <div class="artifacts">${finds.map(id=>{
  const w=world(id)
  return `<div>${image('artifact-'+id,w.artifact)}<h3>${esc(w.artifact)}</h3>${link(flight(id),w.name+' →')}</div>`
 }).join('')}</div>
 <div class="cols rule"><div><h3>Study a find</h3>
 <p>Choose <strong>Inspect artefact</strong> after landing. Drag to turn it, scroll or pinch to zoom and use the reset button to restore the pose. Try turning over the Harkonnen cargo stamp to see the die underneath.</p></div>
 <div><h3>Reopen your collection</h3>
 <p>${link(directory,'Open the collection')} and tap the counter or filter by <strong>Recovered</strong>. Select a site, then its object. Progress is kept in local browser storage when available. Clearing site data removes it.</p></div></div>
 <p class="caption"><strong>Explore on foot.</strong> Select <strong>Airlock → Cycle airlock → Step outside</strong>. In <strong>Destinations</strong>, choose the find and <strong>Walk to site</strong>. In ${link(url({mission:'thumper'}),'Rhythm in the sand')}, select <strong>Start thumper</strong>, then <strong>Watch the sands</strong> to ${link('#p'+wormPage,'see the worm')}. Drive a rover on land. Over water or clouds, stay on deck. Follow ${link('#p'+roam,'Boarding lift')} home.</p>`)
add('spread','05 &nbsp; / &nbsp; Coast and foundry',`
 <h1>Two homeworlds</h1>
 ${dossier('caladan',link(journey('coast'),'Follow a Spice lighter')+' over the breaking waves below Castle Caladan. Cross the bay to the headland for a case of pundi rice seeds. The atlas also recognizes Dan.')}
 ${dossier('giedi',link(journey('harko'),'Take the controls above Harko')+' as black fireworks open above the arena. Keep the stands on your right. Follow the lights to the slag terrace for the Harkonnen cargo stamp.')}`)
add('spread','06 &nbsp; / &nbsp; Imperial capitals',`
 <h1>From parade ground to palace</h1>
 ${dossier('salusa','At Zimia the first glimpse of the parade ground comes through drifting mist. Hold the lighter above the markers and let the field come into view. A Sardaukar rain clasp awaits.')}
 ${dossier('kaitain','The western gardens frame a broad approach to the palace. Leave a little height to see the symmetry of the grounds before you descend for the Landsraad audience token.')}`)
add('triptych','07 &nbsp; / &nbsp; Schools and workshops',`
 <h1>Three kinds of precision</h1>
 <p class="lead">Trace a line through the archives of the Tleilaxu, the miniature workshops of Richese and the basalt domes of the Sisterhood’s school.</p>
 ${[
 ['tleilax','At Bandalong, tall pale towers gather around the central arch. Set down outside the gate and examine the marks in its register.'],
 ['richese','A giant set of rings rises over the rooftops. At the precision works, look for a measuring device small enough to fit in a pocket.'],
 ['wallach','A courier hovers above the steps of the Mother School. Land between the blue pools to recover a pitch gauge used in voice training.']
 ].map(([id,text])=>`<section>${image(id,world(id).site)}<div><h2>${world(id).name}</h2><small>${world(id).site}</small><p class="caption">${text}</p>
  <div class="shortcut">${link(flight(id),'Fly approach')} ${link(flight(id,false),'Orbit')}</div></div></section>`).join('')}
 <p class="caption">Search the atlas for <strong>Thulax</strong> to reach Tleilax, or <strong>Wallach Nine</strong> to reach Wallach IX. Alternate names lead to the same site and collection record.</p>`)

const range=rows=>esc(rows[0].name)+' – '+esc(rows.at(-1).name)
const numberOf=id=>sorted.findIndex(w=>w.id===id)+1
const codes={original:'N',expanded:'E',screen:'A',reference:'C'}
const groupCount=key=>sorted.filter(w=>w.source===key).length
add('key-page','08 &nbsp; / &nbsp; Directory key',`
 <h1>Find a landing site</h1>
 <p class="lead">Search this PDF for a world, alias, port or artifact. Choose a world’s name to start its approach, or <strong>Orbit</strong> to begin above it. Use the ranges below to jump to a page.</p>
 <div class="index">${chunks.map((rows,i)=>`<a href="#p${i+firstIndex}"><span>${num(i+firstIndex)}</span>${range(rows)} <b>→</b></a>`).join('')}</div>
 <h2>Reading the directory</h2>
 <div class="cols"><div><h3>One local origin</h3><p>The local prime meridian passes through each world’s main pad at 0° latitude, 0° longitude. On Arrakis the origin is the Shield Wall pad. See ${link('#p'+localFlights,'the other two approaches')}.</p>
 <p>The <strong>g</strong> column compares local gravity with Earth’s. On ${link(flight('ven'),'Ven')}, set down on a cloud platform at the model’s reference pressure of ${(world('ven').pressure/100000).toFixed(2)} bar.</p></div>
 <div><h3>Where the names come from</h3>
 <p>${Object.entries(codes).map(([source,code])=>`<strong>${code}</strong> &nbsp; ${collectionLabel(sorted.find(w=>w.source===source))} · ${groupCount(source)}`).join('<br>')}</p>
 <p>Companions include disputed names and reconstructions. The categories describe the names. The locations, numbers and objects are game interpretations. ${link('#p'+final,'See sources and scope')}.</p></div></div>
 <div class="rule">${hero('ix','Try an alias','Xuttuh shares an entry with Ix. Open '+link('#p'+(Math.floor((numberOf('ix')-1)/20)+firstIndex),'the directory')+' or '+link(atlas('ix'),'choose a landing site')+'.')}</div>
 <p class="caption">Preview ${journeys.length} journeys in <strong>Beyond → Voyages</strong> or open <strong>Expedition</strong> for the ${link(home+'pilot-guide.pdf#page=10','13 guided missions')}.</p>
 <div class="shortcut"><strong>Arrakis · Horizon camera</strong>${Object.entries(lighting).map(([key,title])=>link(url({imperium:'arrakis',descent:1,camera:'horizon',light:key,vehicle:'ornithopter'}),title)).join('')}</div>`)

for(const [i,rows] of chunks.entries()){
 const first=numberOf(rows[0].id),last=numberOf(rows.at(-1).id)
 add('catalogue','World directory &nbsp; / &nbsp; '+num(first,3)+' – '+num(last,3),`
  <div class="inline"><h1>${range(rows)}</h1><small>Main pad center &nbsp; 0° lat · 0° lon</small></div>
  <table><colgroup><col style="width:39px"><col style="width:188px"><col style="width:194px"><col style="width:189px"><col style="width:41px"><col style="width:53px"></colgroup>
  <thead><tr><th></th><th>World / approach</th><th>Landing site</th><th>Artifact</th><th>g</th><th>Flight</th></tr></thead>
  <tbody>${rows.map(w=>{
   const host=imperialHosts[imperialOrbits[w.id].host].name
   const label=w.aliases.length?w.aliases.join(' · '):w.parent?'Moon of '+world(w.parent).name:w.gasGiant?'Cloud platform':w.star&&host!==w.name?host:w.biome[0].toUpperCase()+w.biome.slice(1)
   return `<tr><td>${image('orb-'+w.id)}</td><td>${link(flight(w.id),w.name)}<small>${esc(label)}</small></td>
   <td>${esc(w.site)}<small>${codes[w.source]} · ${esc(vehicles[defaultDuneShip(w.id)].name)}</small></td>
   <td>${esc(w.artifact)}</td><td>${w.gravity.toFixed(2)}</td><td>${link(flight(w.id,false),'Orbit')}</td></tr>`
  }).join('')}</tbody></table>
  <p class="legend">${link('#p9','Directory key')} &nbsp; N · Original novels &nbsp; E · Expanded fiction &nbsp; A · Adaptation only &nbsp; C · Companions<br>
  Choose a world to fly its approach. <strong>Orbit</strong> starts in space. Each link opens a new flight.</p>`)
}
const [shield,palace,ruins]=districts
const distance=site=>Math.abs(site.x-shield.x)/1000
assert.equal(distance(palace),distance(ruins))
add('triptych','09 &nbsp; / &nbsp; Arrakis and Enfeil',`
 <h1>From windtraps to open water</h1>
 <p class="lead">Choose any of three Arrakis sites in the atlas. In local flight or after touchdown, select <strong>Fly to</strong> to cross the basin. All three pads share one Fremen thumper.</p>
 ${[
  [palace.id,palace.label,'Arrakis · Imperial Basin',link(journey('palace'),'Watch a guided flyby at sunset')+'. Follow the palms to the palace. Open pools display the court’s wealth on a world of scarce water.',district(palace.id)],
  [ruins.id,ruins.label,'Arrakis · Windtrap field','Low sunlight reveals the buried courts between the rock walls. Try the flight from the Shield Wall when the windtraps cast long shadows.',district(ruins.id)],
  ['enfeil',world('enfeil').name,world('enfeil').site,'Cross the rain coast and look back at the open sea. Some Fremen came here as soldiers and saw an ocean for the first time. Land to inspect a salt-stiffened desert boot.',flight('enfeil')]
 ].map(([id,title,site,note,route])=>`<section>${image(id,title+' · '+site)}<div><h2>${title}</h2><small>${site}</small><p class="caption">${note}</p>
  <div class="shortcut">${link(route,'Fly approach')} ${id==='enfeil'?link(flight(id,false),'Orbit'):link(route+'&light=sunset','Sunset')}</div></div></section>`).join('')}
 <p class="caption">New Arrakeen and the Fremen ruins lie on opposite sides of the ${link(district(shield.id),'Arrakeen · Shield Wall pad')}, each ${distance(palace)} km away. The basin brings different eras together in one local chart.</p>
 <p class="caption">Try ${link(journey('sandstorm'),'Into the sandstorm')} or choose <strong>Sandstorm</strong> in the sun menu. Use <strong>Auto land</strong> if blowing sand hides the pad.</p>`)
for(const [i,page] of galleries.entries()){
 add('gallery'+(i===1?'':' dark'),num(i+10)+' &nbsp; / &nbsp; '+page.label,`
  <h1>${page.title}</h1>
  <p class="lead">${page.lead}</p>
  <div class="views">${page.rows.map(([id,note])=>{
   const w=world(id)
   return `<section>${image(id,w.site+' on '+w.name)}<h2>${esc(w.name)}</h2><small>${esc(w.site)}</small><p>${esc(note)}</p>
   <div class="shortcut">${link(flight(id),'Fly approach')} ${link(flyby(id),'Guided flyby')}</div></section>`
  }).join('')}</div>
  <p class="rule">${page.tip}</p>`)
}
add('dark spread moons','13 &nbsp; / &nbsp; The moons of Arrakis',`
 <h1>Two views of the desert world</h1>
 ${dossier('arvon','Search for <strong>Second Moon</strong> to find Arvon. From Arrakis its markings suggest a desert mouse. On the way down, look for the crane on the rim of Mouse Trail basin.')}
 ${dossier('krelln','Search for <strong>First Moon</strong> to find Krelln. Five valleys fan out like fingers. Land below the giant ring, then look back toward Arrakis from the larger of its two moons.')}`)
add('dark lift-deck','14 &nbsp; / &nbsp; Beneath Ix',`
 <h1>The machine works of Vernii</h1>
 <p class="lead">${link(journey('vernii'),'Start aboard the freight lift')} or land at the ${link(flight('ix'),'Vent field')} on Ix and choose <strong>Descend to Vernii</strong>. The deck carries your ship ${shaftDepth} meters below the surface.</p>
 ${image('vernii','A glowing circular workshop among the suspended buildings of Vernii','strip')}
 <div class="cols">${image('vernii-lift','An Ixian courier on the freight lift as it enters the shaft')}
 <div><h3>Ride down with the ship</h3>
 <p>In the ${link(atlas('ix'),'Ix atlas')}, choose <strong>Vernii lift →</strong> ${link(vernii(false),'Ride lift')}. Drag to look around on the ${Math.round(liftDuration)}-second descent.</p>
 <p>Once the deck stops, choose <strong>Airlock → Cycle airlock → Step outside</strong>. You can also ${link(vernii(true),'start at the lower stop')}.</p></div></div>
 <div class="rule"><h3>Walk the rim</h3>
 <p>Open <strong>Destinations</strong>, choose <strong>Vernii viewfinder</strong> and select <strong>Walk to site</strong>. At the tripod, choose <strong>View machine works</strong>. Visit the bronze <strong>Lift depth console</strong> or drive the rover inside the rail.</p>
 <p>Follow <strong>Boarding lift</strong> back to the ship. Select <strong>Return to surface</strong> before launching. Track the round trip in ${link(url({mission:'vernii'}),'Vernii freight run')}.</p></div>`)
add('','15 &nbsp; / &nbsp; Free roam',`
 <h1>Beyond the landing pad</h1>
 <p class="lead">Tap your location or press <strong>Home</strong> in flight to open <strong>Free roam</strong>. Pin the next world or gate. Check fuel and remaining Δv. The Perilune logo opens the new flight menu.</p>
 ${image('ruins','Fremen ruins and the windtrap field on Arrakis','strip')}
 <div class="steps">
 <span>01</span><div><h3>Choose a landing spot</h3><p>Fly a Kite, lighter or courier out over open ground. Slow down and use <strong>Land here</strong> on a dry, level stretch clear of buildings. If the approach stalls, hover and check the warning. On Arrakis and Qelso, ${link('#p'+wormPage,'noise attracts worms')}. Ven has a platform above the clouds.</p></div>
 <span>02</span><div><h3>Leave a marker</h3><p>Choose <strong>Airlock → Cycle airlock → Step outside</strong>. Walk or use <strong>Deploy → Survey rover</strong>. Select <strong>Destinations → Mark position</strong> to save one spot per world on open terrain. Use <strong>My marker</strong> to find it again after changing vehicles or landing elsewhere.</p></div>
 <span>03</span><div><h3>Return to the ship</h3><p>Follow <strong>Boarding lift</strong>. Select <strong>Exit vehicle</strong> and board on foot. If stuck, use <strong>Flight → Recover and return</strong>. Lift off and choose <strong>Auto land</strong> or <strong>To pad</strong> to return to the marked pad for artefacts and <strong>Service at pad</strong>.</p></div>
 </div>
 <aside class="note"><strong>Plan the next leg.</strong> In <strong>Autopilot</strong>, select a world and choose Conventional, Warp, Jump or Heighliner. Try “Jump to Ix” or “Approach the Caladan gate”. In a serviced orbit, select <strong>Free roam → Change ship</strong> to board a fully fueled Kite, courier or lighter and keep your progress. See the pilot guide for ${link(home+'pilot-guide.pdf#page=32','fuel service, saving a stop and Starbase')} or ${link(home+'pilot-guide.pdf#page=33','changing ships in orbit')}.</aside>`)
add('dark lift-deck','16 &nbsp; / &nbsp; Sandworms',`
 <h1>Wormsign</h1>
 <p class="lead">${link(journey('wormsign'),'Start in a parked Kite on Arrakis')}. The worm rises, dives and heads for your ship. You have ${escapeLimit} seconds to select <strong>Lift off</strong> and escape.</p>
 ${image('wormsign','A Kite falls into the open mouth of a sandworm on Arrakis','strip')}
 <div class="cols">${image('wormsign-approach','A worm rises behind a Kite parked on Arrakis')}
 <div><h3>Call a worm in free roam</h3>
 <p>Fly over open sand on ${link(flight('arrakis'),'Arrakis')} or ${link(flight('qelso'),'Qelso')}, more than 210 m from the nearest pad. Choose <strong>Land here</strong>, then <strong>Make noise</strong>. A hard landing can also draw a worm.</p>
 <p>If swallowed, wait for the ${huntDuration}-second scene to finish. Choose <strong>Return to a quiet landing</strong> or <strong>Replay the encounter</strong>.</p></div></div>
 <div class="rule"><h3>Out on foot</h3>
 <p>On open sand, steps and wheels within 120 m of your ship can draw a worm. Pause to let <strong>Vibration</strong> fall. If your suit returns you to the controls, lift off immediately.</p>
 <p>On a safe Arrakis pad, walk to the ${link(url({mission:'thumper'}),'Fremen thumper')}. Press <strong>T</strong> to start it and <strong>T</strong> again to watch. The worm rises around 15 s. Repeat after 24 s. Reduced motion gives a still view.</p></div>`)
add('','17 &nbsp; / &nbsp; Reference',`
 <h1>Sources and scope</h1>
 <p class="lead">Perilune brings together ${sorted.length} destinations from different eras of Dune across ${Object.keys(imperialSystems).length} fictional systems.</p>
 <p>Frank Herbert’s novels, the expanded fiction of Brian Herbert and Kevin J. Anderson, companion works and adaptations sometimes disagree on names. These references informed the atlas.</p>
 <div class="reading">${imperiumSources.map(({title,url},i)=>`<a href="${esc(url)}"><span>${num(i+1)}</span>${esc(title)}<b>→</b></a>`).join('')}</div>
 <h3>What the simulation adds</h3>
 <p class="caption">Stellar positions, orbits, climates, local coordinates, spacecraft performance, landing sites and finds are illustrative. Perilune supplies its own architecture, craft and collectible designs. The landscapes here are WebGPU captures from the simulator. The artifact portraits use the interactive 3D collection.</p>
 <p class="caption">Dune and its associated names belong to their respective rights holders. This is an independent flight guide for the fictional Perilune expansion.</p>`)

assert.equal(pages.length,final)
const html=`<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Perilune · Worlds of Dune · Field guide</title><style>${css}</style></head><body>${pages.join('')}</body></html>`
const browser=await chromium.launch({executablePath,args:['--disable-gpu','--no-sandbox']})
try{
 const page=await browser.newPage({viewport:{width:794,height:1122}})
 page.setDefaultTimeout(90000)
 await page.emulateMedia({media:'print'})
 await page.setContent(html)
 await page.evaluate(async()=>{
  await Promise.all([...document.images].map(img=>img.decode()))
  await document.fonts.ready
 })
 for(const number of [1,2,3,4,5,6,9,localFlights,underground,roam,wormPage,final]){
  await page.locator('#p'+number).screenshot({path:temp+'/page-'+number+'.png'})
 }
 const result=await page.evaluate(()=>{
  const issues=[],gaps=[],links=new Set()
  for(const a of document.querySelectorAll('a')){
   const href=a.getAttribute('href')
   if(href.startsWith('#')){
    if(!document.getElementById(href.slice(1)))issues.push('missing '+href)
   }else links.add(href)
  }
  for(const sheet of document.querySelectorAll('article')){
   const gap=Math.round(sheet.querySelector('footer').getBoundingClientRect().top-sheet.querySelector('main').getBoundingClientRect().bottom)
   gaps.push(gap)
   if(gap<8||sheet.scrollWidth>sheet.clientWidth+1)issues.push(sheet.id+' gap '+gap+'px')
   for(const node of sheet.querySelectorAll('p,h1,h2,h3,td,th,nav a,.index a,.reading a,.inline,.metrics')){
    if(node.scrollWidth>node.clientWidth+1)issues.push(sheet.id+' overflow '+node.textContent.slice(0,65))
   }
  }
  return {issues,gaps,links:[...links]}
 })
 console.log('Footer clearance by page',result.gaps.join(', '))
 for(const w of sorted)for(const landing of [true,false])assert.ok(result.links.includes(flight(w.id,landing)),w.id)
 for(const d of districts)assert.ok(result.links.includes(district(d.id)),d.id)
 for(const gallery of galleries)for(const [id] of gallery.rows)assert.ok(result.links.includes(flyby(id)),id)
 assert.ok(result.links.includes(film))
 for(const j of journeys)assert.ok(result.links.includes(journey(j.id)),j.id)
 for(const target of [collection,caladanPlan,localPlan,throughPlan,ioPlan,url({mission:'vernii'}),url({mission:'thumper'}),url({mission:'passage'})])assert.ok(result.links.includes(target),target)
 for(const city of [true,false])assert.ok(result.links.includes(vernii(city)))
 const pdf=publicationPdf(await page.pdf({printBackground:true,preferCSSPageSize:true,tagged:true,outline:true}))
 await writeFile(temp+'/proof.pdf',pdf)
 const raw=pdf.toString('latin1')
 const count=(raw.match(/\/Type \/Page\b/g)||[]).length
 assert.equal(count,pages.length)
 assert.deepEqual(result.issues,[])
 for(const target of result.links)assert.ok(raw.includes('/URI ('+target+')'),'Missing PDF link '+target)
 if(!proof)await writeFile(out,pdf)
 await chmod(out,0o644)
 console.log('Verified',out,count,'pages',pdf.length,'bytes',result.links.length,'unique external links')
}finally{await browser.close()}
if(process.argv.includes('--pilot'))execFileSync(process.execPath,['scripts/guide.mjs','--quick',...proof?[]:['--publish']],{stdio:'inherit'})
