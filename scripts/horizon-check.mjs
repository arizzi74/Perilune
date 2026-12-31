// Local deterministic WebGL regression. Run with npm run dev -- --port 5178.
import assert from 'node:assert/strict'
import {studio} from './studio.mjs'
const touch=!!process.env.MOBILE,small=!!process.env.TINY
const width=Number(process.env.W)||(touch?small?320:390:1280)
const height=Number(process.env.H)||(touch?small?568:844:800)
const id=process.env.HOLE==='cygnus'?'cygnus':'quasar'
const {browser,p,errors,shot}=await studio({width,height,quality:touch?'auto':'high',touch})
const prefix='fall-'+id+'-'+width+'-'
const press=async sel=>{
 const el=p.locator(sel).filter({visible:true}).first()
 await el.scrollIntoViewIfNeeded()
 const covered=await el.evaluate(button=>{
  const b=button.getBoundingClientRect()
  const front=document.elementFromPoint(b.x+b.width/2,b.y+b.height/2)
  return button.contains(front)?null:front?.outerHTML?.slice(0,120)
 })
 assert.ok(!covered,sel+' is occluded by '+covered)
 if(touch)await el.tap()
 else await el.click()
}
const act=name=>press('[data-action="'+name+'"]')
const render=async(seconds=0)=>{
 return await p.evaluate(seconds=>{
  const {flight:f,controls:c,hud:h,view:v}=window
  while(seconds>1e-8){
   c.frame(Math.min(.25,seconds))
   seconds-=.25
  }
  v.draw(f,1)
  h.update(true)
  document.querySelector('#toast').hidden=true
  const p=f.falling
  return {id:f.d.id,phase:f.phase,lap:!!f.lap,rate:f.actualRate,angle:f.orbitPhase,
   heading:document.querySelector('#fall-status').innerText,inside:p?.crossed,age:p?.age,
   hullLost:p?.hullLost,done:p?.done,radius:p?.radiusRs,paused:f.paused,playback:f.playback,panel:c.panels.name,
   mode:v.rig.mode,map:h.map}
 },seconds)
}
const frame=async (name,seconds=0)=>{
 const state=await render(seconds)
 await shot(prefix+name)
 console.log(name,JSON.stringify(state))
 return state
}
try{
 await p.evaluate(id=>{
  if(hud.clean)hud.toggle()
  controls.action('start/'+id)
 },id)
 const origin=await frame('01-orbit')
 assert.equal(origin.id,id)
 if(id==='quasar'){
  await press('#watch-orbit')
  const lap=await frame('02-watch',8)
  assert.ok(lap.lap&&lap.angle>47&&lap.angle<49)
  await act('map')
  await p.evaluate(()=>{controls.frame(.2);controls.map.draw(true)})
  await shot(prefix+'02-map')
  await press('#map-watch')
  await press('#map-random')
  assert.ok(await p.locator('#map-go').isEnabled())
  await shot(prefix+'02-random')
  await press('#map-cancel')
  await act('flight')
  assert.equal((await render(.01)).rate,1)
 }
 await press('#hole-route')
 assert.equal((await frame('03-plan')).panel,'horizon')
 await act('begin-fall')
 // A map command during insertion must not hide the free-fall display.
 await p.evaluate(()=>controls.action('map'))
 const fall=await frame('04-flight',4)
 assert.ok(!fall.map&&fall.age>=0&&fall.age<4)
 await press('#pause')
 const frozen=await render(1)
 assert.equal(frozen.age,fall.age)
 assert.ok(await p.locator('#fall-mic').isVisible())
 await press('#fall-camera')
 assert.equal((await render(.01)).mode,'cockpit')
 await press('#fall-camera')
 assert.equal((await render(.01)).mode,'orbit')
 const yaw=await p.evaluate(()=>view.rig.yaw)
 await p.mouse.move(width*.5,height*.45)
 await p.mouse.down()
 await p.mouse.move(width*.66,height*.48,{steps:4})
 await p.mouse.up()
 assert.notEqual(await p.evaluate(()=>view.rig.yaw),yaw)
 await press('#fall-deck [data-action="recenter"]')
 assert.equal(await p.evaluate(()=>view.rig.yaw),0)
 await press('#fall-camera')
 assert.equal((await render(.01)).mode,'chase')
 await press('#pause')
 await press('#fall-deck [data-action="time"]')
 await act('playback/2')
 const approach=await frame('05-near',(25-fall.age)/2)
 assert.equal(approach.playback,2)
 assert.equal(approach.inside,false)
 assert.equal(approach.hullLost,id==='cygnus')
 await press('#fall-deck [data-action="fall-info"]')
 assert.equal((await frame('06-data')).panel,'fall-info')
 await press('#panel [data-action="close"]')
 const crossing=await frame('07-crossed',3.55)
 assert.ok(crossing.inside&&crossing.radius<1)
 assert.equal(crossing.heading,'Event horizon crossed')
 const inside=await frame('08-interior',5)
 assert.ok(inside.radius<.5)
 const end=await frame('09-end',6)
 assert.ok(end.paused&&end.done&&end.panel==='ended')
 await act('replay-fall')
 const replay=await render(4)
 assert.ok(!replay.paused&&replay.age>=0&&!replay.done)
 await press('#fall-deck [data-action="scenario"]')
 await act('start/earth')
 const home=await render(.1)
 assert.equal(home.id,'earth')
 assert.equal(await p.locator('#fall-hud').isVisible(),false)
 assert.deepEqual(errors,[])
 console.log('Free-fall browser checks passed')
}finally{await browser.close()}
