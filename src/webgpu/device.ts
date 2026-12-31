import type {OpticsMode} from '../expedition/optics'

export function requestedRenderer():OpticsMode|undefined{
 const renderer=new URLSearchParams(location.search).get('renderer')
 if(renderer==='webgpu')return 'ultra'
 if(renderer==='webgl'||renderer==='webgl2')return 'standard'
 if(renderer==='cinema')return 'cinema'
}

// A shared flight can request a particular display budget without
// overwriting the graphics preference saved for other flights.
export function requestedQuality(){
 const quality=new URLSearchParams(location.search).get('quality')
 if(quality==='high'||quality==='low'||quality==='auto')return quality
}

export function initialOptics():OpticsMode{
 const request=requestedRenderer()
 if(request)return request
 try{
  const mode=JSON.parse(localStorage.getItem('perilune.settings')||'{}').optics
  if(mode==='standard'||mode==='cinema'||mode==='ultra')return mode
 }catch{}
 return 'auto'
}

// Automatic mode ignores CPU-backed adapters. An explicit selection also
// allows software rendering so the complete native path can be validated.
export async function flightDevice(mode:OpticsMode):Promise<GPUDevice|undefined>{
 if((mode!=='ultra'&&mode!=='auto')||!navigator.gpu)return
 try{
  const acquire=()=>navigator.gpu.requestAdapter({powerPreference:'high-performance'})
  const eligible=(adapter:GPUAdapter|null)=>{
   if(!adapter)return
   const info=adapter.info
   const software=info?.isFallbackAdapter||(adapter as {isFallbackAdapter?:boolean}).isFallbackAdapter||
    /swiftshader|llvmpipe|software/i.test([info?.architecture,info?.description].join(' '))
   if(mode==='auto'&&software)return
   return adapter
  }
  const adapter=eligible(await acquire())
  if(!adapter)return
  const label='Perilune · native flight'
  if(!adapter.features?.has('timestamp-query'))return await adapter.requestDevice({label})
  try{return await adapter.requestDevice({label,requiredFeatures:['timestamp-query']})}
  catch{
   // A driver can reject optional diagnostics after discovery. A device
   // request consumes its adapter, so retry core flight on a fresh one.
   const retry=eligible(await acquire())
   return await retry?.requestDevice({label})
  }
 }catch{return}
}

export async function initialDevice(mode:OpticsMode,deadline=4500){
 // Firmware and driver initialization can block during startup. The existing
 // renderer remains available if an adapter takes too long to respond.
 let timeout=0,late=false
 const arrival=flightDevice(mode).then(device=>{if(late)device?.destroy();else return device})
 const limit=new Promise<undefined>(done=>{timeout=window.setTimeout(()=>{late=true;done(undefined)},deadline)})
 try{return await Promise.race([arrival,limit])}
 finally{window.clearTimeout(timeout)}
}

// Use a single budget across shader downloads and asynchronous compilation.
// The request may still complete after a WebGL frame has been presented.
export async function withinWarmup(work:Promise<unknown>|undefined,until:number){
 if(!work)return true
 const remaining=until-performance.now()
 if(remaining<=0)return false
 let timer=0
 const limit=new Promise<false>(resolve=>{timer=window.setTimeout(()=>resolve(false),remaining)})
 try{return await Promise.race([work.then(()=>true),limit])}
 finally{window.clearTimeout(timer)}
}
