// Local WebGL regression. Run with Vite on port 5178. MOBILE=1 taps the
// controls on a phone viewport. TEST_ENGINE=webkit selects Playwright WebKit.
import assert from 'node:assert/strict'
import {studio} from './studio.mjs'

const touch=!!process.env.MOBILE
const width=Number(process.env.W)||(touch?390:980)
const height=Number(process.env.H)||(touch?844:640)
const tag='test-tess-'+(process.env.TEST_ENGINE||'chromium')+'-'+width+'-'
const {browser,p,errors,shot}=await studio({width,height,touch,quality:process.env.Q||'high'})
const press=selector=>{
 const button=p.locator(selector).filter({visible:true}).first()
 return touch?button.tap():button.click()
}
const choose=action=>press('#panel [data-action="'+action+'"]')
const deck=action=>press('#fall-deck .fall-actions [data-action="'+action+'"]')
const shown=selector=>p.locator(selector).isVisible()
const words=selector=>p.locator(selector).textContent()
const worlds=['Earth','Miller','Mann','Edmunds']

// Only drive the normal animation clock. All flight changes, selections,
// camera actions and playback commands below come from browser input.
async function frame(seconds=0,name){
 const state=await p.evaluate(seconds=>{
  const {flight:f,view,controls,hud}=window
  while(seconds>1e-8){
   const dt=Math.min(.25,seconds)
   controls.frame(dt)
   seconds-=dt
  }
  view.draw(f,1)
  hud.update(true)
  document.querySelector('#toast').hidden=true
  const fall=f.falling,t=f.tesseract
  return {body:f.d.id,phase:f.phase,paused:f.paused,age:fall?.age,crossed:fall?.crossed,
   radius:fall?.radiusRs,properTime:fall?.properTime,done:fall?.done,epoch:f.e.time,
   projection:t?.age,angle:t?.angle,echo:t?.echo,inside:t?.inside,travel:t?.travel,yaw:view.rig.yaw,zoom:view.rig.zoom}
 },seconds)
 if(name){
  await shot(tag+name)
  console.log(name,state.phase,state.age,state.angle)
 }
 assert.deepEqual(errors,[])
 return state
}

