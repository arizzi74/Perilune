import type {Sound} from '../ui/sound'
import {OpenAIError,safeIssue} from './openai.mjs'
import {LiveLink} from './live-link'

type Hooks={
 key:()=>string|undefined
 heard:(input:string)=>void
 spoken:(output:string)=>void
 status:(status:string)=>void
 act:(transcript:string,signal:AbortSignal)=>Promise<string>
 done:(clear:boolean)=>void
 failure:(message:string)=>void
}
type Turn={
 input:string,output:string,delegation:string|null,cancel:AbortController,
 released:number,heard:number,reply:number,spoke:number,
 planning:boolean,pending:ArrayBuffer[]
}

// One microphone toggle can span multiple requests. Quiet listening is
// local. Keep a recently used link to answer a follow-up, then release it
// without asking for permission or sending audio until the next utterance.
export class LiveConversation{
 private link?:LiveLink
 private turn?:Turn
 private timer?:ReturnType<typeof setInterval>
 private idle?:ReturnType<typeof setTimeout>
 constructor(private sound:Sound,private hooks:Hooks){}
 begin(){
  if(this.turn)return
  clearTimeout(this.idle)
  const key=this.hooks.key()
  if(!key){this.fail(new OpenAIError('Unlock your OpenAI key in Settings.'));return}
  const turn:Turn={input:'',output:'',delegation:null,cancel:new AbortController(),
   released:0,heard:0,reply:0,spoke:0,planning:false,pending:[]}
  this.turn=turn
  this.timer=setInterval(()=>this.tick(turn),90)
  this.hooks.status('Hearing you…')
  if(this.link?.started)return
  try{
   const link:LiveLink=this.link=new LiveLink(this.sound,{
    ready:()=>{
     if(this.link!==link||this.turn!==turn)return
     for(const frame of turn.pending)link.feed(frame)
     turn.pending.length=0
    },
    failed:error=>{
     if(this.link!==link)return
     // A dormant connection may expire while we listen locally.
     if(!this.turn){this.release();return}
     this.fail(error)
    },
    message:event=>{
     const now=performance.now(),current=this.turn
     if(this.link!==link||!current)return
     const delta=typeof event.delta==='string'?event.delta:''
     switch(event.type){
      case 'session.input_transcript.delta':
       if(!current.planning&&delta){
        current.input=(current.input+delta).slice(0,1000)
        current.heard=now
        this.hooks.heard(current.input.trim())
       }
       break
      case 'session.delegation.created':{
       const id=event.delegation?.id
       if(!current.reply&&typeof id==='string'&&id.length>0&&id.length<256){
        current.delegation=id
        link.send('session.thinking.append',id,'')
       }
       break
      }
      case 'session.output_transcript.delta':
       if(current.reply&&delta){
        current.spoke=now;current.output=(current.output+delta).slice(-600)
        this.hooks.spoken(current.output.trim())
       }
       break
     }
    }
   })
   void link.connect(key)
  }catch(error){this.fail(error)}
 }
 feed(frame:ArrayBuffer){
  const turn=this.turn
  if(!turn||turn.released||frame.byteLength!==1920)return
  if(this.link?.started)this.link.feed(frame)
  else if(turn.pending.length<480)turn.pending.push(frame)
 }
 end(){
  const turn=this.turn
  if(!turn||turn.released)return
  turn.released=performance.now()
  this.hooks.status('Processing…')
 }
 private tick(turn:Turn){
  const link=this.link
  if(this.turn!==turn||!link?.started||!turn.released)return
  const now=performance.now()
  if(turn.reply){
   if(link.speaking)turn.spoke=now
   if(turn.spoke&&now-turn.spoke>1450&&now-turn.reply>2150||now-turn.reply>16500){
    this.complete(true)
   }
   return
  }
  if(turn.planning)return
  if(link.pending>0){turn.released=now;return}
  const elapsed=now-turn.released
  // A delegation is a signal to work, not the command. Wait for any
  // trailing transcript fragments and for the last gated PCM to drain.
  if(turn.input.trim()&&elapsed>550&&now-turn.heard>(turn.delegation?260:1030)){
   void this.answer(turn,link)
  }else if(!turn.input.trim()&&elapsed>6200)this.complete(false)
 }
 private async answer(turn:Turn,link:LiveLink){
  if(turn.planning)return
  turn.planning=true
  try{
   const text=turn.input.trim()
   const result=text.length>600?'Please try a shorter command. No course changes made.':await this.hooks.act(text,turn.cancel.signal)
   if(this.turn!==turn||turn.cancel.signal.aborted)return
   turn.reply=performance.now()
   this.hooks.status('Replying…')
   link.allowSpeech(true)
   if(!link.send('session.commentary.append',turn.delegation,
    'Report this flight computer result once to the pilot. '+result.slice(0,460)))throw new OpenAIError('Voice response disconnected. Check the flight computer log.')
  }catch(error){if(this.turn===turn)this.fail(error)}
 }
 private complete(clear:boolean){
  if(!this.turn)return
  this.turn=undefined
  this.link?.allowSpeech(false)
  clearInterval(this.timer)
  if(!clear)this.release()
  else this.idle=setTimeout(()=>this.release(),19500)
  this.hooks.done(clear)
 }
 private fail(error:unknown){
  this.close()
  this.hooks.failure(safeIssue(error))
 }
 private release(){
  const link=this.link
  this.link=undefined
  link?.close()
 }
 close(){
  clearInterval(this.timer);clearTimeout(this.idle)
  this.turn?.cancel.abort()
  this.turn=undefined
  this.release()
 }
}
