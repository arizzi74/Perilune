// An isolated GPT-Live peer for browser tests. No external API or real
// microphone is used. Even the test's synthetic bearer is intercepted.
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'

export async function testPeer(page){
 const key=['sk','test',randomUUID()].join('-'),phrase='synthetic local words '+randomUUID()
 const api={key,phrase,requests:[],leaks:[],blocked:[],model:()=>({action:'answer',message:'Telemetry received.'})}
 const origin='https://api.openai.com'
 const production=new URL('https://arizzi74.github.io/perilune/play/')
 await page.context().route('**/*',async r=>{
  const req=r.request(),url=new URL(req.url()),headers=await req.allHeaders()
  if([req.url(),req.postData()||'',...Object.entries(headers).filter(([k])=>k!=='authorization').map(([,v])=>v)]
    .some(s=>s.includes(key)||s.includes(phrase))||(headers.authorization&&url.origin!==origin)){
   api.leaks.push('credential outside authorization header')
   return r.abort()
  }
  if(url.origin!==origin){
   const loopback=/^(localhost|127\.0\.0\.1|\[::1\])$/.test(url.hostname)
   const published=url.origin===production.origin&&url.pathname.startsWith(production.pathname)
   if(!(loopback||published)||url.pathname.includes('/api/')){
    api.blocked.push(url.pathname)
    return r.abort()
   }
   return r.continue()
  }
  if(req.method()!=='POST'||headers.authorization!=='Bearer '+key||headers.cookie||headers.referer||url.search){
   api.blocked.push('invalid request')
   return r.abort()
  }
  const body=req.postDataJSON()
  const respond=json=>r.fulfill({json,headers:{'Access-Control-Allow-Origin':'*','Cache-Control':'no-store'}})
  if(url.pathname==='/v1/responses'){
   const data={type:'text',prompt:body.input.at(-1)?.content,model:body.model,store:body.store,
    roles:body.input.map(x=>x.role),schema:body.text?.format?.strict}
   api.requests.push(data)
   const result=await api.model(data)
   if(!result)return r.abort()
   return respond({output:[{type:'message',content:[{type:'output_text',text:JSON.stringify({
    action:'answer',target:null,mode:null,amount:null,radiusRs:null,inclinationSource:null,inclination:null,message:'',...result
   })}]}]})
  }
  if(url.pathname==='/v1/live/sessions'){
   const {session:s,transport:t}=body
   if(t?.type!=='webrtc'||!/^m=audio/m.test(t.sdp)||/^m=video/m.test(t.sdp)||!/^m=application/m.test(t.sdp)){
    api.blocked.push('incorrect SDP')
    return r.abort()
   }
   api.requests.push({type:'audio',model:s.model,delivery:s.delegation.type,wake:s.wake_policy.type})
   const answer=await page.evaluate(sdp=>window.fixture.answer(sdp),t.sdp)
   return respond({id:'local',transport:{type:'webrtc',sdp:answer}})
  }
  api.blocked.push('unexpected API')
  return r.abort()
 })
 await page.addInitScript(()=>{
  // Drive the real worklet and speech gate with a synthetic microphone.
  const tone=(ctx,out,hz)=>{
   const gain=ctx.createGain(),osc=ctx.createOscillator()
   osc.frequency.value=hz
   gain.gain.value=0
   osc.connect(gain).connect(out)
   osc.start()
   return (duration=750)=>{
    const now=ctx.currentTime
    gain.gain.setValueAtTime(.22,now+.03)
    gain.gain.setValueAtTime(0,now+duration/1000)
   }
  }
  const fixture=window.fixture={streams:[],events:[],sessions:[],channel:null,received:0}
  const microphone=async constraints=>{
   if(constraints.video||!constraints.audio)throw Error('Audio only')
   const ctx=fixture.ctx??=new AudioContext()
   await ctx.resume()
   const dest=ctx.createMediaStreamDestination()
   fixture.utter=tone(ctx,dest,360)
   fixture.streams.push(dest.stream)
   return dest.stream
  }
  Object.defineProperty(navigator,'mediaDevices',{value:{getUserMedia:microphone},configurable:true})
  const signal=event=>fixture.channel.send(JSON.stringify(event))
  fixture.speak=(text,id)=>{
   const mid=Math.floor(text.length*.6)
   signal({type:'session.input_transcript.delta',delta:text.slice(0,mid)})
   signal({type:'session.delegation.created',delegation:{id,target:'client'}})
   signal({type:'session.input_transcript.delta',delta:text.slice(mid)})
  }
  fixture.answer=async sdp=>{
   const ctx=fixture.ctx,peer=new RTCPeerConnection({iceServers:[]})
   const dest=ctx.createMediaStreamDestination(),reply=tone(ctx,dest,560)
   fixture.sessions.push(peer)
   peer.ondatachannel=event=>{
    const chan=fixture.channel=event.channel
    chan.onopen=()=>signal({type:'session.started',session:{id:'local'}})
    chan.onmessage=e=>{
     const m=JSON.parse(e.data)
     fixture.events.push(m)
     if(m.type==='session.close')chan.send(JSON.stringify({type:'session.closed'}))
     if(m.type==='session.commentary.append'){
      signal({type:'session.output_transcript.delta',delta:'Synthetic readback.'})
      reply(420)
     }
    }
   }
   peer.ontrack=({track,streams})=>{
    if(track.kind!=='audio')throw Error('Unexpected non-audio stream')
    const stream=streams[0]??new MediaStream([track]),el=new Audio()
    el.muted=true;el.srcObject=stream
    void el.play()
    const source=ctx.createMediaStreamSource(stream),meter=ctx.createAnalyser(),silence=ctx.createGain()
    silence.gain.value=0
    source.connect(meter).connect(silence).connect(ctx.destination)
    const samples=new Float32Array(512)
    const timer=setInterval(()=>{
     meter.getFloatTimeDomainData(samples)
     if(samples.some(x=>Math.abs(x)>.03))fixture.received++
     if(track.readyState==='ended'||['closed','failed'].includes(peer.connectionState)){
      clearInterval(timer);source.disconnect();meter.disconnect();silence.disconnect();el.srcObject=null
     }
    },25)
   }
   await peer.setRemoteDescription({type:'offer',sdp})
   peer.addTrack(dest.stream.getAudioTracks()[0],dest.stream)
   await peer.setLocalDescription(await peer.createAnswer())
   if(peer.iceGatheringState!=='complete')await new Promise((resolve,reject)=>{
    const timer=setTimeout(()=>reject(Error('Test ICE timeout')),15000)
    peer.onicegatheringstatechange=()=>{
     if(peer.iceGatheringState!=='complete')return
     clearTimeout(timer)
     resolve()
    }
   })
   return peer.localDescription.sdp
  }
 })
 api.entry=async({protect=false,remember=false}={})=>{
  await page.locator('#voice-key').fill(key)
  await page.locator('#voice-remember').setChecked(protect||remember)
  if(protect){
   await page.locator('#voice-protect').check()
   await page.locator('#voice-password').fill(phrase)
   await page.locator('#voice-confirm').fill(phrase)
  }
  await page.locator('#voice-submit').click()
  await page.locator('#voice-access').waitFor({state:'hidden',timeout:15000})
 }
 api.listen=()=>page.waitForFunction(()=>document.querySelector('#talk-text')?.textContent.includes('Listening'),undefined,{timeout:32000,polling:50})
 api.turn=async (text,id)=>{
  await api.listen()
  const prior=await page.evaluate(()=>{fixture.utter(960);return fixture.received})
  await page.waitForFunction(n=>fixture.received>=n+3&&fixture.channel?.readyState==='open',prior,{polling:50,timeout:24000})
  await page.evaluate(({text,id})=>fixture.speak(text,id),{text,id})
  await page.waitForFunction(id=>fixture.events.some(m=>m.type==='session.commentary.append'&&m.delegation_id===id),id,{polling:50,timeout:26000})
  const events=await page.evaluate(id=>fixture.events.filter(e=>e.delegation_id===id),id)
  assert.deepEqual(events.map(e=>e.type),['session.thinking.append','session.commentary.append'])
  await api.listen()
  return events[1].content
 }
 api.checked=async()=>{
  assert.deepEqual(api.leaks,[])
  assert.deepEqual(api.blocked,[])
  const leaked=await page.evaluate(({key,phrase})=>{
   const stored=JSON.stringify([localStorage,sessionStorage,document.cookie,document.body.innerText,location.href])
   return stored.includes(key)||stored.includes(phrase)
  },{key,phrase})
  assert.equal(leaked,false)
 }
 return api
}
