export class Unavailable extends Error {}

const backoff=[250,1000]
const clock={
 now:()=>performance.now(),
 delay:(ms:number)=>new Promise<void>(resolve=>setTimeout(resolve,ms))
}

// Fetch failures belong to the requested program. A cooldown wakes a caller
// waiting for this shader, and the next draw decides whether to fetch again.
export class ShaderImport<T extends object>{
 private value?:T
 private waiting=false
 private failures=0
 private retryAt=0
 private reason:unknown
 constructor(private label:string,private load:(retry:boolean)=>Promise<T>,private time=clock){}

 read(track:(work:Promise<void>)=>void){
  if(this.value)return this.value
  if(this.waiting)return null
  if(this.failures>backoff.length)throw new Unavailable('Cannot load shader '+this.label,{cause:this.reason})

  this.waiting=true
  const remaining=this.retryAt-this.time.now()
  const work=remaining>0?this.time.delay(remaining):Promise.resolve().then(()=>this.load(this.failures>0)).then(
   value=>{this.value=value},
   reason=>{
    this.reason=reason
    this.retryAt=this.time.now()+(backoff[this.failures]??0)
    this.failures++
   }
  )
  track(work.finally(()=>{this.waiting=false}))
  return null
 }
}
