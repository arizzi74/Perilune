// Generate a portable, inspectable summary from the browser audits.
// Usage: node scripts/hull-report.mjs [fleet] [launch] [cockpits] [walkable interiors]
import {chromium} from 'playwright'
import {existsSync} from 'node:fs'
import {mkdir,readdir,readFile,writeFile} from 'node:fs/promises'
import {join} from 'node:path'
import assert from 'node:assert/strict'
import {tsImport} from 'tsx/esm/api'

const {vehicles,vehicleIds}=await tsImport('../src/sim/vehicles.ts',import.meta.url)
const [bay='checks/hulls',lift='checks/launch-hulls',chairs='checks/cabins',rooms='checks/interiors']=process.argv.slice(2)
const output='checks/Perilune-hull-audit'
await mkdir('checks',{recursive:true})
const base='https://arizzi74.github.io/perilune/play/'
const read=async (folder,group)=>{
 const rows=[]
 for(const file of (await readdir(folder)).sort()){
  const m=/^([a-z0-9]+)-([a-z-]+)\.json$/.exec(file)
  if(!m)continue
  const {triangles,coincident,visible,contrasting,buried,contacts,expectedContacts}=JSON.parse(await readFile(join(folder,file),'utf8'))
  assert.ok(triangles>0&&coincident===visible+buried&&visible>=contrasting,file)
  if(m[1]==='choir'||/^(rescue-|joined|lander-release|servicing)/.test(m[2])){
   assert.ok(Array.isArray(expectedContacts),'Rerun assembly contact checks for '+file)
   assert.deepEqual(contacts,expectedContacts,file)
  }
  rows.push({group:group||'Launch '+m[1],id:m[1],state:m[2],triangles,coincident,visible,contrasting,buried})
 }
 return rows
}
const poses=await read(bay,'Hull'),launch=await read(lift)
const formation=r=>r.id==='choir'||['rescue-single','rescue-dual','joined','lander-release'].includes(r.state)
const fleet=poses.filter(r=>!formation(r))
const formations=poses.filter(formation).map(r=>({...r,group:'Formation'}))
const choir=formations.filter(r=>r.id==='choir')
const mated=formations.filter(r=>r.id!=='choir')
assert.deepEqual(choir.map(r=>r.state).sort(),['approach','berthing','docked'])
assert.deepEqual(mated.filter(r=>r.state.startsWith('rescue-')).map(r=>r.id).sort(),vehicleIds.slice().sort())
assert.deepEqual(mated.filter(r=>r.state==='lander-release').map(r=>r.id).sort(),['aurora','galactica'])
assert.deepEqual(mated.filter(r=>r.state==='joined').map(r=>r.id),['apollo'])
assert.deepEqual(fleet.filter(r=>r.state==='servicing').map(r=>r.id).sort(),vehicleIds.slice().sort())
assert.deepEqual(fleet.filter(r=>r.state==='servicing-ascent').map(r=>r.id),['eagle'])
for(const state of ['drogues','jovian','inflating-collar','flotation']){
 assert.ok(fleet.some(r=>r.id==='pl01'&&r.state===state),'Missing recovery hardware '+state)
}
const cabins=await read(chairs,'Cockpit'),interiors=await read(rooms,'Interior')
const ships=[...fleet,...cabins,...interiors,...mated],all=[...ships,...launch,...choir]
assert.ok(interiors.length,'Include the walkable rooms')
assert.equal(cabins.length,vehicleIds.length*2)
assert.ok(ships.every(x=>vehicleIds.includes(x.id)))
const sum=(list,key)=>list.reduce((a,r)=>a+r[key],0)
const fmt=n=>n.toLocaleString('en-US')
assert.deepEqual([...new Set(fleet.map(r=>r.id))].sort(),vehicleIds.slice().sort())
assert.equal(launch.length,10,'Include all five staging phases at both detail settings')
const csv=['Group,Vehicle,Configuration,Triangles,Coplanar pairs,Internal pairs,Exposed pairs,Contrasting pairs']
for(const row of all){
 const name=row.id==='choir'?'Choir flotilla':vehicles[row.id]?.name
 csv.push([row.group,name||'Starship and Super Heavy',row.state,row.triangles,row.coincident,row.buried,row.visible,row.contrasting].join(','))
}
await writeFile(output+'.csv',csv.join('\r\n')+'\r\n')
const descriptions={
 pl01:'Gear, shield, parachutes and floats',
 starship:'Legs in motion and flap deflection',
 shuttle:'Doors closed and cargo bay open',
 dragon:'Port cover stowed and open',
 asterion:'Field rings, trim and translation',
 enterprise:'Impulse, warp and nacelles',
 lyra:'Field sail deployment and transit',
 aurora:'Coil motion and radiator assemblies',
 eagle:'Landing gear and ascent stage',
 galactica:'Pods, armor and main engines',
 nuclear:'Radiator braces and docking hardware',
 modular:'Docking and engine assemblies',
 apollo:'Service module and Eagle connection',
 soyuz:'Docking and solar arrays',
 ornithopter:'Wing sweep, hinges and landing legs',
 ixian:'Field rings, keel and folding gear',
 lighter:'Cargo hull, skids and thrusters'
}
assert.deepEqual(Object.keys(descriptions).sort(),[...vehicleIds].sort(),'Missing spacecraft inspection summary')
const groups=[]
for(const id of vehicleIds){
 const rows=ships.filter(r=>r.id===id)
 assert.deepEqual(rows.filter(r=>r.group==='Cockpit').map(r=>r.state).sort(),['landscape','portrait'])
 assert.ok(rows.some(r=>r.state==='stowed')&&rows.some(r=>r.state==='burn'))
 const icon=(await readFile('public/vehicles/'+id+'.webp')).toString('base64')
 const collisions=sum(rows,'coincident')
 groups.push(`<tr>
  <td><a href="${base}?vehicle=${id}&amp;hangar=1"><img src="data:image/webp;base64,${icon}"><strong>${vehicles[id].name}</strong></a></td>
  <td>${descriptions[id]}</td><td>${rows.length}</td><td>${fmt(sum(rows,'triangles'))}</td><td class="${collisions?'warning':''}">${fmt(collisions)}</td>
 </tr>`)
}
const date=new Date().toLocaleDateString('en-GB',{timeZone:'UTC',day:'numeric',month:'long',year:'numeric'})
const inter=(await readFile('node_modules/@fontsource-variable/inter/files/inter-latin-wght-normal.woff2')).toString('base64')
const space=(await readFile('node_modules/@fontsource-variable/space-grotesk/files/space-grotesk-latin-wght-normal.woff2')).toString('base64')
const mark=(await readFile('public/mark.svg')).toString('base64')
const html=`<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Perilune · Fleet geometry audit</title><style>
@page{size:A4;margin:0}
@font-face{font-family:Inter;src:url(data:font/woff2;base64,${inter})}
@font-face{font-family:Space;src:url(data:font/woff2;base64,${space})}
*{box-sizing:border-box;font-variant-numeric:tabular-nums}
body{margin:0;color:#d9e8ef;background:#07131e;font:400 12.1px/1.44 Inter,sans-serif;print-color-adjust:exact;-webkit-print-color-adjust:exact}
main{width:210mm;padding:26px 41px}
header{display:flex;align-items:center;gap:12px}
header img{width:30px}
header span{font:650 15px Space;letter-spacing:3.1px;color:#fdfffe}
header time{margin-left:auto;color:#adc4d2}
h1,h2,b{font-family:Space,sans-serif;color:#f3fcff;letter-spacing:-.7px}
h1{font-size:35px;font-weight:550;margin:16px 0 0}
h2{font-size:20px;margin:12px 0 3px}
p{margin:3px 0;line-height:1.55;color:#b9ceda}
a{color:#93ebf6;text-decoration:none}
section{display:grid;grid-template-columns:1fr 1.3fr 1.65fr 1.25fr;gap:18px;border-block:1px solid #335262;padding:12px 0 14px;margin:16px 0 12px}
b{display:block;font-weight:550;font-size:26px}
small,th{font-size:9.5px;font-weight:650;text-transform:uppercase;letter-spacing:1.15px;color:#91acbd}
section div:last-child b,td:last-child{color:#83ecca}
table{width:100%;border-collapse:collapse;text-align:right}
td,th{padding:0 6px}
th{height:30px}
td{height:31px;border-bottom:1px solid #1e3646}
td:first-child,td:nth-child(2),th:first-child,th:nth-child(2){text-align:left}
td:first-child{width:207px;padding-left:0}
td:nth-child(2){font-size:11.5px;color:#c5d6e0}
td:last-child{font-weight:600}
td.warning,section div:last-child b.warning{color:#f8cb8f}
td a{display:flex;align-items:center;gap:11px;color:#f3fcff}
td img{width:49px;height:27px;object-fit:contain}
strong{font-weight:570}
footer{display:flex;justify-content:space-between;margin-top:16px;padding-top:13px;border-top:1px solid #335262;font-size:11px;color:#9ebaca}
</style></head><body><main>
<header><img alt="" src="data:image/svg+xml;base64,${mark}"><span>PERILUNE</span><time>${date}</time></header>
<h1>Fleet geometry audit</h1>
<p>Choose a ship to open the 3D hangar. Each row includes the rescue port and six exterior repair panels.</p>
<section><div><b>${vehicleIds.length}</b><small>Flyable ships</small></div><div><b>${all.length}</b><small>Configurations</small></div>
<div><b>${fmt(sum(all,'triangles'))}</b><small>Triangles tested</small></div>
<div><b class="${sum(all,'coincident')?'warning':''}">${fmt(sum(all,'coincident'))}</b><small>Coplanar pairs</small></div></section>
<table><thead><tr><th>Spacecraft</th><th>Exterior checks</th><th>States</th><th>Triangles</th><th>Pairs</th></tr></thead><tbody>${groups.join('')}</tbody></table>
<h2>Inspection coverage</h2>
<p>The rows cover ${fleet.length} exterior states, ${cabins.length} cockpit views, ${interiors.length} interior checks and ${mated.length} combined assemblies, including Apollo with Eagle and both carriers releasing PL-01. The totals also include ${launch.length} Starship and Super Heavy launch checks and ${choir.length} views of the 23-ship Choir flotilla. These two groups account for ${fmt(sum(launch,'triangles')+sum(choir,'triangles'))} triangles and <strong>${sum(launch,'coincident')+sum(choir,'coincident')} overlapping pairs</strong>.</p>
<h2>How to read the results</h2>
<p>Overlapping faces in the same plane can flicker. The audit counts these pairs even inside the hull. Shared edges, angled joints and light effects that do not write depth are excluded. A separate check verifies contact between craft and at repair mounts. Each pose contributes to the triangle count.</p>
<footer><span>Perilune &nbsp; / &nbsp; Flight graphics</span><a href="${base}sources.html#vehicles">Vehicle notes</a><a href="${base}?hangar=1">Open the hangar ↗</a></footer>
</main></body></html>`
const executablePath=process.env.CHROMIUM||[chromium.executablePath(),process.env.HOME+'/.cache/ms-playwright/chromium-1243/chrome-linux-arm64/chrome'].find(s=>existsSync(s))
const browser=await chromium.launch({executablePath,args:['--no-sandbox','--disable-gpu']})
try{
 const page=await browser.newPage({viewport:{width:794,height:1122}})
 await page.setContent(html)
 await page.evaluate(()=>document.fonts.ready)
 const height=await page.locator('main').evaluate(el=>el.offsetHeight)
 assert.ok(height<1122,'Geometry report exceeds the page at '+height+'px')
 await page.screenshot({path:output+'.png'})
 const pdf=await page.pdf({path:output+'.pdf',printBackground:true,preferCSSPageSize:true,tagged:true})
 const source=pdf.toString('latin1')
 assert.equal(source.match(/\/Type \/Page\b/g)?.length,1)
 for(const id of vehicleIds)assert.ok(source.includes(base+'?vehicle='+id+'&hangar=1'),id+' inspection link')
 console.log(output,fleet.length,launch.length,cabins.length,interiors.length,formations.length,all.length,'states',fmt(sum(all,'triangles')),'triangles',sum(all,'coincident'),'coplanar pairs')
}finally{await browser.close()}
