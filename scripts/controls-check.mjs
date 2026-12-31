import {pilot} from './browser.mjs'
import assert from 'node:assert/strict'
import {mkdirSync} from 'node:fs'
const {p,errors,browser,base,shot}=await pilot({width:390,height:844,local:true,quality:'low',touch:true})
mkdirSync('checks/controls',{recursive:true})
try{
 await p.addInitScript(()=>{
  const raf=window.requestAnimationFrame;window.requestAnimationFrame=fn=>fn.name==='animate'?0:raf(fn)
  const pad=window.testPad={id:'Input test joystick',index:0,connected:true,axes:[0,0,0,0],buttons:Array.from({length:17},()=>({pressed:false,value:0}))}
  Object.defineProperty(navigator,'getGamepads',{value:()=>pad.connected?[pad]:[]})
 })
 await p.goto(base+'?expedition=director')
 await p.waitForFunction(()=>window.view?.ready&&!document.querySelector('#boot'),null,{polling:100})
 await p.evaluate(()=>{controls.exp.tick(.01);controls.exp.choose('gamepad');controls.exp.tick(.01)})
 await p.locator('#ex-hardware').scrollIntoViewIfNeeded()
 await shot('controls/phone')
 const values=await p.evaluate(()=>{
  controls.exp.close()
  const x=controls.exp.equipment
  const run=()=>{controls.exp.tick(.05);controls.frame(.05);return [flight.s.throttle,flight.axes.x,x.pad.armed]}
  testPad.buttons[7].value=1
  const one=run()
  testPad.buttons[7].value=0
  const two=run()
  testPad.axes[1]=.9
  testPad.buttons[7].value=.95
  const three=run()
  testPad.connected=false
  const four=run()
  return {one,two,three,four}
 })
 console.log('Controller interlock',values)
 assert.deepEqual(values.one,[0,0,false]);assert.deepEqual(values.two,[0,0,true])
 assert.ok(values.three[0]>.8&&values.three[1]>.6)
 assert.deepEqual(values.four,[0,0,false])
 const motion=await p.evaluate(async()=>{
  const g=controls.exp.equipment.gyro
  if(!g.available)return -1
  if(DeviceOrientationEvent.requestPermission)DeviceOrientationEvent.requestPermission=async()=>'granted'
  await g.toggle()
  const update=a=>window.dispatchEvent(Object.assign(new Event('deviceorientation'),{alpha:a,beta:78,gamma:1}))
  update(52);update(84)
  const cam=view.rig.camera,c=cam.quaternion.clone()
  g.frame(cam,.1)
  g.stop()
  return c.angleTo(cam.quaternion)
 })
 console.log('Sensor rotation',motion)
 if(motion!==-1)assert.ok(motion>.47&&motion<.6)
 assert.deepEqual(errors,[])
}finally{await browser.close()}
