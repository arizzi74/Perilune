import {pilot} from './browser.mjs'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'

// The hosted build exposes no engine objects. Exercise the same controls a
// player uses and make sure telemetry is live and downloadable over HTTPS.
const {browser,p,open,errors,shot}=await pilot({width:393,height:852,touch:true,quality:'low'})
const tap=async selector=>p.locator(selector).first().tap()
const act=async key=>tap('[data-action="'+key+'"]')
const inPanel=async key=>tap('#panel [data-action="'+key+'"]')
try{
 await open()
 console.log('ready')
 await tap('#home')
 await inPanel('start/jupiter-entry')
 await p.waitForSelector('#approach',{state:'visible'})
 await p.waitForFunction(()=>document.querySelector('#location-name')?.textContent==='Jupiter entry')
 console.log('Jupiter approaching')
 if(process.env.TEST_LOCAL_COMMANDS){
  await tap('#type')
  await p.locator('#chat-input').fill('Show me the entry chart.')
  await p.locator('#chat-input').press('Enter')
 }else{
  await act('settings')
  await inPanel('record')
 }
 await p.waitForSelector('#plot-reading')
 const title=await p.locator('.trace-title h3').textContent()
 assert.equal(title,'Jupiter')
 console.log('Entry data visible',process.env.TEST_LOCAL_COMMANDS?'by flight computer':'via settings')
 const prev=await p.locator('#plot-time').getAttribute('max')
 await p.waitForFunction(previous=>Number(document.querySelector('#plot-time')?.max)>Number(previous)+3,prev)
 console.log('Confirmed live measurements')
 await tap('#plot-heaviest')
 const path=await p.locator('#plot-line').getAttribute('d')
 assert.ok(path.startsWith('M')&&path.includes('L')&&!path.includes('NaN'))
 await p.locator('#plot-value').selectOption('5')
 await tap('#trace-frame svg')
 assert.equal(await p.locator('#plot-follow').textContent(),'Go live')
 const cursor=await p.locator('#plot-seconds').textContent()
 await shot('published-chart')
 await tap('#plot-follow')
 assert.equal(await p.locator('#plot-follow').textContent(),'Live')
 assert.notEqual(await p.locator('#plot-seconds').textContent(),cursor)
 const [download]=await Promise.all([p.waitForEvent('download'),tap('#plot-export')])
 assert.equal(download.suggestedFilename(),'Perilune-Jupiter-entry.csv')
 const txt=await fs.readFile(await download.path(),'utf8')
 const rows=txt.trim().split('\n')
 assert.ok(rows.length>4)
 assert.ok(rows[1].startsWith('jupiter,0,0,1028600,'))
 await inPanel('close')
 await p.waitForSelector('#panel',{state:'hidden'})
 assert.deepEqual(errors,[])
 console.log('PASS mobile hosted Jupiter entry, history, live tracking and',rows.length-1,'downloaded samples')
}catch(e){
 console.error(e);await shot('chart-public-error').catch(()=>{});process.exitCode=1
}finally{await browser.close()}
