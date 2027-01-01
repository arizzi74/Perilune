// Build the one-page, linked pilot chart using the WebGPU portraits.
// W=1920 H=1080 FLEET=1 node scripts/spacetime-portraits.mjs
// node --import tsx scripts/spacetime-chart.mjs
import {publicationPdf} from './guide-plates.mjs'
import {chromium} from 'playwright'
import {existsSync} from 'node:fs'
import {readFile,mkdir,writeFile,chmod} from 'node:fs/promises'
import assert from 'node:assert/strict'
import sharp from 'sharp'
import {chapters,chapterNumber,families,extraAxis} from '../src/expedition/spacetime/catalog.ts'

const path=process.env.QA_DIR||'checks/portraits-spacetime'
const filename='public/spacetime-chart.pdf'
const home='https://arizzi74.github.io/perilune/play/'
const font=async name=>(await readFile('node_modules/@fontsource-variable/'+name+'/files/'+name+'-latin-wght-normal.woff2')).toString('base64')
const icon=await readFile('public/mark.svg','utf8')
const arrow='<svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M5 15 15 5M5 5h10v10"/></svg>'
const fleet={ergosphere:'aurora',hypercube:'aurora',branches:'aurora',foam:'aurora',
 torus:'asterion',metric:'asterion',boundary:'asterion',aberration:'asterion'}
let content=''
for(const [i,name] of families.entries()){
 content+='<section><h2>'+name+'</h2><div class="row">'
 for(const c of chapters.filter(c=>c.family===i)){
  const url=new URL(home)
  url.search=new URLSearchParams({spacetime:c.id,vehicle:fleet[c.id]||'lyra',at:String(c.hero),pilot:'1'})
  const picture=await sharp(path+'/'+c.id+'.png').resize(880,495).jpeg({quality:92,chromaSubsampling:'4:4:4'}).toBuffer()
  content+='<a href="'+url.href.replaceAll('&','&amp;')+'"><img alt="" src="data:image/jpeg;base64,'+picture.toString('base64')+'">'+
   '<div class="legend"><span>'+chapterNumber(c)+'</span><strong>'+c.name+'</strong>'+arrow+'</div>'+
   '<div class="concept">'+c.concept+(extraAxis(c)?' <b>4D</b>':'')+'</div></a>'
 }
 content+='</div></section>'
}
const width=1472
const html=`<!doctype html><meta charset="utf-8"><title>Perilune · Spacetime flight chart</title><style>
@font-face{font-family:Grotesk;font-weight:300 700;src:url(data:font/woff2;base64,${await font('space-grotesk')})}
@font-face{font-family:Inter;font-weight:100 900;src:url(data:font/woff2;base64,${await font('inter')})}
*{box-sizing:border-box;margin:0}body{background:#050c15;color:#f2f8ff;font:16px/1.35 Inter,sans-serif;-webkit-print-color-adjust:exact;print-color-adjust:exact}
main{width:${width}px;padding:36px 52px 32px}
header,footer,.logo,.legend,h2,nav{display:flex;align-items:center}
header,footer{justify-content:space-between}
.logo{font:700 16px Grotesk;letter-spacing:4px;text-transform:uppercase;gap:12px}
.logo svg{width:26px;height:26px}h1{font:600 52px/1.04 Grotesk;letter-spacing:-2.3px;margin-top:8px}
nav{display:flex;gap:32px;align-self:flex-end;margin-bottom:4px}
a{display:block;color:inherit;text-decoration:none}
nav a,footer a{color:#8de9ff;font-weight:550;display:flex;gap:5px;align-items:center}
section{margin-top:24px}
h2{gap:20px;margin-bottom:12px;text-transform:uppercase;font:600 15px Inter;letter-spacing:2.6px;color:#92eaff}
h2:after{content:"";flex:1;background:#23374c;height:1px}
.row{display:grid;grid-template-columns:repeat(4,1fr);gap:20px}
img{display:block;width:100%;height:auto;border-radius:7px}
.legend{gap:10px;margin-top:10px}
.legend span{font:500 15px Grotesk;color:#74e0f9;font-variant-numeric:tabular-nums}
strong{font:600 22px/1.1 Grotesk;letter-spacing:-.7px}
.legend svg{color:#8de9ff;margin-left:auto}
.concept{font-size:15px;color:#b8cadd;margin:4px 0 0 28px}
b{font:600 13px Grotesk;letter-spacing:1px;color:#9be5ff;padding-left:8px}
footer{padding-top:20px;margin-top:24px;border-top:1px solid #27384a;color:#c3d6e8}
p{font-size:16px;line-height:1.55}p span{font-weight:550;color:white}
</style><main><header><div><div class="logo">${icon}Perilune</div><h1>Spacetime flight chart</h1></div>
<nav><a href="${home}tour.html?lesson=spacetime">Watch the film ${arrow}</a><a href="${home}pilot-guide.pdf#page=28">Pilot guide ${arrow}</a></nav></header>
${content}
<footer><p><span>Select any image to pilot the scene.</span> Hold Space or Thrust to fly. Drag to steer. Press X or Cut to stop.<br>
In the three <span>4D</span> scenes, move the Fourth axis slider to change the view while stationary.</p>
<a href="${home}sources.html#spacetime">Science and sources ${arrow}</a></footer></main>`
const executablePath=[process.env.CHROMIUM,chromium.executablePath(),process.env.HOME+'/.cache/ms-playwright/chromium-1243/chrome-linux-arm64/chrome'].find(x=>x&&existsSync(x))
const browser=await chromium.launch({executablePath,args:['--disable-gpu','--no-sandbox']})
try{
 await mkdir('checks',{recursive:true})
 const p=await browser.newPage({viewport:{width,height:1600}})
 await p.setContent(html)
 await p.evaluate(async()=>{await document.fonts.ready;await Promise.all([...document.images].map(img=>img.decode()))})
 const links=await p.locator('.row a').evaluateAll(nodes=>nodes.map(a=>a.href))
 assert.deepEqual(links.map(l=>new URL(l).searchParams.get('spacetime')),chapters.map(c=>c.id))
 assert.equal(await p.locator('b').count(),3)
 assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),width)
 assert.equal(await p.locator('strong').evaluateAll(nodes=>nodes.filter(n=>n.offsetHeight>32).length),0)
 const height=Math.ceil((await p.locator('main').boundingBox()).height)+1
 const pdf=await p.pdf({width:width+'px',height:height+'px',printBackground:true})
 assert.equal(pdf.toString('binary').match(/\/Type \/Page\b/g)?.length,1)
 for(const l of links)assert.ok(pdf.includes(l),l)
 await writeFile(filename,publicationPdf(pdf))
 await chmod(filename,0o644)
 await p.locator('main').screenshot({path:'checks/Spacetime-chart.png'})
 console.log('Verified',filename,width,height,pdf.length,links.length,'pilot links')
}finally{await browser.close()}
