// Build the linked chart from the captured WebGPU routes.
// node scripts/heighliner-chart.mjs
import assert from 'node:assert/strict'
import {existsSync} from 'node:fs'
import {mkdir,readFile,writeFile,chmod} from 'node:fs/promises'
import {chromium} from 'playwright'
import {linerPlate,publicationPdf} from './guide-plates.mjs'

const home='https://arizzi74.github.io/perilune/play/'
const output=process.argv.includes('--proof')?'checks/heighliners-chart-proof.pdf':'public/heighliners-chart.pdf'
const width=1440
const planets=['Mercury','Venus','Earth','Mars','Jupiter','Saturn','Uranus','Neptune']
const nav=[
 ['Open route picker',home+'?heighliner=routes'],
 ['Watch Heighliners',home+'tour.html?lesson=heighliners'],
 ['Pilot guide',home+'pilot-guide.pdf#page=29'],
 ['Field guide',home+'imperium-guide.pdf#page=4'],
]
const beginnings=[
 ['Earth → Arrakis','Plan a rendezvous',home+'?gate=earth&exit=arrakis',await linerPlate('Threshold')],
 ['Caladan → Arrakis','Fly through',home+'?journey=crossing',await linerPlate('Guild')]
]
const moonLinks=[
 ['Moon → Io · PL-01',home+'?start=moon&vehicle=pl01&plan=io&propulsion=heighliner&refuel=1'],
 ['Io → Moon · Ixian',home+'?start=io&vehicle=ixian&plan=moon&propulsion=heighliner']
]
const quick=[
 ['High passage · Kite, no jumps',home+'?mission=passage'],
 ['Plan a departure from Caladan',home+'?imperium=caladan&gate=caladan&exit=arrakis&vehicle=lighter'],
 ['All 240 fictional worlds',home+'?expedition=journeys']
]
const font=async name=>(await readFile('node_modules/@fontsource-variable/'+name+'/files/'+name+'-latin-wght-normal.woff2')).toString('base64')
const logo=await readFile('public/mark.svg','utf8')
const arrow='<svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.55" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 15 15 5M5 5h10v10"/></svg>'
const href=url=>url.replaceAll('&','&amp;')

const routes=await Promise.all(planets.map(async planet=>{
 const origin=planet==='Earth'?'Saturn':'Earth'
 const destination=planet.toLowerCase()
 const query=new URLSearchParams({
  renderer:'webgpu',vehicle:'asterion',start:origin.toLowerCase(),heighliner:destination,linerAt:'.435',
 })
 const url=home+'?'+query
 const picture=await linerPlate(destination)
 return {planet,origin,url,picture}
}))

