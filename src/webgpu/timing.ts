// Sample only while the performance panel is open. Readback is asynchronous
// and at most one pair of timestamps can be in flight, even on a slow GPU.
export class FrameTiming{
 private queries:GPUQuerySet
 private buffer:GPUBuffer
 private read:GPUBuffer
 private last=-Infinity
 private waiting=false
 private closed=false
 milliseconds?:number
 constructor(private device:GPUDevice){
  this.queries=device.createQuerySet({label:'Flight frame time',type:'timestamp',count:2})
  this.buffer=device.createBuffer({size:16,usage:GPUBufferUsage.QUERY_RESOLVE|GPUBufferUsage.COPY_SRC})
  this.read=device.createBuffer({size:16,usage:GPUBufferUsage.COPY_DST|GPUBufferUsage.MAP_READ})
 }
 begin(encoder:GPUCommandEncoder){
  const now=performance.now()
  if(this.closed||this.waiting||now-this.last<475)return
  this.last=now
  encoder.beginComputePass({label:'Start timing',timestampWrites:{querySet:this.queries,beginningOfPassWriteIndex:0}}).end()
  return {querySet:this.queries,endOfPassWriteIndex:1}
 }
 resolve(encoder:GPUCommandEncoder){
  encoder.resolveQuerySet(this.queries,0,2,this.buffer,0)
  encoder.copyBufferToBuffer(this.buffer,0,this.read,0,16)
 }
 async sample(){
  this.waiting=true
  try{
   await this.read.mapAsync(GPUMapMode.READ)
   if(this.closed)return
   const [start,end]=new BigUint64Array(this.read.getMappedRange())
   const duration=Number(end-start)/1e6
   if(duration>0&&duration<60000)this.milliseconds=duration
  }catch{this.milliseconds=undefined}
  finally{
   if(!this.closed)this.read.unmap()
   this.waiting=false
  }
 }
 dispose(){
  this.closed=true
  this.queries.destroy();this.read.destroy();this.buffer.destroy()
 }
}
