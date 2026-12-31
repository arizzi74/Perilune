// The audio worklet emits 40 ms frames of signed 24 kHz mono PCM.
// Open one voice turn per utterance. Keep the lead-in in memory so that
// the consonant which triggered speech detection is still intelligible.
export class SpeechGate {
 private lead:ArrayBuffer[]=[]
 private noise=.0015
 private attack=0
 private quiet=0
 private packets=0
 private talking=false
 private ready=true
 private needsSilence=false
 constructor(private start:()=>void,private send:(frame:ArrayBuffer)=>void,private end:()=>void){}
 resume(){
  this.ready=true
  this.talking=false;this.packets=this.quiet=this.attack=0
  this.lead.length=0
 }
 push(frame:ArrayBuffer){
  if(!this.ready||frame.byteLength!==1920)return
  const samples=new Int16Array(frame)
  let sum=0,power=0
  for(const sample of samples){sum+=sample;power+=sample*sample}
  const rms=Math.sqrt(Math.max(0,power/samples.length-(sum/samples.length)**2))/32768
  const threshold=Math.max(.006,Math.min(.075,this.noise*3.1))
  // A loud fan or an open radio must not start a new paid request
  // whenever the preceding transmission reaches its time limit.
  if(this.needsSilence){
   this.quiet=rms<threshold?this.quiet+1:0
   if(this.quiet>=12){this.needsSilence=false;this.quiet=0}
   return
  }
  if(!this.talking){
   this.lead.push(frame)
   if(this.lead.length>9)this.lead.shift()
   this.attack=rms>threshold?this.attack+1:Math.max(0,this.attack-1)
   if(rms<threshold)this.noise+=.06*(rms-this.noise)
   if(this.attack<3)return
   this.talking=true
   this.start()
   for(const packet of this.lead)this.send(packet)
   this.packets=this.lead.length
   this.lead.length=0
   return
  }
  this.send(frame)
  this.quiet=rms<threshold*.68?this.quiet+1:0
  // Leave room for normal pauses between words. Bound every turn below
  // 20 seconds even if the room never becomes quiet.
  if(++this.packets>=464||this.quiet>=18){
   this.needsSilence=this.packets>=464&&this.quiet<12
   this.ready=false
   this.end()
  }
 }
}