const html=`<!doctype html>
<html lang="en"><meta charset="utf-8"><title>Perilune · Heighliners flight chart</title>
<style>
@font-face{font-family:Space;font-weight:300 700;src:url(data:font/woff2;base64,${await font('space-grotesk')})}
@font-face{font-family:Inter;font-weight:100 900;src:url(data:font/woff2;base64,${await font('inter')})}
*{box-sizing:border-box;margin:0}
body{background:#090d16;color:#f6eee0;font:500 16px/1.45 Inter,sans-serif;print-color-adjust:exact;-webkit-print-color-adjust:exact}
main{width:${width}px;padding:36px 52px 25px;background:radial-gradient(ellipse at 29% -20%,#2b242b 0,transparent 58%),#0a0e17}
header,footer,.brand,.caption,.origin,nav{display:flex;align-items:center}
header,footer{justify-content:space-between}
header{margin-bottom:28px;gap:32px}
.brand{font:700 15px Space,sans-serif;letter-spacing:.25em;text-transform:uppercase;gap:10px;color:#edebeb}
.brand svg{height:28px;width:28px}
.brand span{border-left:1px solid #ecbb8461;padding-left:13px;font:550 12px Inter,sans-serif;letter-spacing:.13em;color:#d9b685}
h1{font:600 68px/.97 Space,sans-serif;letter-spacing:-.05em;margin:10px 0}
.intro{color:#c3b9ae;font-size:17px}
nav{gap:9px;justify-content:flex-end;align-self:flex-end;padding-bottom:4px}
a{color:inherit;text-decoration:none}
nav a{display:flex;align-items:center;gap:8px;white-space:nowrap;padding:11px 14px;border:1px solid #ba956357;border-radius:8px;font-size:14px;font-weight:600;background:#151923;color:#f2d5ad}
nav a:first-child{color:#291809;background:#f2c98e;border-color:#ffe0ac}
nav svg{width:16px;height:16px}
.features,.brief{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:16px}
.features a{position:relative;display:grid;align-content:end;isolation:isolate;border:1px solid #e8ba8261;border-radius:11px;overflow:hidden;padding:0 23px 20px;height:230px}
.features img,.features a:after{position:absolute;width:100%;height:100%;object-fit:cover;z-index:-2}
.features a:after{content:'';inset:0;background:linear-gradient(0deg,#060812fe,#0a0c1a8c 29%,transparent 62%);z-index:-1}
.features span{font-size:13px;font-weight:600;letter-spacing:.13em;text-transform:uppercase;color:#ffd69e}
.features strong{font:550 32px/1.1 Space,sans-serif;letter-spacing:-.03em;margin-top:3px}
.features svg{position:absolute;right:21px;bottom:24px;color:#ffce93}
.brief{gap:38px;margin:17px 0 16px;font-size:15px;line-height:1.55;color:#d0d6df}
.brief strong{color:#f3dab6;font-weight:600}
.moons{display:flex;align-items:center;gap:26px;border-top:1px solid #c29c6139;padding:14px 0;font-size:15px;line-height:1.55;color:#d0d6df}
.moons div{display:grid;gap:9px}
.moons a{color:#f3d09f;display:flex;align-items:center;gap:6px;white-space:nowrap;font-weight:600}
.moons strong{color:#f3dab6;font-weight:600}
.more{display:flex;align-items:center;justify-content:space-between;border-top:1px solid #c29c6139;padding:16px 0;gap:14px}
.more h2{font:560 23px/1.2 Space,sans-serif;letter-spacing:-.02em}
.more p{font-size:14px;color:#bcc8d6}
.more a{color:#f3d09f;display:flex;align-items:center;gap:6px;font-size:14px;white-space:nowrap;margin-left:12px}
.more a:first-of-type{margin-left:auto}
.more svg{width:16px;height:16px}
.grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:16px}
.card{display:block;min-width:0;border:1px solid #b590594f;border-radius:11px;overflow:hidden;background:linear-gradient(150deg,#1d1b25,#121823)}
.card img{display:block;width:100%;aspect-ratio:16/9;object-fit:cover;border-bottom:1px solid #ba95634f}
.caption{padding:10px 14px 12px;gap:10px;justify-content:space-between}
.origin{display:block;color:#aab1bf;font-size:12px;margin-top:3px}
.card strong{display:block;font:600 25px/1.07 Space,sans-serif;letter-spacing:-.03em}
.caption svg{flex:none;color:#efc389;width:18px;height:18px}
footer{padding-top:15px;margin-top:22px;border-top:1px solid #c29c6139;color:#b9c3cf;gap:20px;font-size:14px}
footer kbd{font:650 13px Inter,sans-serif;color:#f7d8aa}
footer small{color:#c4aa85;font-size:12px;white-space:nowrap}
</style>
<main>
 <header>
  <div>
   <div class="brand">${logo}Perilune<span>Flight chart</span></div>
   <h1>Heighliners</h1>
   <p class="intro">248 gates &nbsp; / &nbsp; 8 Solar planets and 240 fictional worlds from Dune</p>
  </div>
  <nav aria-label="Heighliner resources">${nav.map(([title,url])=>`<a href="${href(url)}">${title} ${arrow}</a>`).join('')}</nav>
 </header>
 <section class="features" aria-label="Two ways to reach Arrakis">${beginnings.map(([place,label,url,picture])=>
  `<a href="${href(url)}"><img alt="" src="data:image/jpeg;base64,${picture.toString('base64')}"><span>${place}</span><strong>${label}</strong>${arrow}</a>`).join('')}</section>
 <section class="brief">
  <p>In Earth orbit, tap the location or press <strong>Home</strong> for Free roam. Open <strong>Autopilot → Earth Heighliner</strong>.
  Under <strong>Through to</strong>, choose Arrakis. Pick <strong>From orbit</strong> for engine power, <strong>Warp</strong> on an equipped ship or <strong>Jump approach</strong> for a shortcut.
  At the 10 km hold, press the period key or say “Fly through.”</p>
  <p>Press comma for <strong>Heighliners</strong>. Pick both ends. <strong>Rendezvous</strong> opens the plan. <strong>Link gate</strong> pairs gates in place.
  <strong>Start at gate</strong> puts you at the hold. <strong>Fly through</strong> adds guidance. Both can start a new flight.
  To fly the entire route in your ship, choose <strong>Autopilot → Arrakis → Heighliner → Fly via Heighliner</strong>.</p>
 </section>
 <div class="moons">
  <div>${moonLinks.map(([label,url])=>`<a href="${href(url)}">${label} ${arrow}</a>`).join('')}</div>
  <p>Fly under engine power between each moon and its gate. The Moon uses Earth’s gate at 41,777 km altitude. Io, Europa, Ganymede and Callisto use Jupiter’s gate at 291,687 km. From the Moon in a PL-01, keep <strong>Refuel at Jupiter exit</strong> on. Choose <strong>Fly via Heighliner</strong>. After the crossing, a tender fills the tanks in 150 s before the burn to Io. If both ends share a gate, use <strong>Conventional</strong>.</p>
 </div>
 <div class="more"><div><h2>Take the controls</h2><p>Select a planet below to start aboard Asterion at rest inside the passage.</p></div>
  ${quick.map(([title,url])=>`<a href="${href(url)}">${title} ${arrow}</a>`).join('')}</div>
 <section class="grid" aria-label="Playable Heighliner routes">
  ${routes.map(({planet,origin,url,picture})=>`
   <a class="card" href="${href(url)}" aria-label="Pilot Asterion from ${origin} to ${planet}">
    <img alt="" src="data:image/jpeg;base64,${picture.toString('base64')}">
    <div class="caption"><div><strong>${planet}</strong><span class="origin">From ${origin}</span></div>${arrow}</div>
   </a>`).join('')}
 </section>
 <footer>
  <p>Hold <kbd>Space</kbd> or <kbd>Thrust</kbd> to fly. Steer with <kbd>W A S D</kbd> or the touch stick. Press <kbd>X</kbd> to hold position.</p>
  <small>Captured in Perilune with WebGPU</small>
 </footer>
</main></html>`

