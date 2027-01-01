// Exercise the real prediction worker and touch controls. The dev harness
// steps the regular flight integrator without drawing every frame of reentry.
import {pilot} from './browser.mjs'
import {strict as assert} from 'node:assert'
import {mkdirSync} from 'node:fs'
import sharp from 'sharp'

const mobile=process.env.MOBILE==='1',name=process.env.TEST_ENGINE||'chromium'
const size=mobile?{width:390,height:844}:{width:1376,height:840}
const {p,errors,browser,base,shot}=await pilot({...size,local:true,touch:mobile,quality:'low'})
const path='burn/'+name+(mobile?'-mobile':'-desktop')
mkdirSync('checks/burn',{recursive:true})
const tap=s=>p.locator(s).filter({visible:true}).first()[mobile?'tap':'click']()
const pick=k=>tap('[data-burn="'+k+'"]')
const change=(key,v)=>p.locator('#bn-'+key).fill(String(v))
const value=key=>p.locator('[data-value="'+key+'"]').textContent()
const readout=()=>p.locator('#bn-status').innerText()
const ready=async(state='ready')=>{
 await p.locator('#burn-planner[open]:not([data-state="busy"])').waitFor()
 assert.equal(await p.locator('#burn-planner').getAttribute('data-state'),state,await readout())
}
const shotPlot=async()=>{
 const png=await p.locator('#bn-plot').evaluate(canvas=>canvas.toDataURL())
 const bytes=Buffer.from(png.split(',')[1],'base64'),stats=await sharp(bytes).stats()
 assert.ok(stats.channels[2].stdev>8)
 return bytes
}
const assertNotArmed=async()=>assert.deepEqual(await p.evaluate(()=>[flight.ap,flight.time,flight.s.throttle]),[false,0,0])
const open=async key=>{
 await p.goto(base+'?burn='+key,{waitUntil:'domcontentloaded'})
 await p.locator('#boot').waitFor({state:'detached'})
 await ready(key==='entry'?'warning':'ready')
}
const api=[]
try{
 p.on('request',r=>{if(/\/api\//.test(new URL(r.url()).pathname))api.push(r.url())})
 await p.addInitScript(()=>{const raf=window.requestAnimationFrame;window.requestAnimationFrame=fn=>fn.name==='animate'?0:raf(fn)})
 await open('raise')
 await p.evaluate(()=>document.fonts.ready)
 await assertNotArmed()
 assert.equal(await value('total'),'50.00 m/s')
 console.log('Initial plan',await value('pre-ap'),await value('post-ap'),await value('mass'))
 await shot(path+'-raise')
 const plot=await shotPlot()
 await pick('side')
 assert.ok(!plot.equals(await shotPlot()))
 await pick('fit')
 await pick('oblique')
 await pick('in')
 assert.ok(!plot.equals(await shotPlot()))
 await pick('out')
 await pick('fit')
 await pick('explain')
 assert.equal(await p.locator('#bn-help').isVisible(),true)
 await pick('explain')
 const widths=[[320,568],[350,690],[360,780],[375,812],[390,844],[430,916],[565,320],[640,340],[751,390],[768,1024],[820,390],[935,670],[1161,760],[1280,720],[1396,870]]
 const layout=async()=>{
  for(const [width,height] of widths){
   await p.setViewportSize({width,height})
   const problem=await p.evaluate(()=>{
    const root=document.querySelector('#burn-planner'),main=root.querySelector('main'),fail=[]
    for(const elem of [root,main,...root.querySelectorAll('button,label,.bn-left,.bn-track,.bn-data,.bn-options,header,footer')]){
     const r=elem.getBoundingClientRect()
     if(!r.height||!r.width)continue
     if(r.left< -2||r.right>innerWidth+2||elem.scrollWidth>elem.clientWidth+3)fail.push(elem.dataset.burn||elem.id||elem.className||elem.tagName)
    }
    for(const elem of root.querySelectorAll('header button,footer button,#bn-entry input')){
     const r=elem.getBoundingClientRect()
     if(r.width&&r.height&&!elem.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2)))fail.push('obstructed '+(elem.dataset.burn||elem.tagName))
    }
    return fail
   })
   assert.deepEqual(problem,[],width+'×'+height+' '+problem.join(', '))
  }
  await p.setViewportSize(size)
 }
 await layout()
 console.log(widths.length,'layouts clear')
 if(mobile){
  await pick('move')
  await p.waitForFunction(()=>document.querySelector('[data-burn=move]').textContent==='Chart')
  await shot(path+'-edit')
  await pick('move')
 }
 await pick('preset/tilt')
 await pick('time/minute')
 await ready()
 assert.equal(await p.locator('#bn-normal').inputValue(),'50')
 assert.notEqual(await value('post-inc'),await value('pre-inc'))
 await change('delay','86401')
 await ready('danger')
 await change('delay','60')
 await change('radial','9999999')
 await ready('danger')
 await change('radial','')
 await ready('danger')
 assert.ok(await p.locator('[data-burn="execute"]').isDisabled())
 await pick('reset')
 await change('radial','5,25')
 await pick('reverse/radial')
 assert.equal(await p.locator('#bn-radial').inputValue(),'-5.25')
 await ready()
 await change('radial','0')
 await change('along','-90')
 await change('delay','60')
 await ready('warning')
 assert.match(await readout(),/atmospher/i)
 const review=p.locator('[data-burn=execute]')
 if(!mobile){
  await review.focus()
  await p.keyboard.down('Enter')
  await p.waitForTimeout(600)
  await p.keyboard.down('Enter')
  await p.keyboard.up('Enter')
 }else{
  await review.dblclick({delay:20})
 }
 await assertNotArmed()
 assert.equal((await p.locator('[data-burn=execute] span').innerText()),'Confirm burn')
 await change('normal',2)
 await ready('warning')
 assert.equal((await p.locator('[data-burn=execute] span').innerText()),'Review risk')
 await assertNotArmed()
 await pick('reset')
 await ready()
 await pick('execute')
 assert.deepEqual(await p.evaluate(()=>[flight.ap,flight.s.burn,flight.time]),[true,0,0])
 const result=await p.evaluate(()=>{
  const plan=flight.guidance.burnPlan,fuel=flight.s.prop
  for(let i=0;i<2000&&flight.ap;i++)flight.advance(.05)
  controls.exp.tick(.01);hud.update(true)
  return [plan.phase,plan.delivered,fuel-flight.s.prop,controls.exp.journal.rows[0]?.text]
 })
 assert.equal(result[0],'complete')
 assert.ok(Math.abs(result[1]-50)<.001,JSON.stringify(result))
 assert.ok(Math.abs(result[2]-743)<2)
 assert.match(result[3],/Burn complete/)
 console.log('Independent preview, editing, risk recheck, finite burn, journal',result)
 await open('entry')
 await layout()
 await assertNotArmed()
 assert.equal(await p.locator('#bn-along').inputValue(),'-135')
 await shot(path+'-entry')
 await pick('execute')
 await tap('#bn-entry input')
 assert.match(await readout(),/extra fuel/i)
 assert.equal(await p.locator('[data-burn=execute] span').innerText(),'Review risk')
 await pick('execute')
 await assertNotArmed()
 await pick('execute')
 const outcome=await p.evaluate(()=>{
  const plan=flight.guidance.burnPlan,fuel=flight.s.prop
  let a,handedOff=false
  for(let i=0;i<30000&&flight.ap;i++){
   flight.advance(.083)
   if(!handedOff&&flight.guidance?.mode==='entry'){
    handedOff=true
    a=[flight.time,flight.s.prop,plan.phase,flight.s.primary]
    controls.exp.tick(.01)
   }
  }
  controls.exp.tick(.01);hud.update(true)
  view.draw(flight,.017)
  return {a,handedOff,time:flight.time,burn:fuel-flight.s.prop,landed:flight.s.onGround,contact:flight.lastContact,result:flight.result,water:flight.d.water}
 })
 assert.ok(outcome.handedOff&&outcome.landed&&outcome.water,JSON.stringify(outcome))
 assert.ok(Math.abs(outcome.a[0]-65.56)<.2&&outcome.a[2]==='complete'&&outcome.a[3]==='earth')
 assert.ok(outcome.contact<2&&Math.abs(outcome.time-2539)<30)
 console.log('Automatic handoff after cutoff and recovery',outcome)
 await shot(path+'-splash')
 assert.deepEqual(api,[])
 assert.deepEqual(errors,[])
 console.log('PASS burn planner and guided entry')
}catch(error){
 await shot(path+'-issue').catch(()=>{})
 console.error(await p.locator('#bn-status').allTextContents())
 throw error
}finally{await browser.close()}
