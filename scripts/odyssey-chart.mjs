// With Vite running on port 5178, capture the stills and portrait close-up:
// node scripts/odyssey-film.mjs --stills
// OUT=native4 node scripts/odyssey-check.mjs --touch
// The chart itself prints offline from those captures:
// node scripts/odyssey-chart.mjs
// node scripts/odyssey-chart.mjs --web
import assert from 'node:assert/strict'
import {existsSync} from 'node:fs'
import {chmod,mkdir,readFile,writeFile} from 'node:fs/promises'
import {chromium} from 'playwright'
import sharp from 'sharp'
import {publicationPdf} from './guide-plates.mjs'

const root='checks/odyssey',out=root+'/chart'
const web=process.argv.includes('--web')
const filename=out+(web?'/second-sun-guide.pdf':'/Perilune-Second-Sun.pdf')
const url=id=>'https://arizzi74.github.io/perilune/play/?journey='+id
const routes=['odyssey','swarm','nova','europa-dawn']
const width=816,height=1056
const mark=await readFile('public/mark.svg','utf8')
sharp.concurrency(1)
async function plate(name){
 const close=name==='detail'
 const source=sharp(root+(close?'/native4/':'/stills-1920/')+name+'.png')
 const info=await source.metadata()
 assert.deepEqual([info.width,info.height],close?[390,844]:[1920,1080],name)
 if(close)source.extract({left:12,top:286,width:378,height:268})
 else if(name==='swarm'||name==='dawn')source.resize({width:web?560:1060})
 else if(web)source.resize({width:1232})
 const image=await source.removeAlpha().jpeg({quality:web?85:93,chromaSubsampling:web&&!close?'4:2:0':'4:4:4',mozjpeg:true}).toBuffer()
 return 'data:image/jpeg;base64,'+image.toString('base64')
}
async function face(name,font,weight='wght'){
 const folder=weight==='wght'?'@fontsource-variable/':'@fontsource/'
 const file='node_modules/'+folder+font+'/files/'+font+'-latin-'+weight+'-normal.woff2'
 const data=(await readFile(file)).toString('base64')
 return '@font-face{font-family:'+name+';font-weight:'+(weight==='wght'?'300 700':weight)+';src:url(data:font/woff2;base64,'+data+')}'
}
const arrow='<svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M4.5 15.5 15 5M5 5h10v10"/></svg>'
const music='<svg viewBox="0 0 24 24"><circle cx="6" cy="17" r="3"/><circle cx="17" cy="14" r="3"/><path d="M9 17V6L20 3v11"/></svg>'
const flare='<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="4.3"/><path d="M12 1v3m0 16v3M1 12h3m16 0h3M4 4l2.4 2.4m11.2 11.2L20 20M4 20l2.4-2.4M17.6 6.4 20 4"/></svg>'
const link=(n,copy)=>'<a href="'+url(routes[n-1])+'">'+copy+arrow+'</a>'
function mast(n){
 return '<header><div class="brand">'+mark+'PERILUNE</div><div>FLIGHT GUIDE <span>/</span> 0'+n+' OF 02</div></header>'
}
const html=`<!doctype html><html lang="en"><meta charset="utf-8"><title>Perilune · A second sun</title>
<style>
${await face('Space','space-grotesk')}
${await face('Inter','inter')}
${await face('Mono','ibm-plex-mono','500')}
@page{size:8.5in 11in;margin:0}
*{margin:0;padding:0;box-sizing:border-box}
html{print-color-adjust:exact;-webkit-print-color-adjust:exact;background:#050a11}
body{color:#f4f8fc;font:16px/1.49 Inter,sans-serif}
main{width:${width}px;height:${height}px;position:relative;overflow:hidden;break-after:page;--cold:#95e9fc;--warm:#ffcc90;--rule:#283645;--page:#050a11;--g:44px;background:var(--page)}
main:last-child{break-after:auto}
header,.brand,.lead,.lower,footer,h3,a,.timing{display:flex;align-items:center}
header{position:absolute;top:24px;left:var(--g);right:var(--g);z-index:2;justify-content:space-between;font:500 12px Mono;letter-spacing:1.75px;color:#d4e5ef}
header span{color:#7891a5;padding:0 10px}
.brand{font:700 16px Space;letter-spacing:4.3px;color:#eef8ff;gap:12px}
.brand svg{width:29px;height:29px}
.hero{position:relative;height:498px;isolation:isolate}
.plate{position:absolute;left:0;top:56px;width:100%;height:auto;z-index:-2}
.hero:before{content:'';position:absolute;inset:0 0 -18px;z-index:-1;background:linear-gradient(to bottom,#03070d 0%,#03070d 11%,transparent 34%,transparent 63%,rgba(5,10,17,.4) 72%,rgba(5,10,17,.94) 91%,var(--page) 99%)}
h1,h2{font-family:Space;line-height:1.05;font-weight:600;letter-spacing:-1.4px}
h1{position:absolute;left:42px;top:77px;font-size:61px;letter-spacing:-3.35px}
.sub,.eyebrow,.timing dt{font:500 12.5px/1.25 Mono;letter-spacing:1.9px;text-transform:uppercase;color:var(--cold)}
.sub{position:absolute;left:46px;top:157px;letter-spacing:2.1px;color:#e3eaf3}
.sub b{padding:0 7px;font-weight:500;color:var(--cold)}
.lead{position:absolute;left:var(--g);right:var(--g);bottom:17px;justify-content:space-between;align-items:flex-end}
h2{font-size:35px;margin-top:8px}
.lead h2{font-size:39px}
.eyebrow span{opacity:.68;padding:0 5px}
a{height:46px;padding:0 18px;font:600 16px Space;letter-spacing:-.25px;justify-content:space-between;gap:18px;border-radius:4px;text-decoration:none;background:var(--cold);color:#061720;width:max-content;white-space:nowrap}
.lead a{margin-bottom:2px}
section,footer{margin:0 var(--g)}
p{color:#c1d0df;letter-spacing:-.17px}
strong{color:#f4f9ff;font-weight:580}
p+p{margin-top:11px}
.signal{display:grid;grid-template-columns:1fr 209px;gap:42px;align-items:center;height:168px}
figure{position:relative}
figure img{display:block;width:100%}
figure:before,figure:after{content:'';position:absolute;width:14px;height:14px;border:1px solid var(--warm)}
figure:before{left:0;top:0;border-bottom:0;border-right:0}
figure:after{right:0;bottom:0;border-top:0;border-left:0}
.lower{position:absolute;left:0;right:0;top:679px;height:249px;border-top:1px solid var(--rule);padding-top:27px;gap:32px}
.lower>img{width:369px;height:218px;object-fit:cover}
.lower p{margin:10px 0 16px}
.lower a{border:1px solid #477686;background:transparent;color:var(--cold);height:42px;padding:0 14px}
footer{position:absolute;left:0;right:0;top:951px;border-top:1px solid var(--rule);padding-top:15px;align-items:flex-start;justify-content:space-between;gap:36px}
footer>div{flex:1}
h3{font:600 16px/1.3 Space;letter-spacing:-.2px;gap:9px}
h3 svg{color:var(--cold);width:18px;height:18px;fill:none;stroke:currentColor;stroke-width:1.65;stroke-linecap:round;stroke-linejoin:round}
.warning svg{color:var(--warm)}
footer p{font-size:13.6px;line-height:1.43;margin-top:5px}
.nova .hero{height:464px}
.nova .plate{top:0}
.nova .hero:before{bottom:0;background:linear-gradient(to bottom,rgba(3,7,13,.9) 0%,rgba(3,7,13,.12) 21%,transparent 37%,transparent 60%,rgba(5,10,17,.24) 70%,rgba(5,10,17,.92) 91%,var(--page) 99%)}
.nova .lead .eyebrow,.timing dt{color:var(--warm)}
.nova .lead h2{font-size:49px;letter-spacing:-2px}
.nova .lead a{background:var(--warm);color:#2c1503}
.sequence{padding-top:7px}
.timing{position:relative;justify-content:space-between;gap:18px;margin:27px 0 0}
.timing:before{position:absolute;content:'';top:36px;left:0;right:0;height:1px;background:linear-gradient(to right,#806a57,#ffce8c 34%,#fce9d2 55%,#6dafc2 90%,#365667)}
.timing dt{font-size:18px;letter-spacing:.25px;line-height:24px;text-transform:none}
.timing div{position:relative;flex:1}
.timing div:after{content:'';position:absolute;width:8px;height:8px;top:32px;left:1px;background:var(--warm);border-radius:50%;box-shadow:0 0 0 4px var(--page)}
.timing div:nth-child(n+3):after{background:var(--cold)}
.timing div:nth-child(n+3) dt{color:var(--cold)}
.timing dd{font:500 15px Space;margin-top:26px;color:#ecf0f3}
.scale{margin-top:14px;color:#92a9bd;font-size:13px}
.nova .lower{flex-direction:row-reverse}
.nova .lower>img{width:385px}
.nova footer{display:block}
.nova footer p{font-size:14.5px}
</style>
<main>
 ${mast(1)}
 <div class="hero">
  <img class="plate" alt="The lander casts a long shadow beside a black slab on the Moon." src="${await plate('lunar')}">
  <h1>A second sun</h1>
  <div class="sub">A Space Odyssey <b>/</b> Fiction</div>
  <div class="lead">
   <div><div class="eyebrow">01 <span>/</span> Lunar highlands</div><h2>The monolith</h2></div>
   ${link(1,'Start on the Moon')}
  </div>
 </div>
 <section class="signal">
  <div><p>Choose <strong>Send pulse</strong> in the lander, or select <strong>Walk</strong> for a closer look. On foot, use <strong>Walk to site</strong> and <strong>Survey site</strong>, then <strong>Return to lift</strong> and <strong>Board ship</strong>.</p>
   <p>Use <strong>Close-up</strong> to watch the amber rings. When the signal arrives, choose <strong>Next · Jupiter</strong>.</p>
  </div>
  <figure><img alt="The signal, seen through the close-up camera." src="${await plate('detail')}"></figure>
 </section>
 <section class="lower">
  <img alt="Monoliths obscure Jupiter’s cloud bands." src="${await plate('swarm')}">
  <div><div class="eyebrow">02 <span>/</span> Jupiter orbit</div><h2>The swarm</h2>
   <p>Watch the shadows multiply across Jupiter’s cloud bands. Drag to look around. Pinch or scroll to zoom, then try <strong>Close-up</strong> as the last sliver of light fades.</p>
   ${link(2,'Enter orbit')}
  </div>
 </section>
 <footer>
  <div><h3>${music}Original score</h3><p>Tap the music note to hear <i>Penumbra</i> at Jupiter. Fly at 1× to keep the score in sync.</p></div>
  <div class="warning"><h3>${flare}Bright flash ahead</h3><p>Enable Reduce Motion on your device to soften the flash and camera movement.</p></div>
 </footer>
</main>
<main class="nova">
 ${mast(2)}
 <div class="hero">
  <img class="plate" alt="A gold star lights up an expanding shell of blue and amber clouds." src="${await plate('shock')}">
  <div class="lead">
   <div><div class="eyebrow">03 <span>/</span> Jupiter orbit</div><h2>Ignition</h2></div>
   ${link(3,'Start 5 s before ignition')}
  </div>
 </div>
 <section class="sequence">
  <p>In this fictional encounter, Jupiter becomes a second sun. A blue shell races past your ship, leaving a web of gold and violet gas in its wake.</p>
  <dl class="timing">
   <div><dt>−05 s</dt><dd>Nova flight opens</dd></div>
   <div><dt>00 s</dt><dd>First light</dd></div>
   <div><dt>+10 s</dt><dd>Shock front passes</dd></div>
   <div><dt>+40 s</dt><dd>Next · Europa</dd></div>
  </dl>
  <p class="scale">Approximate times from ignition in the starting orbit at 1× speed.</p>
 </section>
 <section class="lower">
  <img alt="A lander on Europa faces two suns just above the ice." src="${await plate('dawn')}">
  <div><div class="eyebrow">04 <span>/</span> Europa</div><h2>Twin dawn</h2>
   <p>Find the tiny point of light just above the ridges. That’s our Sun. Choose <strong>Walk</strong> to see the new one from the ice.</p>
   ${link(4,'Start on Europa')}
  </div>
 </section>
 <footer>
  <h3>Take the controls</h3><p>Choose <strong>Free flight</strong> to pilot your ship. From Jupiter orbit or Europa, open <strong>Free roam</strong> and select <strong>Watch Jupiter</strong> to rejoin the guided view or <strong>Restore Jupiter</strong> to reset the sky without moving your ship.</p>
 </footer>
</main></html>`