const executablePath=[process.env.CHROMIUM,chromium.executablePath(),
 process.env.HOME+'/.cache/ms-playwright/chromium-1243/chrome-linux-arm64/chrome'].find(p=>p&&existsSync(p))
const browser=await chromium.launch({executablePath,args:['--disable-gpu','--no-sandbox']})
try{
 await mkdir('checks',{recursive:true})
 const page=await browser.newPage({viewport:{width,height:1000}})
 await page.setContent(html)
 await page.evaluate(async()=>{
  await document.fonts.ready
  await Promise.all([...document.images].map(img=>img.decode()))
 })
 const links=await page.locator('a').evaluateAll(anchors=>anchors.map(a=>a.href))
 assert.deepEqual(links,[...nav.map(([,url])=>url),...beginnings.map(([,,url])=>url),...moonLinks.map(([,url])=>url),...quick.map(([,url])=>url),...routes.map(route=>route.url)])
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),width)
 assert.deepEqual(await page.locator('h1,.intro,nav a,.features a,.brief p,.moons,.more,.caption,footer').evaluateAll(nodes=>
  nodes.filter(el=>el.scrollWidth>el.clientWidth+1).map(el=>el.textContent)),[])
 const height=Math.ceil((await page.locator('main').boundingBox()).height)+1
 const pdf=publicationPdf(await page.pdf({width:width+'px',height:height+'px',printBackground:true,tagged:true}))
 const raw=pdf.toString('latin1')
 assert.equal(raw.match(/\/Type \/Page\b/g)?.length,1)
 for(const link of links)assert.ok(raw.includes('/URI ('+link+')'),'Missing PDF link '+link)
 for(const route of routes)assert.ok(pdf.includes(route.picture),'Missing PDF photo '+route.planet)
 for(const [name,,,picture] of beginnings)assert.ok(pdf.includes(picture),'Missing PDF photo '+name)
 await writeFile(output,pdf)
 await chmod(output,0o644)
 await page.locator('main').screenshot({path:'checks/Heighliners-chart.png'})
 console.log('Verified',output,width,height,pdf.length,links.length,'links')
}finally{await browser.close()}
