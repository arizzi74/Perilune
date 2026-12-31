// Exercise actual controls and sample the composited view of the protected game.
// Run against the published game. Set MOBILE=1 for touch controls.
import assert from 'node:assert/strict'
import sharp from 'sharp'
import {pilot} from './browser.mjs'

const touch=!!process.env.MOBILE
const width=Number(process.env.W)||(touch?390:1280),height=Number(process.env.H)||(touch?844:720)
const {browser,p,errors,open,shot}=await pilot({width,height,touch,quality:process.env.Q||'auto'})
const tag=process.env.TAG||'live-lich-'+(touch?'phone':'desktop')
p.setDefaultTimeout(180000)
async function hit(selector){
 const el=p.locator(selector).filter({visible:true}).first()
 await (touch?el.tap():el.click())
 console.log('Selected',selector)
}
const act=name=>hit('[data-action="'+name+'"]')
const failures=[]
async function check(name){
 await p.waitForTimeout(500)
 const png=await shot(tag+'-'+name)
 const {data,info}=await sharp(png).removeAlpha().raw().toBuffer({resolveWithObject:true})
 let white=0,dark=0,blue=0
 const n=info.height*info.width
 for(let i=0;i<data.length;i+=3){
  const r=data[i],g=data[i+1],b=data[i+2]
  if(Math.min(r,g,b)>220)white++
  if((r*2+g*7+b)<650)dark++
  if(b>205&&b>r+55&&g>100)blue++
 }
 console.log(name,{whitePct:+(100*white/n).toFixed(2),darkPct:+(100*dark/n).toFixed(2),blue})
 if(white>n*.1||dark<n*.45||blue<20)failures.push(name)
}
async function arrive(name){
 await p.waitForFunction(t=>document.querySelector('#location-name')?.textContent===t+' orbit',name)
 console.log('Arrived',name)
 await p.waitForSelector('#flight-program',{state:'hidden'})
}
try{
 await open()
 console.log('Ready',width,height)
 assert.ok(await p.evaluate(()=>!window.flight&&!window.controls?.action))
 await act('atlas')
 await act('system/pulsar')
 const altitude=p.locator('#altitude')
 assert.equal(await altitude.getAttribute('max'),'9500000')
 await altitude.fill('1000000')
 assert.equal(await altitude.inputValue(),'1000000')
 await act('engage')
 await arrive('Lich')
 const km=Number((await p.locator('#alt').innerText()).replaceAll(',',''))
 assert.ok(Math.abs(km-1000000)<2,'Expected 1,000,000 km altitude, got '+km)
 console.log('Orbit km',km)
 await check('million-chase')
 await act('camera')
 await act('view/target')
 await check('million-target')
 await act('atlas')
 await act('system/pulsar')
 await act('choose/draugr')
 await act('engage')
 await arrive('Draugr')
 await hit('#target')
 await act('choose/lich')
 await act('select')
 assert.equal(await p.locator('#target-name').textContent(),'Lich')
 await act('camera')
 await act('view/target')
 await check('draugr-target')
 assert.deepEqual(errors,[])
 assert.deepEqual(failures,[])
 console.log('PASS Lich navigation and views',width,height)
}catch(error){
 await shot(tag+'-failure').catch(()=>{})
 throw error
}finally{await browser.close()}
