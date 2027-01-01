// Real camera links and tablet controls, independent of the dev globals.
import {pilot} from './browser.mjs'
import {strict as assert} from 'node:assert'
import {mkdirSync} from 'node:fs'

const local=process.env.LOCAL==='1',name=local?'dev':process.env.TEST_BASE?'stage':'public'
const {p,errors,browser,base,shot}=await pilot({width:390,height:844,local,touch:true,quality:'low'})
const path='polar/'+name+'-'+(process.env.TEST_ENGINE||'chromium')
mkdirSync('checks/polar',{recursive:true})
const tap=s=>p.locator(s).filter({visible:true}).first().tap()
const see=async(s,text)=>{
 const element=p.locator(s).filter({hasText:text})
 await element.waitFor({state:'visible'})
 assert.equal((await element.innerText()).trim(),text)
}
const leave=async()=>{
 await tap('#weather-strip [data-action="view/chase"]')
 await p.locator('#weather-strip').waitFor({state:'hidden'})
 assert.equal(await p.locator('#polar-spot').isVisible(),false)
}
const api=[]
try{
 p.on('request',r=>{if(/\/api\//.test(new URL(r.url()).pathname))api.push(r.url())})
 await p.goto(base+'?aurora=jupiter&moon=io&pole=south',{waitUntil:'domcontentloaded'})
 await p.locator('#boot').waitFor({state:'detached'})
 await see('#polar-side span','South')
 await see('#polar-spot span','Io')
 await see('#weather-name','Jupiter')
 await p.evaluate(()=>document.fonts.ready)
 await shot(path+'-io')
 await tap('#polar-pick')
 await see('#polar-spot span','Europa')
 await tap('#polar-side')
 await see('#polar-side span','North')
 await tap('#polar-band')
 await see('#polar-band span','UV aurora')
 assert.equal(await p.locator('#polar-spot').isVisible(),false)
 await tap('#polar-band')
 await see('#polar-band span','Daylight')
 await leave()
 console.log('Direct camera, Io and Europa, both poles and daylight passed')
 await tap('#type')
 await p.locator('#chat-input').fill('Show me the auroral footprint of Callisto')
 await tap('#chat-send')
 await see('#polar-spot span','Callisto')
 await shot(path+'-callisto')
 await leave()
 assert.deepEqual(api,[])
 assert.deepEqual(errors,[])
 console.log('PASS onboard computer, Callisto, return to flight, zero API requests')
}catch(error){
 await shot(path+'-issue').catch(()=>{})
 throw error
}finally{await browser.close()}
