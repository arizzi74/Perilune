// Browser ↔ browser integration test for the production WebRTC path.
// No environment credentials. A synthetic tone represents each utterance.
import assert from 'node:assert/strict'
import {pilot} from './browser.mjs'
import {testPeer} from './test-live-peer.mjs'

const local=!process.env.TEST_BASE,touch=!!process.env.MOBILE
const {browser,p,base,errors,shot}=await pilot({width:touch?390:1100,height:touch?844:730,quality:'low',local,touch})
const api=await testPeer(p)
const ask=async text=>{
 await p.locator('#chat-input').fill(text)
 await p.locator('#chat-input').press('Enter')
}
const click=selector=>p.locator(selector)[touch?'tap':'click']()
const seen=text=>p.locator('#chat-log').getByText(text,{exact:true}).first().waitFor({timeout:18000})
const waitForChat=()=>p.locator('#chat-input').waitFor({timeout:20000})
const unlock=async()=>{
 await p.locator('#voice-password').fill(api.phrase)
 await click('#voice-submit')
 await p.locator('#voice-access').waitFor({state:'hidden',timeout:15000})
}
const screenshot=label=>shot('direct-'+(touch?'phone-':'desktop-')+label)
try{
 if(local)await p.addInitScript(()=>{
  const raf=window.requestAnimationFrame.bind(window)
  window.requestAnimationFrame=cb=>window.controls&&cb.name==='animate'?0:raf(cb)
 })
 await p.goto(new URL('?renderer=webgl',base).href,{waitUntil:'domcontentloaded'})
 await p.locator('#boot').waitFor({state:'detached'})
 await click('#type')
 await waitForChat()
 await ask('Report status')
 await p.locator('#chat-log .msg.assistant').first().waitFor()
 await click('#chat-luna')
 await api.entry({protect:true})
 assert.equal(await p.locator('#chat-luna').getAttribute('aria-pressed'),'true')
 assert.deepEqual(api.requests,[])
 await api.checked()
 await ask('Why would I want to use less propellant?')
 await seen('Telemetry received.')
 assert.deepEqual(api.requests[0],{type:'text',prompt:'Why would I want to use less propellant?',model:'gpt-6-luna',store:false,roles:['user'],schema:true})
 await ask('Can you briefly explain the orbit?')
 await p.waitForFunction(()=>document.querySelectorAll('#chat-log .msg.assistant').length===3)
 assert.deepEqual(api.requests[1].roles,['user','assistant','user'])
 await ask(api.key)
 await p.waitForFunction(()=>document.querySelector('#chat-log')?.innerText.includes('It was not added'))
 await api.checked()
 assert.equal(api.requests.length,2)
 await click('#chat-key')
 await click('#voice-lock')
 assert.equal(await p.locator('#chat-local').getAttribute('aria-pressed'),'true')
 assert.ok(!(await p.locator('#chat-log').innerText()).includes('Telemetry received.'))
 console.log('PASS local default, protected key, history isolation, input guard, Responses and manual lock')
 await screenshot('locked')
 // Reload from saved ciphertext. Pressing the microphone unlocks the
 // key and begins listening. Quiet input cannot start a paid session.
 await p.reload({waitUntil:'domcontentloaded'})
 await p.locator('#boot').waitFor({state:'detached'})
 await click('#type')
 await waitForChat()
 assert.equal(await p.locator('#chat-key-state').innerText(),'Unlock key')
 await click('#chat-mic')
 await unlock()
 await api.listen()
 await p.waitForTimeout(1100)
 assert.equal(api.requests.length,2)
 assert.equal(await p.locator('#chat-mic').getAttribute('aria-pressed'),'true')
 assert.equal(await p.locator('#chat-input').isDisabled(),true)
 console.log('PASS locked on reload, microphone unlock and unbilled local silence')
 const first=await api.turn('Why would I want to use less propellant?','a')
 assert.match(first,/Telemetry received/)
 assert.deepEqual(api.requests[2],{type:'audio',model:'gpt-live-1.2',delivery:'client',wake:'speech'})
 assert.deepEqual(api.requests[3].roles,['user'])
 await seen('Synthetic readback.')
 const second=await api.turn('What would you suggest I do next?','b')
 assert.match(second,/Telemetry received/)
 assert.deepEqual(api.requests[4].roles,['user','assistant','user'])
 assert.equal(api.requests.filter(x=>x.type==='audio').length,1)
 await api.checked()
 console.log('PASS one audio-only WebRTC negotiation, two turns, real worklet audio, transcript fragments and readback')
 if(!process.env.QUICK){
  await p.waitForFunction(()=>fixture.channel.readyState!=='open'&&fixture.events.some(e=>e.type==='session.close'),undefined,{timeout:29000})
  assert.equal(await p.locator('#chat-mic').getAttribute('aria-pressed'),'true')
  assert.match(await api.turn('What did we discuss earlier?','c'),/Telemetry received/)
  assert.equal(api.requests.filter(x=>x.type==='audio').length,2)
  console.log('PASS idle hang-up and speech-triggered reconnect')
 }
 await click('#chat-mic')
 assert.equal(await p.locator('#chat-input').isDisabled(),false)
 assert.ok(await p.evaluate(()=>fixture.streams.every(s=>s.getTracks().every(t=>t.readyState==='ended'))))
 await click('#chat-mic')
 await api.listen()
 await p.evaluate(()=>window.dispatchEvent(new Event('pagehide')))
 assert.equal(await p.locator('#chat-mic').getAttribute('aria-pressed'),'false')
 assert.ok(await p.evaluate(()=>fixture.streams.every(s=>s.getTracks().every(t=>t.readyState==='ended'))))
 assert.equal(await p.locator('#chat-key-state').innerText(),'Unlock key')
 await click('#chat-key')
 await click('#voice-remove')
 await click('#voice-delete')
 assert.equal(await p.locator('#chat-key-state').innerText(),'Add key')
 assert.ok(await p.evaluate(()=>Object.keys(localStorage).every(k=>!k.startsWith('perilune:openai:'))))
 await api.checked()
 assert.deepEqual(errors,[])
 console.log('PASS second click stops tracks, pagehide locks the key, deletion and no credentials to origin')
} catch(error){
 console.error('Last phase',await p.evaluate(()=>({
  active:document.querySelector('#chat-mic')?.getAttribute('aria-pressed'),status:document.querySelector('#talk-text')?.textContent,
  tracks:fixture.streams.map(s=>s.getTracks().map(t=>t.readyState)),network:fixture.sessions.map(c=>c.connectionState),
  data:fixture.channel?.readyState,remote:fixture.received,events:fixture.events.map(e=>e.type),
  messages:document.querySelectorAll('#chat-log .msg').length
 })).catch(()=>null),api.requests.map(r=>r.type),api.blocked)
 throw error
} finally{await browser.close()}
