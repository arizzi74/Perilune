import * as T from 'three'
import type {GeometryObject,GpuAttribute,Program} from './abi'

type Owner=T.BufferGeometry|T.InstancedMesh
type Attribute=T.BufferAttribute|T.InterleavedBufferAttribute
type UpdateRange={start:number,count:number}
type Cached={
 owner:Owner
 buffer:GPUBuffer
 version:number
 source?:Attribute
 attributes?:Array<Attribute|undefined>
 stamp?:number[]
 staging?:Float32Array<ArrayBuffer>
 array?:Float32Array
 lastRange?:UpdateRange
}
type Bucket={slots:Map<string,Cached>,release:()=>void}
type Group={start:number,count:number}

export interface Bindings{
 layout:GPUVertexBufferLayout[]
 key:string
 buffers:GPUBuffer[]
 index?:GPUBuffer
 format?:GPUIndexFormat
 first:number
 count:number
 instances:number
 points:boolean
}
const base:GPUVertexBufferLayout={
 arrayStride:56,attributes:[
  {shaderLocation:0,offset:0,format:'float32x3'},
  {shaderLocation:1,offset:12,format:'float32x3'},
  {shaderLocation:2,offset:24,format:'float32x2'},
  {shaderLocation:3,offset:32,format:'float32x4'},
  {shaderLocation:9,offset:48,format:'float32x2'}
 ]
}
const matrix:GPUVertexBufferLayout={
 arrayStride:64,stepMode:'instance',
 attributes:[0,1,2,3].map(i=>({shaderLocation:4+i,offset:16*i,format:'float32x4'}))
}
const instanceColor=(constant:boolean):GPUVertexBufferLayout=>({
 arrayStride:constant?0:12,stepMode:'instance',
 attributes:[{shaderLocation:8,offset:0,format:'float32x3'}]
})
const mesh=[base],instanced=[base,matrix,instanceColor(false)],plainInstances=[base,matrix,instanceColor(true)]
const generation=(a:Attribute|undefined)=>!a?-1:a instanceof T.InterleavedBufferAttribute?a.data.version:a.version
const format=(width:number)=>(width===1?'float32':'float32x'+width) as GPUVertexFormat
const sourceAttribute=(o:GeometryObject,name:string):Attribute|undefined=>{
 if(o instanceof T.InstancedMesh){
  if(name==='instanceMatrix')return o.instanceMatrix
  if(name==='instanceColor')return o.instanceColor??undefined
 }
 return o.geometry.getAttribute(name)
}
const instanceAttribute=(a:Attribute|undefined)=>a instanceof T.InstancedBufferAttribute||
 a instanceof T.InterleavedBufferAttribute&&a.data instanceof T.InstancedInterleavedBuffer

function dirtyRanges(ranges:UpdateRange[],last:UpdateRange|undefined,length:number){
 const fresh=ranges.slice(last?ranges.lastIndexOf(last)+1:0)
 if(!fresh.length||fresh.some(({start,count})=>!Number.isInteger(start)||!Number.isInteger(count)||
  start<0||count<=0||start+count>length))return
 fresh.sort((a,b)=>a.start-b.start)
 const merged:UpdateRange[]=[]
 for(const {start,count} of fresh){
  const end=start+count,previous=merged.at(-1)
  if(previous&&start<=previous.start+previous.count){
   previous.count=Math.max(previous.count,end-previous.start)
  }else merged.push({start,count})
 }
 // Dense changes and many tiny submissions cost more than a single copy.
 const written=merged.reduce((total,range)=>total+range.count,0)
 if(merged.length<=8&&written<length*.75)return merged
}

export function attributeLayout(input:GpuAttribute,instance:boolean):GPUVertexBufferLayout{
 const width=input.size/input.columns
 return {arrayStride:input.size*4,stepMode:instance?'instance':'vertex',attributes:
  Array.from({length:input.columns},(_,i)=>({shaderLocation:input.location+i,offset:4*i*width,format:format(width)}))}
}

export function drawRange(geometry:T.BufferGeometry,group?:Group){
 const {start,count}=geometry.drawRange
 const lo=Math.max(0,start,group?.start??0)
 const hi=Math.min(geometry.index?.count??geometry.getAttribute('position')?.count??0,start+count,group?group.start+group.count:Infinity)
 return {first:lo,count:Math.max(0,hi-lo)}
}

