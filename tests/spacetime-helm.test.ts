import assert from 'node:assert/strict'
import test from 'node:test'
import {Vector3} from 'three'
import {gamepadInput,Helm,maxSpeed} from '../src/expedition/spacetime/helm'

const zeroPad=()=>({axes:[0,0,0,0],buttons:[]})
function pad(axes:number[],values:number[]=[]):Pick<Gamepad,'axes'|'buttons'>{
 return {axes,buttons:values.map(value=>({value,pressed:value>=.5,touched:value>0}))}
}
function run(helm:Helm,seconds:number,fps:number,u=0){
 const dt=1/fps
 for(let i=0;i<Math.round(seconds*fps);i++)u=helm.drive(dt,u)
 return u
}
function close(actual:number,expected:number,tolerance=1e-5,message=''){
 assert.ok(Math.abs(actual-expected)<=tolerance,`${message} expected ${expected}, got ${actual}`)
}

test('helm thrust advances the crossing and positive/negative controls reverse motion',()=>{
 const helm=new Helm()
 helm.keys.add('ShiftLeft')
 const forward=run(helm,2,60)
 assert.ok(forward>0)
 assert.ok(helm.velocity.z>maxSpeed*.9)
 close(helm.velocity.x,0)
 close(helm.velocity.y,0)
 assert.equal(helm.thrust,1)

 helm.keys.clear();helm.keys.add('ControlLeft')
 const reversed=run(helm,3.5,60,forward)
 assert.ok(helm.throttle<-.99)
 assert.ok(helm.thrust<-.99)
 assert.ok(helm.velocity.z<-.9*maxSpeed)
 assert.ok(reversed<forward)
})

test('lateral and vertical translation create real off-axis velocity and position',()=>{
 const helm=new Helm()
 helm.keys.add('KeyL');helm.keys.add('KeyI')
 const u=run(helm,1.2,60)
 assert.ok(helm.velocity.x>.05)
 assert.ok(helm.velocity.y>.05)
 close(helm.velocity.z,0)
 assert.ok(helm.x>.1)
 assert.ok(helm.y>.1)
 close(u,0)
})

test('roll changes attitude and reversing roll input unwinds it',()=>{
 const helm=new Helm()
 helm.keys.add('KeyQ')
 run(helm,.55,60)
 const upAfterLeft=new Vector3(0,1,0).applyQuaternion(helm.q)
 const rollAfterLeft=Math.atan2(-upAfterLeft.x,upAfterLeft.y)
 assert.ok(rollAfterLeft>.4)

 helm.keys.clear();helm.keys.add('KeyE')
 run(helm,.55,60)
 const upAfterReverse=new Vector3(0,1,0).applyQuaternion(helm.q)
 const rollAfterReverse=Math.atan2(-upAfterReverse.x,upAfterReverse.y)
 assert.ok(rollAfterReverse<rollAfterLeft-.3)
 assert.ok(rollAfterReverse>-.2)
})

test('gamepad axes use a deadzone, signed controls, clamps and momentary boost',()=>{
 assert.deepEqual(gamepadInput(),{yaw:0,pitch:0,roll:0,across:0,vertical:0,power:0,boost:false})
 assert.deepEqual(gamepadInput(pad([.159,-.159,.16,-.16])),
  {yaw:0,pitch:0,roll:0,across:0,vertical:0,power:0,boost:false})
 const input=gamepadInput(pad([.58,-.58,-.58,.58],[.8,0,0,0,.75,.1,.2,.9]))
 close(input.yaw,.5);close(input.pitch,.5);close(input.across,-.5);close(input.vertical,-.5)
 close(input.roll,.65);close(input.power,.7);assert.equal(input.boost,true)
 const clamped=gamepadInput(pad([2,-2,2,-2]))
 assert.deepEqual([clamped.yaw,clamped.pitch,clamped.across,clamped.vertical],[1,1,1,1])

 const helm=new Helm()
 helm.drive(1/60,0,input)
 assert.equal(helm.boost,true)
 helm.drive(1/60,0,gamepadInput(zeroPad()))
 assert.equal(helm.boost,false)
})

test('release drops held input while cut also zeros thrust, motion and rotation',()=>{
 const helm=new Helm()
 helm.keys.add('ShiftLeft');helm.keys.add('KeyD');helm.keys.add('Space')
 helm.stickX=.4;helm.stickY=-.2
 helm.drive(.15,0)
 assert.ok(helm.throttle>0)
 assert.ok(helm.velocity.lengthSq()>0)
 assert.ok(helm.omega.lengthSq()>0)
 assert.equal(helm.boost,true)

 const throttle=helm.throttle,velocity=helm.velocity.clone(),omega=helm.omega.clone()
 helm.release()
 assert.equal(helm.keys.size,0)
 assert.equal(helm.stickX,0);assert.equal(helm.stickY,0)
 assert.equal(helm.boost,false)
 assert.equal(helm.throttle,throttle)
 assert.deepEqual(helm.velocity,velocity)
 assert.deepEqual(helm.omega,omega)

 helm.cut()
 assert.equal(helm.throttle,0);assert.equal(helm.thrust,0)
 assert.equal(helm.velocity.length(),0);assert.equal(helm.omega.length(),0)
 assert.equal(helm.keys.size,0);assert.equal(helm.boost,false)
 run(helm,.5,60)
 assert.equal(helm.velocity.length(),0)
 assert.equal(helm.thrust,0)
})

