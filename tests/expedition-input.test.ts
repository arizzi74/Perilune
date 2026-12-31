import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Mapper,normalize} from '../src/expedition/equipment/inputs'
import {attitude} from '../src/expedition/equipment/gyro'
import {RAD} from '../src/sim/math'

const fixture=()=>({id:'Lab stick',index:0,axes:[0,0,0,0],buttons:Array.from({length:16},()=>({pressed:false,value:0}))})
test('analog flight controls are insensitive inside the configured dead zone',()=>{
 const p=new Mapper(),pad=fixture()
 assert.equal(normalize(NaN),0)
 assert.equal(normalize(.10),0)
 assert.equal(normalize(1),1)
 assert.equal(normalize(-1),-1)
 pad.axes=[.13,.09,.11,.08];p.use(pad)
 assert.ok(p.armed)
 pad.axes=[1,-1,.4,.6];p.use(pad)
 assert.deepEqual(p.axes.toArray(),[-1,-1,0])
 assert.ok(p.look.x>.1&&p.look.y>.3)
 pad.buttons[5].value=1;pad.buttons[12].value=.65;p.use(pad)
 assert.equal(p.axes.z,-1)
 assert.equal(p.travel.y,.65)
})
test('a hot throttle on connection or a device switch cannot fire a thruster',()=>{
 const p=new Mapper(),pad=fixture()
 pad.buttons[7]={pressed:true,value:1}
 for(let i=0;i<20;i++)p.use(pad)
 assert.ok(!p.armed);assert.equal(p.throttle,undefined)
 pad.buttons[7]={pressed:false,value:0};p.use(pad)
 assert.ok(p.armed)
 pad.buttons[7]={pressed:true,value:1};p.use(pad)
 assert.equal(p.throttle,1)
 pad.index=7;p.use(pad)
 assert.ok(!p.armed);assert.equal(p.throttle,undefined)
})
test('a signed HOTAS axis, cut latch and button edges are stable',()=>{
 const p=new Mapper(),pad=fixture()
 p.configure('stick')
 pad.axes[3]=-1;p.use(pad)
 assert.equal(p.throttle,undefined)
 pad.axes[3]=1;p.use(pad);assert.ok(p.armed)
 pad.axes[3]=0;p.use(pad)
 assert.ok(Number(p.throttle)>.3&&Number(p.throttle)<.5)
 pad.buttons[1]={value:1,pressed:true}
 assert.deepEqual(p.use(pad),['cut'])
 assert.equal(p.throttle,undefined)
 assert.deepEqual(p.use(pad),[])
 assert.ok(!p.armed)
 pad.axes[3]=1;pad.buttons[1]={value:0,pressed:false}
 p.use(pad);pad.axes[3]=-.2
 p.use(pad);assert.ok(Number(p.throttle)>.4)
 pad.axes[3]=1;p.use(pad);assert.equal(p.throttle,0)
 p.use(pad);assert.equal(p.throttle,undefined)
})
test('gyro orientation stays unit length and crosses compass north continuously',()=>{
 const near=attitude(359,81,-2,90),after=attitude(1,81,-2,90)
 assert.ok(Math.abs(near.angleTo(after)-2*RAD)<1e-10)
 for(const screen of [0,90,-90,180]){
  const pose=attitude(31,80,40,screen)
  assert.ok(Math.abs(pose.length()-1)<1e-10)
  const relative=pose.clone().invert().multiply(pose)
  assert.ok(Math.abs(relative.w-1)<1e-10)
 }
})
