import {pilot} from './browser.mjs'
import {mkdirSync} from 'node:fs'
import assert from 'node:assert/strict'
const {p,errors,browser,base,shot}=await pilot({width:974,height:451,local:true,quality:'low',touch:true})
mkdirSync('checks/headset',{recursive:true})
try{
 await p.addInitScript(()=>{
  const raf=window.requestAnimationFrame;window.requestAnimationFrame=fn=>fn.name==='animate'?0:raf(fn)
  const session=window.simSession=new EventTarget()
  const ref=new EventTarget()
  Object.assign(session,{requestReferenceSpace:async()=>ref,updateRenderState(){},inputSources:[],visibilityState:'visible',requestAnimationFrame:cb=>{window.xrDraw=cb;return 3},end:async()=>session.dispatchEvent(new Event('end'))})
  Object.defineProperty(navigator,'xr',{value:Object.assign(new EventTarget(),{isSessionSupported:async()=>true,requestSession:async()=>session})})
  WebGL2RenderingContext.prototype.makeXRCompatible=async()=>{}
  window.XRWebGLLayer=class Layer{
   constructor(session,gl){
    const t=gl.createTexture()
    gl.bindTexture(gl.TEXTURE_2D,t)
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,774,371,0,gl.RGBA,gl.UNSIGNED_BYTE,null)
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR)
    this.framebuffer=window.xrFb=gl.createFramebuffer()
    gl.bindFramebuffer(gl.FRAMEBUFFER,this.framebuffer)
    gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,t,0)
    gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.bindTexture(gl.TEXTURE_2D,null)
    view.renderer.resetState()
   }
   getViewport(eye){return {width:387,height:371,x:eye.eye==='left'?0:387,y:0}}
  }
 })
 await p.goto(base+'?expedition=director')
 await p.waitForFunction(()=>window.view?.ready&&!document.querySelector('#boot'),null,{polling:100})
 await p.evaluate(()=>{controls.exp.choose('stereo');controls.exp.tick(.05)})
 await shot('headset/phone')
 const result=await p.evaluate(async()=>{
  const ex=controls.exp,x=ex.headset
  x.close()
  await x.open()
  const pose=x=>({orientation:{x:0,y:0,z:0,w:1},position:{x,y:0,z:0}})
  const eye=(name,pos)=>({eye:name,transform:pose(pos),projectionMatrix:new Float32Array([1.13,0,0,0,0,1.15,0,0,pos*2.7,0,-1,-1,0,0,-.07,0])})
  const gl=view.renderer.getContext(),pre=flight.time
  const getViewerPose=()=>({transform:pose(0),views:[eye('left',-.032),eye('right',.032)]})
  xrDraw(1092,{session:simSession,getViewerPose})
  const eyePixels=new Uint8Array(774*371*4),code=gl.getError()
  gl.bindFramebuffer(gl.READ_FRAMEBUFFER,xrFb)
  gl.readPixels(0,0,774,371,gl.RGBA,gl.UNSIGNED_BYTE,eyePixels)
  gl.bindFramebuffer(gl.READ_FRAMEBUFFER,null)
  const end=gl.getError()
  let left=0,right=0,diff=0
  for(let y=0;y<371;y++){
   for(let x=0;x<387;x++){
    const a=eyePixels[(y*774+x)*4],b=eyePixels[(y*774+x+387)*4]
    left+=a;right+=b;diff+=Math.abs(a-b)
   }
  }
  const elapsed=flight.time-pre,active=x.active
  x.close()
  return {code,end,left,right,diff,elapsed,active,restored:!x.active&&view.canvas.width>387}
 })
 console.log('Emulated stereo views',result)
 assert.equal(result.code,0);assert.equal(result.end,0)
 assert.ok(result.active&&result.restored&&result.left>400000&&result.right>400000&&result.diff>10000)
 assert.ok(Math.abs(result.elapsed-1/90)<.00001)
 assert.deepEqual(errors,[])
}finally{await browser.close()}
