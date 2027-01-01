import assert from 'node:assert/strict'
import test from 'node:test'
import {Flight} from '../src/sim/flight'
import {Journal} from '../src/expedition/journal'
import {configure} from '../src/expedition/survival'
import {localPilot} from '../src/ui/local-pilot'
import {context,plan,pilotIntent,validate} from '../src/ai/planner.mjs'

test('Literal Viper and Selene orders resolve in both local and voice planning',async()=>{
 const orders=[
  ['Computer, launch the Viper Mark VIIb from Galactica.','galactica','earth','launchViper',null],
  ['Return to Galactica','viper','moon','returnViper',null],
  ['Engage recovery assist','viper','moon','returnViper',null],
  ['Recover the Viper','viper','moon','recoverViper',null],
  ['Board Galactica','viper','moon','recoverViper',null],
  ['Land at Selene Terminal','pl01','moon','landAtSelene',null],
  ['Touch down on pad 10B','pl01','moon','landAtSelene',null],
  ['Jump to the Moon and land at Selene Terminal','pl01','earth','landAtSelene','moon'],
  ['Jump to Selene then land','pl01','earth','landAtSelene','moon']
 ] as const
 for(const [text,vehicle,primary,action,target] of orders){
  const expected=localPilot(text,{primary,vehicle})
  assert.equal(expected.action,action,text)
  assert.equal(expected.target,target,text)
  assert.deepEqual(await plan(text,{primary,vehicle}),expected,text)
 }
 assert.equal(localPilot('Return to Galactica',{vehicle:'pl01',primary:'moon'}).action,'rendezvous')
 assert.equal(localPilot('Board Galactica',{vehicle:'pl01',primary:'moon'}).action,'recoverLander')
 const hangar=localPilot('Inspect the Viper Mark VIIb',{vehicle:'galactica',primary:'moon'})
 assert.equal(hangar.action,'hangar')
 assert.equal(hangar.mode,'viper')
 assert.equal(localPilot('Land at Selene Terminal',{vehicle:'pl01',primary:'earth'}).action,'answer')
})

test('Non-imperatives and unrelated model actions cannot launch, recover or start Selene guidance',()=>{
 const state={primary:'moon',vehicle:'galactica'} as const
 for(const [text,action] of [
  ['Can we launch the Viper?','launchViper'],['Do not return the Viper to Galactica','returnViper'],
  ['How do I recover the Viper?','recoverViper'],['Can I land at Selene Terminal?','landAtSelene'],
  ['Launch the Viper then recover it','launch'],['Prepare to land at Selene Terminal','land'],
  ['Warp to the Moon and land at Selene Terminal','landAtSelene']
 ]){
  assert.equal(localPilot(text,state).action,'answer',text)
  assert.equal(pilotIntent({action},text,state.primary,null,false,state.vehicle).action,'answer',text)
 }
 assert.equal(pilotIntent({action:'launchViper'},'Show the stars','moon',null,false,'galactica').action,'answer')
 assert.throws(()=>validate({action:'launchViper',target:'moon'}))
 assert.throws(()=>validate({action:'returnViper',amount:3}))
 assert.throws(()=>validate({action:'recoverViper',mode:'viper'}))
 assert.throws(()=>validate({action:'landAtSelene',target:'earth'}))
 assert.throws(()=>validate({action:'landAtSelene',radiusRs:2}))
 assert.deepEqual(context({vehicle:'viper',canLaunchViper:true,canRecoverViper:false,canReturnViper:1,viperReturning:true}),
  {vehicle:'viper',vehicleName:'Viper Mark VIIb',canLaunchViper:true,canRecoverViper:false,viperReturning:true})
})

test('Viper crew and journal state follow the one-seat sortie and transient recovery assist',()=>{
 const f=new Flight('earth','galactica')
 configure(f.s,true)
 f.launchViper()
 const journal=new Journal(f)
 assert.equal(f.s.services?.crew,1)
 assert.ok(journal.canSave)
 for(let i=0;i<100&&f.viperLaunchProgress!==undefined;i++)f.advance(.05)
 assert.ok(f.canReturnViper)
 f.returnViper()
 assert.ok(f.viperReturning&&!journal.canSave)
 f.cancelViperReturn(true)
 assert.ok(journal.canSave)
})
