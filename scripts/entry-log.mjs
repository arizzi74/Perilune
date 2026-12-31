import {pilot} from './browser.mjs'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
const {browser,p,errors,shot}=await pilot({width:1100,height:752,touch:true,quality:'low',local:true})
const frontier=!!process.env.FRONTIER
const tap=async selector=>p.locator(selector).first().tap()
const restore=async()=>p.setViewportSize({width:1100,height:752})
const capture=async name=>{await p.evaluate(()=>{window.view.draw(window.flight,.016);window.hud.update(true)});await p.waitForTimeout(250);await shot('log-'+name);console.log(name)}
try{
 await p.addInitScript(()=>{
  const actual=requestAnimationFrame
  window.requestAnimationFrame=callback=>callback.name==='animate'?(window.advanceFrame=callback,0):actual(callback)
 })
 await p.goto('http://127.0.0.1:5178/space/',{waitUntil:'domcontentloaded'})
 await p.waitForFunction(()=>window.view?.ready&&document.querySelector('#boot')===null)
 for(const world of frontier?['miller','mann','edmunds']:['jupiter','earth','kepler16b']){
  await restore()
  const result=await p.evaluate(({world,frontier})=>{
   const {controls:c,flight:f,view,hud}=window
   if(frontier||world==='kepler16b'){
    c.action('start/'+world)
    f.navigate(frontier?'land':'entry',world)
   }else c.action('start/'+world+'-entry')
   for(let i=0;i<8000&&f.ap;i++)f.advance(.075)
   c.frame(.02)
   view.draw(f,.016);hud.update(true)
   return [f.record.hottest.heat,f.record.heaviest.load,f.record.series().length]
  },{world,frontier})
  console.log(world,result)
  if(!frontier&&world!=='earth')await tap('#panel [data-action="record"]')
  else await tap('#entry-record')
  await p.waitForSelector('#plot-line',{state:'attached'})
  await tap('#plot-hottest')
  const heat=await p.locator('#plot-reading').textContent()
  assert.match(heat,frontier||world==='earth'?/kW/:/MW/)
  await capture(world+'-heat')
  await p.setViewportSize({width:390,height:844})
  await tap('#plot-heaviest')
  const peak=await p.locator('#plot-reading').textContent()
  assert.ok(Math.abs(parseFloat(peak)-result[1])<.1)
  await capture(world+'-load')
  await p.locator('#plot-value').selectOption('2')
  await tap('#trace-frame svg')
  await capture(world+'-pressure')
  const [download]=await Promise.all([p.waitForEvent('download'),tap('#plot-export')])
  const file='checks/'+download.suggestedFilename()
  await download.saveAs(file)
  const csv=await fs.readFile(file,'utf8')
  assert.equal(csv.trim().split('\n').length,result[2]+1)
  assert.ok(csv.includes('heat_flux_W_m2'))
  assert.ok(csv.includes('east_wind_m_s'))
  const chuteColumn=csv.split('\r\n',1)[0].split(',').indexOf('chute_stage')
  assert.ok(chuteColumn>0)
  if(frontier){
   const rows=csv.trim().split('\n').slice(1).map(row=>row.trim().split(','))
   assert.ok(rows.every(row=>row[0]===world&&row.slice(1).every(x=>Number.isFinite(Number(x)))))
   assert.ok(rows.some(row=>row[chuteColumn]==='1')&&rows.some(row=>row[chuteColumn]==='2'))
   assert.equal(rows.at(-1)[chuteColumn],'0')
   assert.ok(Math.abs(Number(rows.at(-1)[6]))<4)
   assert.equal(await p.locator('.trace-title h3').textContent(),world[0].toUpperCase()+world.slice(1))
  }
  if(world==='kepler16b'){
   const rows=csv.trim().split('\n')
   const last=rows.at(-1).split(',')
   assert.equal(last[0],'kepler16b')
   assert.ok(Number(last[3])< -1200000&&Number(last[9])>=1e8)
   assert.equal(await p.locator('.trace-title h3').textContent(),'Kepler-16 b')
  }
  await p.setViewportSize({width:320,height:568})
  await tap('#plot-hottest')
  const scroll=await p.locator('#panel').evaluate(node=>node.scrollWidth-node.clientWidth)
  assert.ok(scroll<=2,'Panel horizontal overflow '+scroll)
  await capture(world+'-compact')
  await tap('#panel [data-action="close"]')
 }
 assert.deepEqual(errors,[])
 console.log('PASS entry chart, scrubbing, CSV export and compact layouts')
}catch(e){
 console.error(e);await shot('log-fail').catch(()=>{});process.exitCode=1
}finally{await browser.close()}
