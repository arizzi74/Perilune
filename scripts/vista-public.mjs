import {pilot} from './browser.mjs'
import {strict as assert} from 'node:assert'
import {mkdirSync} from 'node:fs'
import sharp from 'sharp'

// Use only the exported application and real controls, including opening
// the film in another tab without losing the pilot's current flight.
const mobile=process.env.MOBILE!=='0',local=process.env.LOCAL==='1'
const mode=local?'dev':process.env.TEST_BASE?'stage':'live'
const {p,errors,browser,base,shot}=await pilot({width:mobile?390:1376,height:mobile?844:840,local,touch:mobile,quality:'low'})
const path='vista/'+mode+'-'+(process.env.TEST_ENGINE||'chromium')+(mobile?'-mobile':'-desktop')
mkdirSync('checks/vista',{recursive:true})
const tap=s=>p.locator(s).filter({visible:true}).first()[mobile?'tap':'click']()
const menu=()=>tap('[data-action="expedition"]')
const api=[]
try{
 p.setDefaultTimeout(155000)
 p.on('request',r=>{if(/\/api\//.test(new URL(r.url()).pathname))api.push(r.url())})
 await p.goto(base+'?vista=halo',{waitUntil:'domcontentloaded'})
 await p.locator('#boot').waitFor({state:'detached'})
 const planets={halo:'Shaisyn d',rim:'Zeotor d',finisio:'Finisio d',bulge:'Zeisdia e'}
 for(const [id,body] of Object.entries(planets)){
  if(id!=='halo'){
   await menu()
   await tap('[data-ex="tab/lab"]')
   const card=p.locator('[data-ex="go/vista/'+id+'"]')
   assert.ok(await card.locator('small').innerText().then(x=>x.toLowerCase()===body.toLowerCase()))
   await tap('[data-ex="go/vista/'+id+'"]')
  }
  await p.locator('#location-name').filter({hasText:body+' orbit'}).waitFor()
  await p.waitForFunction(()=>document.querySelector('#elapsed')?.textContent!=='00:00:00')
  await p.evaluate(()=>document.fonts.ready)
  await shot(path+'-'+id)
  const picture=sharp('checks/'+path+'-'+id+'.png')
  const {width:w,height:h}=await picture.metadata()
  const scene=await picture.extract({left:0,top:Math.round(h*.3),width:w,height:Math.round(h*.33)}).toBuffer()
  const sample=await sharp(scene).stats()
  assert.ok(sample.channels[2].stdev>8)
  console.log(body,await p.locator('#elapsed').innerText())
 }
 await menu()
 await shot(path+'-explore')
 const film=p.locator('.ex-opening a'),tour=new URL('tour.html',base).pathname
 assert.equal(new URL(await film.getAttribute('href'),base).pathname,tour)
 const [popup]=await Promise.all([p.waitForEvent('popup'),tap('.ex-opening a')])
 assert.equal(new URL(popup.url()).pathname,tour)
 await popup.locator('video').waitFor({state:'attached'})
 await popup.close()
 await tap('[data-ex="close"]')
 assert.ok((await p.locator('#location-name').innerText()).includes(planets.bulge))
 assert.deepEqual(api,[])
 assert.deepEqual(errors,[])
 console.log('PASS four flying orbits, film tab, flight preserved')
}catch(error){
 await shot(path+'-issue').catch(()=>{})
 throw error
}finally{await browser.close()}
