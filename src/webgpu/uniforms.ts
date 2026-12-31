import * as T from 'three'
import type {Builtins,GeometryObject,GpuUniform} from './abi'

const mv=new T.Matrix4(),normal=new T.Matrix3(),eye=new T.Vector3()
const screen=new T.Vector2()

// The shader ABI uses std140 offsets, column-major matrices, and a full
// 16-byte stride for array elements and matrix columns. Keep the CPU orbit
// and camera arithmetic in doubles until this final upload boundary.
export function builtins(object:GeometryObject,camera:T.Camera,w:number,h:number):Builtins{
 mv.multiplyMatrices(camera.matrixWorldInverse,object.matrixWorld)
 return {
  modelMatrix:object.matrixWorld,modelViewMatrix:mv,
  viewMatrix:camera.matrixWorldInverse,projectionMatrix:camera.projectionMatrix,
  normalMatrix:normal.getNormalMatrix(mv),cameraPosition:eye.setFromMatrixPosition(camera.matrixWorld),
  isOrthographic:camera instanceof T.OrthographicCamera,gpuViewportSize:screen.set(w,h)
 }
}

function scalar(value:unknown){
 return typeof value==='number'?value:typeof value==='boolean'?+value:0
}

export function packUniforms(target:Float32Array,layout:GpuUniform[],values:Record<string,T.IUniform>,base:Builtins){
 const integers=new Int32Array(target.buffer,target.byteOffset,target.length)
 target.fill(0)
 for(const field of layout){
  const value=values[field.name]?.value??base[field.name]
  if(value==null)continue
  const out=field.kind==='float'?target:integers
  for(let i=0;i<field.count;i++){
   const k=(field.offset+field.stride*i)/4
   const v=field.count>1||field.array?(value as unknown[])[i]:value
   if(field.columns>1){
    const elems=(v as T.Matrix3|T.Matrix4)?.elements??v as number[]
    for(let j=0;j<field.columns;j++)for(let r=0;r<field.rows;r++)out[k+j*4+r]=elems[j*field.rows+r]
   }else if(field.rows===1)out[k]=scalar(v)
   else if(v instanceof T.Color){
    out[k]=v.r;out[k+1]=v.g;out[k+2]=v.b
    if(field.rows===4)out[k+3]=1
   }else if(v instanceof T.Vector2||v instanceof T.Vector3||v instanceof T.Vector4||v instanceof T.Quaternion){
    out[k]=v.x;out[k+1]=v.y
    if(field.rows>2)out[k+2]='z' in v?v.z:0
    if(field.rows>3)out[k+3]='w' in v?v.w:1
   }else if(v){
    const raw=v as number[]
    for(let r=0;r<field.rows;r++)out[k+r]=raw[r]??0
   }
  }
 }
}

// All per-object constants are staged in one aligned upload per frame.
// Dynamic offsets let the material and texture bind groups survive motion.
export class UniformArena{
 private heap=new ArrayBuffer(0)
 get blocks(){return this.heap}
 private alignment:number
 buffer!:GPUBuffer
 private used=0
 constructor(private device:GPUDevice){
  this.alignment=device.limits.minUniformBufferOffsetAlignment
 }
 stride(size:number){return Math.ceil(size/this.alignment)*this.alignment}
 begin(bytes:number){
  this.used=0
  if(bytes<=this.heap.byteLength)return
  const size=Math.max(65536,2**Math.ceil(Math.log2(bytes)))
  this.heap=new ArrayBuffer(size)
  this.buffer?.destroy()
  this.buffer=this.device.createBuffer({label:'Flight draw uniforms',size,usage:GPUBufferUsage.UNIFORM|GPUBufferUsage.COPY_DST})
 }
 allocate(size:number){
  const offset=this.used
  this.used+=this.stride(size)
  return new Float32Array(this.heap,offset,size/4)
 }
 flush(){
  if(this.used)this.device.queue.writeBuffer(this.buffer,0,this.heap,0,this.used)
 }
 dispose(){this.buffer?.destroy()}
}
