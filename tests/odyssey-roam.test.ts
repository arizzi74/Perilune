import assert from 'node:assert/strict'
import {test} from 'node:test'
import {RoamBook} from '../src/expedition/roam'
import {Flight} from '../src/sim/flight'
import {fromOrbit,transmit} from '../src/odyssey/contact'
import {stageEuropa} from '../src/odyssey/europa'
import {stageMoon,stageSwarm} from '../src/odyssey/stage'
import {ENCLOSURE,SECOND_SUN,lunarAge,swarmAge} from '../src/odyssey/state'

function voyage(){
 const f=new Flight('earth')
 const device={
  data:'',writes:0,
  getItem(){return this.data||null},
  setItem(_key:string,value:string){this.data=value;this.writes++}
 }
 const book=new RoamBook(device)
 assert.ok(book.capture(f))
 function wait(seconds:number){
  for(let i=0;i<seconds*4;i++){f.advance(.25);book.observe(f)}
 }
 function resume(){
  const next=new Flight()
  assert.ok(new RoamBook(device).restore(next))
  assert.equal(next.paused,true)
  return next
 }
 return {f,device,book,wait,resume}
}

test('a stationary pulse resumes at exit, then stays received after the animation finishes',t=>{
 t.mock.method(Date,'now',()=>10000)
 const {f,device,book,wait,resume}=voyage()
 stageMoon(f);wait(7)
 assert.equal(device.writes,1)
 assert.ok(transmit(f))
 book.observe(f)
 wait(1.25)
 book.observe(f,false,true)
 assert.equal(lunarAge(resume()),1.25)
 const once=device.writes
 book.observe(f,false,true)
 assert.equal(device.writes,once)
 wait(4)
 assert.ok(lunarAge(resume())>=4)
 wait(14)
 const complete=device.writes
 wait(12)
 book.observe(f,false,true)
 assert.equal(device.writes,complete)
 assert.ok(lunarAge(resume())>=16)
 assert.equal(book.stops[1].state.body.primary,'earth')
})

test('an active Jupiter timeline saves ignition and dawn, with exact partial progress on exit',t=>{
 t.mock.method(Date,'now',()=>20000)
 const {f,book,wait,resume}=voyage()
 stageSwarm(f);wait(2)
 assert.ok(fromOrbit(f))
 book.observe(f)
 f.rate=8
 wait(ENCLOSURE/8)
 assert.equal(swarmAge(resume()),ENCLOSURE)
 wait(.25)
 book.observe(f,false,true)
 assert.equal(swarmAge(resume()),swarmAge(f))
 wait(5)
 assert.ok(swarmAge(resume())>=SECOND_SUN)
 assert.equal(book.stops[1].state.body.primary,'earth')
})

test('paused framing, replay and restoration are persisted even inside the normal save cooldown',t=>{
 t.mock.method(Date,'now',()=>30000)
 const {f,book,wait,resume}=voyage()
 stageSwarm(f,'pl01',SECOND_SUN)
 assert.ok(book.capture(f))
 f.paused=true
 f.odyssey!.guided=false;book.observe(f)
 assert.equal(resume().odyssey?.guided,false)
 f.odyssey!.guided=true;book.observe(f)
 assert.equal(resume().odyssey?.guided,true)
 assert.ok(fromOrbit(f))
 book.observe(f)
 assert.equal(swarmAge(resume()),0)
 wait(.75)
 f.odyssey=undefined
 book.observe(f,false,true)
 const restored=resume()
 assert.equal(restored.odyssey,undefined)
 assert.equal(restored.time,f.time)
 assert.equal(restored.d.id,'jupiter')
 assert.equal(book.stops[1].state.body.primary,'earth')
})

test('untouched presets and unsafe or mission states preserve the prior stop until safe',()=>{
 const {f,device,book,wait,resume}=voyage()
 stageSwarm(f,'pl01',ENCLOSURE-1);wait(3)
 book.observe(f,false,true)
 assert.ok(stageEuropa(f))
 wait(3)
 book.observe(f,false,true)
 assert.equal(device.writes,1)
 f.odyssey!.guided=false
 book.observe(f,true,true)
 assert.equal(device.writes,1)
 f.axes.x=1
 book.observe(f,false,true)
 assert.equal(device.writes,1)
 f.axes.x=0;book.observe(f)
 const next=resume()
 assert.equal(next.d.id,'europa')
 assert.equal(next.odyssey?.guided,false)
 assert.equal(book.stops[1].state.body.primary,'earth')
})
