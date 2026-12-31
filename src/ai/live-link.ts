import {prompt} from './briefing.mjs'
import {openAI,OpenAIError} from './openai.mjs'
import type {Sound} from '../ui/sound'

type LiveEvent={type:string,delta?:string,delegation?:{id?:string}}
type Connection={
 ready:()=>void
 message:(event:LiveEvent)=>void
 failed:(reason:unknown)=>void
}

function gather(peer:RTCPeerConnection,signal:AbortSignal){
 if(peer.iceGatheringState==='complete')return Promise.resolve()
 return new Promise<void>((resolve,reject)=>{
  const finish=()=>{
   clearTimeout(timer)
   peer.removeEventListener('icegatheringstatechange',check)
   signal.removeEventListener('abort',cancel)
  }
  const check=()=>{if(peer.iceGatheringState==='complete'){finish();resolve()}}
  const cancel=()=>{
   finish()
   reject(new OpenAIError('Voice could not establish a media connection. Try a different network.'))
  }
  const timer=setTimeout(cancel,10000)
  peer.addEventListener('icegatheringstatechange',check)
  signal.addEventListener('abort',cancel,{once:true})
  if(signal.aborted)cancel()
  else check()
 })
}

// Only the local speech detector sees the microphone. The negotiated media
// track receives the gated 24 kHz samples, including the leading consonants
// captured while the SDP exchange is in progress. Never add a camera track.
export class LiveLink{
 private readonly cancel=new AbortController()
 private readonly peer=new RTCPeerConnection()
 private readonly events=this.peer.createDataChannel('oai-events')
 private readonly outbound:MediaStreamAudioDestinationNode
 private readonly gain:GainNode
 private readonly meter:AnalyserNode
 private readonly samples=new Float32Array(512)
 private readonly sources=new Set<AudioBufferSourceNode>()
 private input?:MediaStreamAudioSourceNode
 private sink?:HTMLAudioElement
 private timeout?:ReturnType<typeof setTimeout>
 private reconnect?:ReturnType<typeof setTimeout>
 private answering=false
 private end=0
 started=false
 get pending(){return Math.max(0,this.end-this.ctx.currentTime)}
 get closed(){return this.cancel.signal.aborted}
 private get ctx(){return this.sound.ctx!}
 constructor(private sound:Sound,private hooks:Connection){
  const {peer,events,ctx}=this
  this.outbound=ctx.createMediaStreamDestination()
  this.outbound.channelCount=1
  peer.addTrack(this.outbound.stream.getAudioTracks()[0],this.outbound.stream)
  this.meter=ctx.createAnalyser()
  this.meter.fftSize=this.samples.length
  this.gain=ctx.createGain();this.gain.gain.value=0
  this.meter.connect(this.gain).connect(sound.radio!)
  peer.ontrack=({track,streams})=>{
   if(this.closed||track.kind!=='audio'){track.stop();return}
   const stream=streams[0]??new MediaStream([track])
   // A muted element keeps remote WebRTC playout alive in Chromium.
   // The audible signal goes through the existing radio gain instead.
   const sink=this.sink??=document.createElement('audio')
   sink.muted=true;sink.autoplay=true;sink.srcObject=stream
   void sink.play().catch(()=>{})
   this.input?.disconnect()
   this.input=ctx.createMediaStreamSource(stream)
   this.input.connect(this.meter)
   track.onended=()=>this.lost()
  }
  peer.onconnectionstatechange=()=>{
   clearTimeout(this.reconnect)
   const state=peer.connectionState
   if(state==='failed'||state==='closed')this.lost()
   if(state==='disconnected')this.reconnect=setTimeout(()=>this.lost(),4200)
  }
  events.onmessage=({data})=>{
   if(this.closed||typeof data!=='string'||data.length>131072)return
   let event:LiveEvent
   try{event=JSON.parse(data)}catch{return}
   if(event?.type==='session.started'){
    if(this.started)return
    clearTimeout(this.timeout)
    this.started=true
    this.hooks.ready()
   }else if(event?.type==='session.closed'||event?.type==='error')this.lost()
   else if(this.started&&event?.type)this.hooks.message(event)
  }
  events.onclose=events.onerror=()=>this.lost()
 }
 private lost(){
  if(!this.closed)this.hooks.failed(new OpenAIError('Voice disconnected. Tap the microphone to retry.'))
 }
 async connect(key:string){
  const {peer,cancel:{signal}}=this
  this.timeout=setTimeout(()=>this.lost(),33000)
  try{
   const offer=await peer.createOffer()
   if(signal.aborted)return
   await peer.setLocalDescription(offer)
   await gather(peer,signal)
   if(signal.aborted)return
   const sdp=peer.localDescription?.sdp
   if(!sdp)throw new OpenAIError('No audio connection available.')
   // WebRTC creates the Live session during the POST. Sending a second
   // session.start event would open the wrong lifecycle on the channel.
   const result=await openAI('live/sessions',key,{
    session:{model:'gpt-live-1.2',instructions:prompt,speech_eagerness:'low',
     audio:{output:{voice:'marin'}},
     delegation:{type:'client',acknowledgement_delay_ms:800},
     wake_policy:{type:'speech'},idle_timeout_s:8,
     client:{data_channel:{allowed_client_events:['session.thinking.append','session.commentary.append','session.close']}}},
    transport:{type:'webrtc',sdp}
   },signal)
   if(signal.aborted)return
   const answer=result?.transport?.sdp
   if(typeof answer!=='string'||!answer)throw new OpenAIError('GPT-Live returned no audio connection.')
   await peer.setRemoteDescription({type:'answer',sdp:answer})
  }catch(error){if(!this.closed)this.hooks.failed(error)}
 }
 send(type:'session.thinking.append'|'session.commentary.append',id:string|null,content:string){
  if(this.closed||!this.started||this.events.readyState!=='open')return false
  try{
   this.events.send(JSON.stringify({type,event_id:crypto.randomUUID(),delegation_id:id,content}))
   return true
  }catch{return false}
 }
 feed(pcm:ArrayBuffer){
  if(this.closed||!this.started||pcm.byteLength!==1920)return
  const {ctx}=this,raw=new Int16Array(pcm)
  const buffer=ctx.createBuffer(1,raw.length,24000),data=buffer.getChannelData(0)
  for(let i=0;i<raw.length;i++)data[i]=raw[i]/32768
  const source=ctx.createBufferSource()
  source.buffer=buffer
  source.connect(this.outbound)
  const start=this.end>ctx.currentTime?this.end:ctx.currentTime+.095
  this.end=start+buffer.duration
  this.sources.add(source)
  source.onended=()=>{source.disconnect();this.sources.delete(source)}
  source.start(start)
 }
 allowSpeech(on:boolean){
  this.answering=on
  this.gain.gain.setTargetAtTime(on&&this.sound.voice?1:0,this.ctx.currentTime,.009)
 }
 get speaking(){
  if(this.closed||!this.answering)return false
  if((this.gain.gain.value>.02)!==this.sound.voice)this.allowSpeech(true)
  this.meter.getFloatTimeDomainData(this.samples)
  return this.samples.some(x=>Math.abs(x)>.01)
 }
 close(){
  if(this.closed)return
  clearTimeout(this.timeout);clearTimeout(this.reconnect)
  this.cancel.abort()
  const {events,peer}=this
  const finish=()=>{
   clearTimeout(this.timeout)
   events.onmessage=events.onclose=events.onerror=null
   events.close()
   peer.close()
  }
  peer.onconnectionstatechange=peer.ontrack=null
  // Silence audio now, but let the data channel deliver the final message
  // before releasing the transport. A disconnected peer cannot hold it open.
  const ending=this.started&&events.readyState==='open'
  this.started=false
  for(const s of this.sources){
   try{s.stop()}catch{}
   s.disconnect()
  }
  this.sources.clear()
  this.gain.disconnect();this.meter.disconnect();this.input?.disconnect()
  if(this.sink){this.sink.pause();this.sink.srcObject=null}
  for(const t of this.outbound.stream.getTracks())t.stop()
  for(const r of this.peer.getReceivers())r.track?.stop()
  this.outbound.disconnect()
  if(!ending){finish();return}
  events.onmessage=({data})=>{
   if(typeof data!=='string'||data.length>131072)return
   try{if(JSON.parse(data)?.type==='session.closed')finish()}catch{}
  }
  events.onclose=events.onerror=finish
  this.timeout=setTimeout(finish,2600)
  try{events.send(JSON.stringify({type:'session.close',event_id:crypto.randomUUID()}))}
  catch{finish()}
 }
}