try{
 await p.evaluate(()=>{if(hud.clean)hud.toggle()})
 await press('#home')
 await choose('start/gargantua')
 assert.equal((await frame()).body,'gargantua')
 await press('#hole-route')
 await choose('begin-fall')
 const start=await frame(4)
 assert.ok(start.age>=0&&start.age<4&&!start.crossed)
 const crossing=await frame(32.25-start.age,'01-horizon')
 assert.ok(crossing.crossed&&crossing.radius<1&&!crossing.done)
 assert.equal(await shown('#echo-tools'),false)
 const bridge=await frame(51.5-crossing.age,'02-transition')
 assert.ok(!bridge.done&&bridge.projection===undefined)
 const end=await frame(.5)
 assert.equal(end.age,52)
 assert.ok(end.done&&!end.paused&&end.projection===0)
 assert.equal(end.phase,'Tesseract')
 assert.equal(await words('#fall-status'),'Tesseract')
 assert.ok(await shown('#echo-tools')&&await shown('#echo-replay'))
 assert.ok(!await shown('.fall-values')&&!await shown('#panel'))
 assert.deepEqual(await p.locator('#echo-stops button').allTextContents(),worlds)
 await frame(5.5)

 for(const [i,world] of worlds.entries()){
  await press('#echo-stops [data-action="echo/'+i+'"]')
  const s=await frame(2.5,'03-'+world)
  assert.equal(s.echo,i)
  assert.equal(s.angle,90*i)
  assert.equal(await words('#echo-stops [aria-pressed="true"]'),world)
  assert.equal(await words('#echo-angle'),90*i+'°')
  assert.ok((await words('#fall-observer')).includes(world))
  assert.equal(s.epoch,end.epoch)
  assert.equal(s.properTime,end.properTime)
 }

 const range=p.locator('#echo-range')
 const b=await range.boundingBox()
 const x=b.x+b.width*.28,y=b.y+b.height*.5
 if(touch)await p.touchscreen.tap(x,y)
 else{
  await p.mouse.move(b.x+b.width*.75,y)
  await p.mouse.down()
  await p.mouse.move(x,y,{steps:5})
  await p.mouse.up()
 }
 const scrub=await frame(0,'04-scrub')
 assert.ok(scrub.paused&&scrub.angle>80&&scrub.angle<122)
 assert.ok(Math.abs(scrub.angle-Number(await range.inputValue()))<.11)
 assert.equal(await words('#echo-angle'),Math.round(scrub.angle)+'°')
 assert.equal((await frame(1)).projection,scrub.projection)
 assert.equal(await p.locator('#pause').getAttribute('aria-label'),'Resume')
 await press('#pause')
 const playing=await frame(1)
 assert.ok(!playing.paused&&playing.angle>scrub.angle)

 await p.mouse.move(width*.46,height*.41)
 await p.mouse.down()
 await p.mouse.move(width*.68,height*.5,{steps:4})
 await p.mouse.up()
 assert.notEqual((await frame(0,'05-look')).yaw,playing.yaw)
 await deck('recenter')
 const center=await frame()
 assert.equal(center.yaw,0)
 assert.equal(center.zoom,1)
 assert.equal(await words('#fall-camera span'),'Inside')
 await deck('change-camera')
 await p.waitForFunction(()=>view.ending?.uniforms?.ready?.value===1)
 const interior=await frame(3.2,'05-interior')
 assert.ok(interior.inside&&interior.travel===1)
 assert.equal(interior.epoch,end.epoch)
 assert.equal(await words('#fall-camera span'),'Outside')
 await press('#pause')
 await deck('change-camera')
 const exterior=await frame(.5)
 assert.ok(exterior.paused&&!exterior.inside&&exterior.travel===0)
 assert.equal(exterior.angle,interior.angle)
 await press('#pause')
 await deck('fall-info')
 assert.ok((await words('#panel')).includes('fictional'))
 await choose('computer')
 await p.locator('#chat-input').fill('Show Mann')
 await press('#chat-send')
 const projection=await frame(2.5)
 assert.equal(projection.echo,2)
 assert.equal(projection.angle,180)
 assert.equal(projection.epoch,end.epoch)
 await deck('fall-info')
 await choose('computer')
 await choose('sample/Go inside')
 const viaComputer=await frame(2.8)
 assert.ok(viaComputer.inside&&viaComputer.travel===1)
 assert.equal(viaComputer.epoch,end.epoch)

 await press('#echo-replay')
 const replay=await frame(4)
 assert.ok(!replay.paused&&replay.age>=0&&replay.age<4&&!replay.done)
 assert.ok(await shown('.fall-values')&&!await shown('#echo-tools'))
 await deck('time')
 await choose('skip-tesseract')
 const skip=await frame(6,'06-skip')
 assert.ok(skip.done&&!skip.paused&&skip.projection===6&&!skip.inside&&skip.travel===0)
 assert.equal(skip.radius,end.radius)
 assert.equal(skip.properTime,end.properTime)
 assert.ok(await shown('#echo-tools'))

 await deck('scenario')
 await choose('start/earth')
 const home=await frame(.25,'07-return')
 assert.equal(home.body,'earth')
 assert.equal(home.projection,undefined)
 assert.equal(await words('#location-name'),'Earth orbit')
 assert.ok(await shown('#talk')&&!await shown('#fall-hud'))
 assert.deepEqual(errors,[])
 console.log('Tesseract arrival, projections, rotation, playback, inside and outside camera, replay, skip and return passed.')
}catch(e){
 await shot(tag+'failure').catch(()=>{})
 throw e
}finally{await browser.close()}
