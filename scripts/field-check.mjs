import {pilot} from './browser.mjs'
import {strict as assert} from 'node:assert'
import {mkdirSync} from 'node:fs'

const production=!!process.env.PUBLIC,engine=process.env.TEST_ENGINE||'chromium'
const {p,errors,browser,base,shot}=await pilot({width:390,height:844,touch:true,local:!production,quality:'low'})
const path='field/'+(production?'public-':'dev-')+engine+'-'
mkdirSync('checks/field',{recursive:true})
try{
 if(!production)await p.addInitScript(()=>{const raf=window.requestAnimationFrame;window.requestAnimationFrame=fn=>fn.name==='animate'?0:raf(fn)})
 await p.addInitScript(()=>Object.defineProperty(navigator,'clipboard',{value:{writeText:async t=>{if(window.denied)throw Error('Permission denied');window.copied=t}}}))
 const cases=['city','alps','mare','finisio','mw4w3,-76,-82','bennu,0,-12.47','mw226w2,52,142','mw4w3,12.21,-84.2']
 for(const [i,key] of cases.entries()){
  const w=[1360,844,375,390,320,747,1180,393][i],h=[800,390,667,844,568,910,802,852][i]
  await p.setViewportSize({width:w,height:h})
  if(i===0||production){
   await p.goto(base+'?site='+key+'&expedition=surface',{waitUntil:'domcontentloaded'})
   await p.waitForSelector('#boot',{state:'detached'})
  }else await p.evaluate(async key=>{
   const {placeSite}=await import('/space/src/expedition/sites.ts')
   if(!placeSite(flight,key))throw Error('Site failed '+key)
   controls.exp.open('surface')
  },key)
  const hero=p.locator('.ex-hero')
  await hero.waitFor()
  const check=await hero.evaluate(async el=>{
   await document.fonts.ready
   const css=getComputedStyle(el,'::before').backgroundImage
   const img=new Image()
   img.src=css.replace(/^url\(["']?|["']?\)$/g,'')
   await img.decode()
   const r=el.getBoundingClientRect()
   return {title:el.querySelector('h2').textContent,w:img.naturalWidth,css:css.substring(0,115),left:r.left,right:r.right,top:r.top}
  })
  assert.ok(check.w>50&&check.left>=0&&check.right<=w+.1&&check.top>0,JSON.stringify(check))
  if(i<=3)assert.ok(check.css.includes('/sites/'+key+'.webp'))
  else if(i===4||i===6)assert.ok(check.css.includes(i===4?'/sites/riuniel-d.webp':'/sites/axaven-c.webp'))
  else if(i===5)assert.ok(check.css.includes('/globes/bennu.webp'))
  else assert.ok(check.css.includes('data:image/'))
  console.log(key,check.title,check.w+' px')
  await shot(path+i)
  const copy=p.locator('[data-ex="copy-site"]')
  await copy.tap()
  const url=await p.evaluate(()=>window.copied)
  const target=new URL(url)
  assert.equal(target.origin,new URL(base).origin)
  assert.equal(target.pathname,'/space/')
  const expected=key.split(','),link=target.searchParams.get('site').split(',')
  assert.equal(link[0],expected[0])
  assert.deepEqual(link.slice(1).map(Number),expected.slice(1).map(Number))
  if(i===4){
   await p.evaluate(()=>window.denied=true)
   await copy.tap()
   const field=p.locator('#ex-landing-link')
   await field.waitFor()
   assert.equal(await field.inputValue(),url)
   await p.evaluate(()=>window.denied=false)
  }
 }
 await p.locator('[data-ex="site/random"]').tap()
 await p.locator('#expedition').waitFor({state:'hidden'})
 if(!production){
  await p.evaluate(()=>{controls.exp.tick(.01);hud.update(true)})
  const site=await p.evaluate(()=>({body:flight.d.id,light:flight.e.sunDir(flight.d.id).dot(flight.d.n),onGround:flight.s.onGround}))
  assert.ok(site.body.startsWith('mw')&&site.light>.17&&site.onGround)
 }
 await p.locator('#view-switch [data-action="expedition"]').tap()
 await p.locator('#expedition nav [data-ex="tab/surface"]').tap()
 await p.locator('[data-ex="copy-site"]').tap()
 assert.match(await p.evaluate(()=>new URL(window.copied).search),/^\?site=mw[0-9]+[rw][0-9],/)
 assert.deepEqual(errors,[])
 console.log('PASS specific and generic surface scenes, landing links, permission fallback')
}finally{await browser.close()}