await mkdir(out,{recursive:true})
const executablePath=[process.env.CHROMIUM,chromium.executablePath(),process.env.HOME+'/.cache/ms-playwright/chromium-1243/chrome-linux-arm64/chrome'].find(x=>x&&existsSync(x))
const browser=await chromium.launch({executablePath,args:['--disable-gpu','--no-sandbox']})
try{
 const page=await browser.newPage({viewport:{width,height}})
 await page.emulateMedia({media:'print'})
 await page.setContent(html)
 await page.evaluate(async()=>{await document.fonts.ready;await Promise.all([...document.images].map(img=>img.decode()))})
 const boxes=await page.locator('a').evaluateAll(nodes=>nodes.map(a=>{
  const {left,right,top,bottom}=a.getBoundingClientRect(),page=a.closest('main').getBoundingClientRect()
  return {url:a.href,rect:[left,page.bottom-bottom,right,page.bottom-top].map(x=>x*.75)}
 }))
 assert.deepEqual(boxes.map(link=>link.url),routes.map(url))
 const pages=await page.locator('main').evaluateAll(pages=>pages.map(el=>{
  const {bottom}=el.getBoundingClientRect(),edge=selector=>el.querySelector(selector).getBoundingClientRect()
  return {width:el.scrollWidth,height:el.scrollHeight,gap:edge('.lower').top-edge('section').bottom,
   clearance:edge('footer').top-edge('.lower').bottom,margin:bottom-edge('footer').bottom}
 }))
 const pdf=publicationPdf(await page.pdf({preferCSSPageSize:true,printBackground:true,tagged:true}))
 const raw=pdf.toString('latin1')
 assert.equal(raw.match(/\/Type \/Page\b/g)?.length,2)
 assert.equal(raw.match(/\/Subtype \/Link\b/g)?.length,routes.length)
 for(const {url,rect} of boxes){
  const i=raw.indexOf('/URI ('+url+')')
  assert.ok(i>=0,url)
  const coordinates=/\/Rect\s*\[([^\]]+)\]/.exec(raw.slice(raw.lastIndexOf(' 0 obj',i),i))
  assert.ok(coordinates,url)
  const actual=coordinates[1].trim().split(/\s+/).map(Number)
  assert.equal(actual.length,4)
  assert.ok(actual.every((x,j)=>Math.abs(x-rect[j])<1.6),url+' link misses button')
 }
 for(const p of pages){
  assert.ok(p.width===width&&p.height===height&&p.gap>=12&&p.clearance>=16&&p.margin>=10,JSON.stringify(p))
 }
 await writeFile(filename,pdf)
 await chmod(filename,0o644)
 console.log('Verified',filename,pdf.length,'bytes, two pages and',boxes.length,'launch buttons')
}finally{await browser.close()}
