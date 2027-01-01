import {pilot} from './browser.mjs'
import {strict as assert} from 'node:assert'
import {mkdirSync,readFileSync} from 'node:fs'

const local=!process.env.PUBLIC,apple=process.env.TEST_ENGINE==='webkit'
const {p,errors,browser,base,shot}=await pilot({width:1366,height:840,quality:'low',local})
const out='tickets/'+(apple?'webkit':'chrome')+(local?'':'-public')
mkdirSync('checks/tickets',{recursive:true})
const calls=[]
const pick=(page,key)=>page.locator('[data-ex="'+key+'"]').first()
const ready=page=>page.locator('#boot').waitFor({state:'detached',timeout:180000})
// A stopped render loop is used only in local layout tests. The public test
// runs against the production game with no access to the simulator state.
async function prepare(q){
 q.setDefaultTimeout(180000)
 q.on('request',r=>{if(/\/api\//.test(new URL(r.url()).pathname))calls.push(r.method()+' '+r.url())})
 if(local)await q.addInitScript(()=>{const raf=window.requestAnimationFrame;window.requestAnimationFrame=fn=>fn.name==='animate'?0:raf(fn)})
}
try{
 await prepare(p)
 await p.goto(base+'?site=finisio&survival=1',{waitUntil:'domcontentloaded'})
 await ready(p)
 if(local)await p.evaluate(()=>{controls.exp.tick(.01);hud.update(true)})
 await p.locator('#view-switch [data-action=expedition]').click()
 await pick(p,'tab/journal').click()
 const note='Local check · this note must stay on the desktop'
 await p.locator('#ex-entry input').fill(note)
 await p.locator('#ex-entry button').click()
 await pick(p,'save').click()
 const download=p.locator('[data-ex^="file/"]').first()
 await download.waitFor()
 await shot(out+'-journal')
 const [file]=await Promise.all([p.waitForEvent('download'),download.click()])
 const bytes=readFileSync(await file.path())
 assert.ok(!bytes.toString().includes(note))
 const data=JSON.parse(bytes.toString())
 assert.equal(data.format,'Perilune flight')
 assert.equal(data.state.body.primary,'mw51705241857w3')
 assert.ok(data.state.body.services.enabled&&data.state.body.onGround)
 assert.equal(data.site.epoch,26000)
 console.log('Saved a lander under two stars',file.suggestedFilename(),bytes.length+' bytes')
 await p.close()
 const q=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,isMobile:true})
 q.on('pageerror',err=>errors.push(err.message))
 q.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(-270))})
 await prepare(q)
 await q.goto(base+'?expedition=journal',{waitUntil:'domcontentloaded'})
 await ready(q)
 assert.equal(await q.locator('[data-ex^="file/"]').count(),0)
 const input=q.locator('#ex-flight-file')
 await input.setInputFiles({name:'invalid.json',mimeType:'application/json',buffer:Buffer.from('{}')})
 await q.locator('#ex-alert').filter({hasText:'valid Perilune'}).waitFor()
 const open=async()=>{
  const [dialog]=await Promise.all([q.waitForEvent('filechooser'),pick(q,'pick-file').tap()])
  await dialog.setFiles({name:file.suggestedFilename(),mimeType:'application/json',buffer:bytes})
  await q.locator('.ex-transfer').waitFor()
  assert.equal(await q.locator('#ex-alert').isVisible(),false)
  assert.match(await q.locator('.ex-transfer').innerText(),/Finisio d/)
  assert.equal(await q.locator('#location-name').textContent(),'Earth orbit')
 }
 await open()
 await pick(q,'cancel-file').tap()
 await q.locator('.ex-transfer').waitFor({state:'detached'})
 assert.equal(await q.locator('#location-name').textContent(),'Earth orbit')
 await open()
 await q.screenshot({path:'checks/'+out+'-preview.png'})
 for(const [width,height] of [[320,568],[362,740],[390,844],[430,926],[640,340],[844,390],[1160,810]]){
  await q.setViewportSize({width,height})
  const spill=await q.evaluate(()=>[...document.querySelectorAll('#expedition main,.ex-transfer,.ex-transfer button,.ex-stack button,.ex-row>span')].filter(e=>e.scrollWidth>e.clientWidth+2).map(e=>[e.className,e.scrollWidth-e.clientWidth]))
  assert.deepEqual(spill,[],width+'px '+JSON.stringify(spill))
 }
 await q.setViewportSize({width:390,height:844})
 await pick(q,'open-file').tap()
 await q.locator('#expedition').waitFor({state:'hidden'})
 assert.equal(await q.locator('#location-name').textContent(),'Finisio d surface')
 assert.equal(await q.locator('#pause').getAttribute('aria-label'),'Resume')
 if(local)await q.evaluate(()=>{controls.exp.tick(.01);hud.update(true)})
 await q.locator('#view-switch [data-action=expedition]').tap()
 await pick(q,'tab/journal').tap()
 assert.equal(await q.locator('[data-ex^="restore/"]').count(),0)
 assert.ok(!(await q.locator('#expedition').innerText()).includes(note))
 await pick(q,'save').tap()
 await q.locator('[data-ex^="file/"]').waitFor()
 for(const [width,height] of [[320,568],[360,780],[390,844]]){
  await q.setViewportSize({width,height})
  const spill=await q.evaluate(()=>[...document.querySelectorAll('.ex-save,.ex-save button,.ex-row>span')].filter(e=>e.scrollWidth>e.clientWidth+2).map(e=>e.className))
  assert.deepEqual(spill,[],width+'px '+JSON.stringify(spill))
 }
 await q.screenshot({path:'checks/'+out+'-saved.png'})
 assert.deepEqual(errors,[])
 assert.deepEqual(calls,[])
 console.log('PASS flight file between fresh contexts, note privacy, bad file, cancel, phone restore paused and re-save')
}finally{await browser.close()}
