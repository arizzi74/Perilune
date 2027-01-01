import fs from 'node:fs/promises'
import path from 'node:path'
import {chromium} from 'playwright'
import {pathToFileURL} from 'node:url'
import {existsSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
const executablePath=process.env.CHROMIUM||[chromium.executablePath(),process.env.HOME+'/.cache/ms-playwright/chromium-1243/chrome-linux-arm64/chrome'].find(s=>existsSync(s))
import sharp from 'sharp'
import 'tsx/esm'
import {archivedJpegs,linerPlate,publicationPdf} from './guide-plates.mjs'
let html=await fs.readFile('scripts/guide.tpl','utf8')
// Recalculate each linked solar plan using the default parking altitude
// and the same ship, epoch and fuel load as a fresh visit to that URL.
async function solarPlans(){
 const {Flight}=await import('../src/sim/flight.ts')
 const {parkingAltitude}=await import('../src/sim/carrier.ts')
 const {B}=await import('../src/sim/world.ts')
 const {forecast}=await import('../src/sim/forecast.ts')
 const targets=['mercury','venus','earth','mars','jupiter','saturn']
 return targets.map(target=>{
  const start=target==='earth'?'mars':'earth',vehicle='ixian',propulsion='conventional'
  const f=new Flight(start,vehicle)
  const course={target,vehicle,mode:'orbit',km:parkingAltitude(target,vehicle)/1000,propulsion}
  const estimate=forecast({seed:f.snapshot(),course,trajectory:false})
  const days=Math.round((estimate.end-estimate.start)/86400)
  assert.ok(!estimate.error&&estimate.origin==='sun'&&estimate.fuel>0&&days>0,estimate.error||target)
  const uri='https://arizzi74.github.io/perilune/play/?'+new URLSearchParams({start,vehicle,plan:target,propulsion})
  return `<a href="${uri.replaceAll('&','&amp;')}"><img src="../public/globes/${target}.webp" alt="">
   <strong>${B[target].name}</strong><span>From ${B[start].name}</span>
   <small>${days} days</small><small>${(estimate.fuel/1000).toFixed(1)} km/s</small></a>`
 }).join('')
}
html=html.replace('<!-- solar plans -->',await solarPlans())
await fs.mkdir('checks',{recursive:true})
if(!['Earth','Jupiter'].every(s=>existsSync('checks/Perilune-'+s+'-entry.csv'))){
 execFileSync(process.execPath,['--import','tsx','scripts/sounding-check.ts','--profiles'],{stdio:'inherit'})
}
// Chromium embeds the original JPEG streams unchanged. Reuse those from
// the published PDF when the working captures have already been cleared.
const contents=await fs.readFile('public/pilot-guide.pdf').catch(()=>Buffer.alloc(0))
const digest=data=>createHash('sha256').update(data).digest('hex')
const art=archivedJpegs(contents),index={},sources=JSON.parse(await fs.readFile('scripts/guide-art.json','utf8'))
for(const match of html.matchAll(/src="((?:edition|fall|frontier|reference)-[\w-]+\.png)"/g)){
 const png=path.join('checks',match[1])
 const capture=png.replace(/\.png$/,'.jpg')
 const jpg=match[1]==='reference-exp-heighliner.png'?await linerPlate('Threshold'):
  existsSync(png)?await sharp(png).jpeg({quality:94,mozjpeg:true}).toBuffer():
  existsSync(capture)?await fs.readFile(capture):art.get(sources[match[1]])
 assert.ok(jpg,'Supply a new capture at '+png)
 index[match[1]]=digest(jpg)
 art.set(index[match[1]],jpg)
 html=html.replace(match[0],'src="data:image/jpeg;base64,'+jpg.toString('base64')+'"')
}
await fs.writeFile('checks/guide-art.json',JSON.stringify(index,null,2)+'\n')
// Embed the same artwork as the in-game atlas. A 60 CSS pixel globe
// needs only 200 pixels for 320 dpi on paper. Otherwise Chromium embeds
// each full-resolution WebP as separate lossless color and alpha streams.
for(const m of html.matchAll(/src="\.\.\/(public\/(imperium|webgpu-posters|globes)\/[\w-]+\.webp)"/g)){
 const image=sharp(m[1])
 if(m[2]==='globes')image.resize(200).flatten({background:'#061019'})
 const photo=await image.jpeg({quality:95,chromaSubsampling:'4:4:4'}).toBuffer()
 html=html.replace(m[0],'src="data:image/jpeg;base64,'+photo.toString('base64')+'"')
}
await fs.writeFile('checks/print-guide.html',html)
const browser=await chromium.launch({executablePath,args:['--no-sandbox','--disable-gpu']})
async function chart(name){
 const data=await fs.readFile('checks/Perilune-'+name+'-entry.csv','utf8')
 const rows=data.trim().split('\n').slice(1).map(s=>s.split(',').map(Number))
 const j=name==='Jupiter', tmax=j?5:16, hmax=j?100:500, loadMax=j?220:5
 const a=31,b=305,y0=28,y1=126
 const heat=p=>p[8]/(j?1e6:1e3)
 const load=p=>p[7]
 const coord=(p,k,max)=>[a+p[2]/60/tmax*(b-a),y1-k(p)/max*(y1-y0)].map(n=>n.toFixed(2)).join(' ')
 let source='<svg viewBox="0 0 336 164" aria-label="'+name+' heat flux and load">'
 source+='<text x="0" y="13" class="hot">Heat flux · '+(j?'MW':'kW')+'/m²</text><text x="336" y="13" text-anchor="end" class="load">Load · g</text>'
 for(let i=0;i<3;i++){
  const y=y1-(y1-y0)*i/2
  source+='<path d="M'+a+' '+y+'H'+b+'" fill="none" stroke="#cfdee3"/>'
  source+='<text x="'+(a-8)+'" y="'+(y+3)+'" text-anchor="end">'+hmax*i/2+'</text><text x="'+(b+6)+'" y="'+(y+3)+'">'+loadMax*i/2+'</text>'
 }
 for(let i=0;i<=tmax;i+=j?1:4){
  const x=a+i/tmax*(b-a)
  source+='<path d="M'+x+' '+y0+'V'+y1+'" stroke="#dfebef"/><text x="'+x+'" y="142" text-anchor="middle">'+i+'</text>'
 }
 source+='<text x="168" y="160" text-anchor="middle">Time from entry (min)</text>'
 for(const [k,max,color] of [[heat,hmax,'#c95312'],[load,loadMax,'#007987']]){
  const points=rows.filter(p=>p[2]/60<=tmax).map((p,i)=>(i?'L':'M')+coord(p,k,max)).join('')
  const peak=rows.reduce((a,b)=>k(a)>k(b)?a:b)
  const [x,y]=coord(peak,k,max).split(' ')
  source+='<path d="'+points+'" fill="none" stroke="'+color+'" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" '+(k===load?'stroke-dasharray="4.3 3.2"':'')+'/><circle cx="'+x+'" cy="'+y+'" r="3.3" stroke="white" stroke-width="1" fill="'+color+'"/>'
 }
 return source+'</svg>'
}
try{
 const p=await browser.newPage({viewport:{width:794,height:1122},deviceScaleFactor:1})
 const errors=[]
 p.on('requestfailed',r=>errors.push(r.url().slice(0,200)+' '+r.failure().errorText))
 p.on('pageerror',err=>errors.push(err.message))
 await p.goto(pathToFileURL(path.resolve('checks/print-guide.html')).href)
 await p.emulateMedia({media:'print'})
 await p.evaluate(async svg=>{
  document.getElementById('earth').innerHTML=svg[0]
  document.getElementById('jupiter').innerHTML=svg[1]
  await Promise.all([...document.images].map(img=>img.decode()))
  await document.fonts.ready
 },[await chart('Earth'),await chart('Jupiter')])
 assert.deepEqual(errors,[],'A required guide asset failed to load. '+errors.join(', '))
 const output='checks/Perilune-pilot-guide.pdf'
 const pdf=publicationPdf(await p.pdf({printBackground:true,preferCSSPageSize:true,tagged:true,outline:true}))
 await fs.writeFile(output,pdf)
 for(const [name,id] of Object.entries(index))assert.ok(pdf.includes(art.get(id)),'Missing embedded image for '+name)
 const count=await p.locator('article').count()
 const pages=(pdf.toString('latin1').match(/\/Type \/Page\b/g)||[]).length
 console.log('PDF bytes',pdf.length,'pages',pages)
 assert.equal(pages,count)
 const issues=[]
 for(let i=0;i<count;i++){
  const page=p.locator('article').nth(i)
  const layout=await page.evaluate(a=>({
   gap:Math.round(a.querySelector('footer').getBoundingClientRect().top-a.querySelector('main').getBoundingClientRect().bottom),
   height:a.clientHeight,
   width:a.clientWidth,
   overflow:a.scrollWidth-a.clientWidth,
   number:a.querySelector('footer b').textContent.replace(/\s/g,''),
   clip:[...a.querySelectorAll('main p,main h2,main h3,main td,main th')].some(el=>el.scrollWidth>el.clientWidth+1)
  }))
  console.log('Page',i+1,layout)
  if(i===0||i>=28||i===9||i===19||i===24||!process.argv.includes('--quick'))await page.screenshot({path:'checks/guide-'+(i+1)+'.png'})
  if(layout.gap<9||layout.overflow!==0||layout.clip)issues.push('Page '+(i+1)+' text overflow')
  if(layout.number!==String(i+1).padStart(2,'0')+'/'+String(count).padStart(2,'0'))issues.push('Page '+(i+1)+' numbering')
 }
 assert.deepEqual(issues,[])
 for(const href of await p.locator('a[href^="https:"]').evaluateAll(links=>links.map(a=>a.href))){
  assert.ok(pdf.includes('/URI ('+href+')'),'Missing PDF link '+href)
 }
 await fs.chmod(output,0o644)
 if(process.argv.includes('--publish')){
  await fs.copyFile(output,'public/pilot-guide.pdf')
  await fs.chmod('public/pilot-guide.pdf',0o644)
 }
}finally{await browser.close()}