// Mesh positions stay relative to the vehicle just like the simulation.
// Store a single native vertex stream per shared hull. Reuse it for shadows
// and every instance. Keep animated instance transforms in their own stream.
export class GeometryCache{
 private objects=new Map<Owner,Bucket>()
 private white:GPUBuffer
 private origin:GPUBuffer
 constructor(private device:GPUDevice){
  this.white=device.createBuffer({label:'Neutral instance colour',size:16,usage:GPUBufferUsage.VERTEX|GPUBufferUsage.COPY_DST})
  device.queue.writeBuffer(this.white,0,new Float32Array([1,1,1,1]))
  this.origin=device.createBuffer({label:'Unmapped UV',size:16,usage:GPUBufferUsage.VERTEX|GPUBufferUsage.COPY_DST})
 }
 private slot(owner:Owner,name:string,bytes:number,flags:GPUBufferUsageFlags=GPUBufferUsage.VERTEX){
  let bucket=this.objects.get(owner)
  if(!bucket){
   const slots=new Map<string,Cached>(),events: T.EventDispatcher<{dispose:{}}>=owner
   const release=()=>{
    events.removeEventListener('dispose',release)
    for(const slot of slots.values())slot.buffer.destroy()
    this.objects.delete(owner)
   }
   this.objects.set(owner,bucket={slots,release})
   events.addEventListener('dispose',release)
  }
  let slot=bucket.slots.get(name)
  const size=Math.max(4,Math.ceil(bytes/4)*4)
  if(slot&&slot.buffer.size<size){slot.buffer.destroy();slot=undefined}
  if(!slot){
   const buffer=this.device.createBuffer({label:name,size,usage:flags|GPUBufferUsage.COPY_DST})
   bucket.slots.set(name,slot={buffer,owner,version:-1})
  }
  return slot
 }
 private index(g:T.BufferGeometry,attr:T.BufferAttribute){
  const indices=attr.array
  const wide=indices instanceof Uint32Array
  const slot=this.slot(g,'Index',attr.count*(wide?4:2),GPUBufferUsage.INDEX)
  if(slot.version!==attr.version||slot.source!==attr){
   const data=wide||indices instanceof Uint16Array&&attr.count%2===0?indices:new Uint16Array(attr.count+(attr.count&1))
   if(data!==indices)data.set(indices)
   this.device.queue.writeBuffer(slot.buffer,0,data.buffer as ArrayBuffer,data.byteOffset,data.byteLength)
   slot.version=attr.version;slot.source=attr
  }
  return slot.buffer
 }
 private loopIndex(g:T.BufferGeometry,first:number,count:number,group?:Group){
  const index=g.index??undefined
  // The maximum value of a strip index is reserved for primitive restart.
  const wide=index?.array instanceof Uint32Array||(g.getAttribute('position')?.count??0)>65535
  const suffix=group?'/'+group.start+'/'+group.count:''
  const bytes=wide?4:2,slot=this.slot(g,'Line loop index'+suffix,(count+1)*bytes,GPUBufferUsage.INDEX)
  const version=index?.version??0
  if(slot.source!==index||slot.version!==version||slot.stamp?.[0]!==first||slot.stamp?.[1]!==count){
   const data=wide?new Uint32Array(count+1):new Uint16Array(count+1+((count+1)&1))
   for(let i=0;i<count;i++)data[i]=index?index.array[first+i]:first+i
   data[count]=data[0]
   this.device.queue.writeBuffer(slot.buffer,0,data)
   slot.source=index;slot.version=version;slot.stamp=[first,count]
  }
  return {index:slot.buffer,format:(wide?'uint32':'uint16') as GPUIndexFormat}
 }
 private attribute(owner:Owner,name:string,a:Attribute,size:number){
  const n=a.count,slot=this.slot(owner,name+'/'+size,n*size*4),version=generation(a)
  if(slot.source!==a||slot.version!==version){
   if(a instanceof T.BufferAttribute&&a.array instanceof Float32Array&&a.itemSize===size){
    const data=a.array,bytes=data.BYTES_PER_ELEMENT
    // Keep Three's queue intact. WebGL may still need to upload these
    // ranges, and may clear them between two native draws.
    const ranges=slot.source===a&&slot.array===data&&version===slot.version+1?
     dirtyRanges(a.updateRanges,slot.lastRange,data.length):undefined
    if(ranges){
     for(const {start,count} of ranges){
      this.device.queue.writeBuffer(slot.buffer,start*bytes,data.buffer as ArrayBuffer,data.byteOffset+start*bytes,count*bytes)
     }
    }else this.device.queue.writeBuffer(slot.buffer,0,data.buffer as ArrayBuffer,data.byteOffset,data.byteLength)
    slot.array=data
    slot.lastRange=a.updateRanges.at(-1)
   }else{
    const buffer=slot.staging??=new Float32Array(n*size)
    for(let i=0,k=0;i<n;i++)for(let j=0;j<size;j++)
     buffer[k++]=j<a.itemSize?a.getComponent(i,j):j===3?1:0
    this.device.queue.writeBuffer(slot.buffer,0,buffer)
   }
   slot.source=a;slot.version=version
  }
  return slot.buffer
 }
 private physical(g:T.BufferGeometry){
  const a=g.attributes,p=a.position,n=a.normal,uv=a.uv,col=a.color,uv1=a.uv1??uv
  const slot=this.slot(g,'Physical mesh',p.count*56)
  const attributes=[p,n,uv,col,uv1],revision=attributes.map(generation)
  if(slot.attributes&&slot.stamp&&attributes.every((attr,i)=>slot.attributes![i]===attr&&slot.stamp![i]===revision[i])){
   return slot.buffer
  }
  const data=slot.staging??new Float32Array(p.count*14)
  for(let i=0,k=0;i<p.count;i++,k+=14){
   data[k]=p.getX(i);data[k+1]=p.getY(i);data[k+2]=p.getZ(i)
   data[k+3]=n?.getX(i)??0;data[k+4]=n?.getY(i)??0;data[k+5]=n?.getZ(i)??1
   data[k+6]=uv?.getX(i)??0;data[k+7]=uv?.getY(i)??0
   data[k+8]=col?.getX(i)??1;data[k+9]=col?.getY(i)??1;data[k+10]=col?.getZ(i)??1
   data[k+11]=col&&col.itemSize>3?col.getW(i):1
   data[k+12]=uv1?.getX(i)??0;data[k+13]=uv1?.getY(i)??0
  }
  this.device.queue.writeBuffer(slot.buffer,0,data)
  if(slot.stamp)slot.staging=data
  slot.attributes=attributes;slot.stamp=revision
  return slot.buffer
 }
 bind(o:GeometryObject,program?:Program,group?:Group):Bindings|undefined{
  const g=o.geometry,idx=g.index,instances=o instanceof T.InstancedMesh
  const {first,count}=drawRange(g,group)
  let amount=instances?o.count:g instanceof T.InstancedBufferGeometry?g.instanceCount:1
  if(!count||!amount||o instanceof T.LineLoop&&count<2)return
  let layout=mesh,key='mesh'
  const points=!!program?.points
  const buffers:GPUBuffer[]=[]
  if(program){
   layout=[];key=''
   for(const input of program.attributes){
    const attr=sourceAttribute(o,input.name)
    if(!attr&&['uv','uv1','color'].includes(input.name)){
     // ShaderMaterial provides these three constant streams when the
     // underlying geometry omits a corresponding buffer.
     layout.push({...attributeLayout(input,points),arrayStride:0})
     buffers.push(input.name==='color'?this.white:this.origin)
     key+='c'
     continue
    }
    if(!attr)throw Error('Missing attribute '+input.name+' in '+program.label)
    const perInstance=points||instanceAttribute(attr)
    layout.push(attributeLayout(input,perInstance));key+=perInstance?'i':'v'
    const owner=instances&&(attr===o.instanceMatrix||attr===o.instanceColor)?o:g
    buffers.push(this.attribute(owner,input.name,attr,input.size))
    if(perInstance&&!points)amount=Math.min(attr.count,amount)
   }
  }else{
   buffers.push(this.physical(g))
   if(instances){
    const color=o.instanceColor
    buffers.push(this.attribute(o,'instanceMatrix',o.instanceMatrix,16),color?this.attribute(o,'instanceColor',color,3):this.white)
    layout=color?instanced:plainInstances;key=color?'coloured':'instances'
   }
  }
  if(!Number.isFinite(amount))amount=1
  const binding:Bindings={buffers,layout,key,instances:amount,first,count,points}
  if(o instanceof T.LineLoop&&!points){
   const loop=this.loopIndex(g,first,count,group)
   binding.index=loop.index;binding.format=loop.format
   binding.first=0;binding.count=count+1
  }else if(idx&&!points){
   binding.index=this.index(g,idx)
   binding.format=idx.array instanceof Uint32Array?'uint32':'uint16'
  }
  return binding
 }
 dispose(){
  for(const entry of this.objects.values())entry.release()
  this.white.destroy();this.origin.destroy()
 }
}
export function drawBuffers(pass:GPURenderPassEncoder,b:Bindings){
 for(let i=0;i<b.buffers.length;i++)pass.setVertexBuffer(i,b.buffers[i])
 if(b.index){
  pass.setIndexBuffer(b.index,b.format!)
  pass.drawIndexed(b.count,b.instances,b.first)
 }else if(b.points)pass.draw(6,b.count,0,b.first)
 else pass.draw(b.count,b.instances,b.first)
}