test('the 120 Hz internal step keeps controls stable at common display rates',()=>{
 const results=[30,60,120].map(fps=>{
  const helm=new Helm()
  for(const key of ['KeyD','KeyS','KeyL','KeyI','ShiftLeft'])helm.keys.add(key)
  const u=run(helm,2.4,fps)
  return {helm,u}
 })
 const ref=results[0]
 for(const sample of results.slice(1)){
  close(sample.u,ref.u,1e-6,'course position')
  close(sample.helm.x,ref.helm.x,1e-6,'x position')
  close(sample.helm.y,ref.helm.y,1e-6,'y position')
  close(sample.helm.throttle,ref.helm.throttle,1e-9,'throttle')
  close(sample.helm.velocity.distanceTo(ref.helm.velocity),0,1e-6,'velocity difference')
  close(sample.helm.q.angleTo(ref.helm.q),0,1e-6,'attitude difference')
 }
})

test('transverse view limits clamp in both directions and allow travel back inward',()=>{
 for(const [keys,edge] of [[['KeyL','KeyI'],1],[['KeyJ','KeyK'],-1]] as const){
  const helm=new Helm()
  for(const key of keys)helm.keys.add(key)
  run(helm,8,60)
  close(helm.x,edge,1e-12,'x edge')
  close(helm.y,edge,1e-12,'y edge')
  close(helm.velocity.x,0,1e-12,'x velocity at edge')
  close(helm.velocity.y,0,1e-12,'y velocity at edge')
  helm.keys.clear()
  helm.keys.add(edge>0?'KeyJ':'KeyL');helm.keys.add(edge>0?'KeyK':'KeyI')
  run(helm,.35,60)
  assert.ok(edge>0?helm.x<1&&helm.y<1:helm.x>-1&&helm.y>-1)
 }
})

test('takeovers preserve a unit quaternion and center clears pilot state',()=>{
 const helm=new Helm()
 helm.rotate(1.2,-.8,2.1)
 for(let i=0;i<600;i++)helm.rotate(.017,-.009,.011)
 close(helm.q.length(),1,1e-12,'normalized rotation')
 helm.keys.add('ShiftLeft');run(helm,.2,60)
 helm.center(-2.2,.73)
 close(helm.q.length(),1,1e-12,'normalized center takeover')
 assert.equal(helm.x,0);assert.equal(helm.y,0)
 assert.equal(helm.throttle,0);assert.equal(helm.thrust,0)
 assert.equal(helm.velocity.length(),0);assert.equal(helm.omega.length(),0)
 close(helm.yaw,-2.2,1e-12)
 close(helm.pitch,.73,1e-12)
})

test('course direction changes sign at route ends even while rolled inverted',()=>{
 const helm=new Helm()
 assert.ok(helm.course(.25).z>0)
 assert.ok(helm.course(1.25).z<0)
 assert.ok(helm.course(.25,true).z<0)
 assert.ok(helm.course(-.25,true).z>0)

 helm.rotate(0,0,Math.PI)
 assert.ok(helm.course(.25).z>0)
 assert.ok(helm.course(1.25).z<0)
})

test('shared pilot views restore the precise attitude and offsets with engines cut',()=>{
 const ship=new Helm()
 ship.rotate(.69,.31,-1.7)
 ship.x=.45;ship.y=-.611;ship.w=.783
 const target=new Helm()
 target.keys.add('Space')
 target.drive(.5,.4)
 assert.ok(target.restorePose(ship.pose()))
 assert.ok(target.q.angleTo(ship.q)<.000001)
 close(target.w,ship.w)
 assert.deepEqual([target.x,target.y,target.speed,target.throttle,target.thrust,target.keys.size],[ship.x,ship.y,0,0,0,0])
 const previous=target.pose()
 for(const invalid of [null,'','1,0,0,0,1','1,0,0,0,1,1','0,0,0,0,0,0','1,0,0,0,0,1,0,0','1,0,0,0,0,1,1.1',',0,0,0,0,1','-2,0,0,0,0,1','NaN,0,0,0,0,1','0,0,Infinity,0,0,1']){
  assert.equal(target.restorePose(invalid),false)
  assert.equal(target.pose(),previous)
 }
})

test('the fourth position is independently reversible without advancing the crossing',()=>{
 const ship=new Helm()
 ship.keys.add('BracketRight')
 const u=run(ship,1,60,.55)
 close(u,.55)
 close(ship.w,.74)
 close(ship.speed,0)
 run(ship,1,60,u);close(ship.w,1)
 ship.keys.clear();ship.keys.add('BracketLeft')
 run(ship,3,60,u);close(ship.w,-1)
 ship.cut();close(ship.w,-1)
 ship.center();close(ship.w,0)
})

test('two-finger camera translation respects roll, clamps position and cancels symmetric pinches',()=>{
 const ship=new Helm()
 let u=ship.slide(.12,-.14,.42)
 close(u,.42);close(ship.x,.12);close(ship.y,-.14)
 u=ship.slide(-.12,.14,u)
 close(ship.x,0);close(ship.y,0)
 ship.rotate(0,0,Math.PI/2)
 u=ship.slide(.17,0,u)
 close(ship.x,0);close(ship.y,.17);close(u,.42)
 ship.center(Math.PI/2,0)
 close(ship.slide(1,0,.42),.17)
 close(ship.slide(-1,0,.99),1)
 ship.center()
 close(ship.slide(-4,5,.3),.3)
 close(ship.x,-1);close(ship.y,1)
})
