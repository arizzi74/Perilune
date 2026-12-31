import assert from 'node:assert/strict'
import {test} from 'node:test'
import {createServer} from 'vite'
import type {FlightFrame} from '../src/webgpu/abi'

function frame(width:number,height:number,quality='high',deep=true){
 return {width,height,quality,cloudy:false,flight:{s:{deep:deep?{}:undefined}}} as FlightFrame
}

test('Deep flight controls local multisampling and sky resolution independently',async()=>{
 const vite=await createServer({optimizeDeps:{noDiscovery:true},server:{middlewareMode:true,hmr:false},appType:'custom'})
 try{
  const {frameSize}=await vite.ssrLoadModule('/src/webgpu/film.ts') as typeof import('../src/webgpu/film')
  const wide=frameSize(frame(2880,1800),false)
  assert.equal(wide.samples,4)
  assert.ok(wide.w*wide.h>=2295000&&wide.w*wide.h<=2300000)
  assert.ok(wide.sw*wide.sh>=1545000&&wide.sw*wide.sh<=1550000)
  assert.ok(Math.abs(wide.w/wide.h-1.6)<.002)
  assert.ok(Math.abs(wide.sw/wide.sh-1.6)<.002)
  assert.deepEqual(frameSize(frame(1440,1000),false),{w:1440,h:1000,sw:1440,sh:1000,samples:4})
  assert.deepEqual(frameSize(frame(390,720,'low'),true),{w:390,h:720,sw:390,sh:720,samples:4})
  const coarse=frameSize(frame(1200,1600,'auto'),true)
  assert.equal(coarse.samples,4)
  assert.ok(coarse.w*coarse.h<=1090000)
  assert.ok(coarse.sw*coarse.sh<=760000)

  // The transient bit is optional. Only single-pass, desktop High
  // graphics may use it to raise the four-sample budget.
  const retina=frame(2654,1490)
  const detail=frameSize(retina,false,true)
  assert.deepEqual([detail.w,detail.h,detail.samples],[2654,1490,4])
  assert.equal(detail.sw,frameSize(retina,false).sw)
  assert.ok(frameSize(retina,false).w<2654)
  assert.deepEqual(frameSize(retina,true,true),frameSize(retina,true))
  for(const opt of [{quality:'auto'},{quality:'low'},{foreground:{} as NonNullable<FlightFrame['foreground']>},
    {orbital:{} as NonNullable<FlightFrame['orbital']>},{photograph:true}]){
   const f={...retina,...opt}
   assert.deepEqual(frameSize(f,false,true),frameSize(f,false,false))
  }
  assert.equal(frameSize(frame(2654,1490,'high',false),false,true).samples,4)
  assert.equal(frameSize(frame(2654,1490,'high',false),false,false).samples,1)
  assert.deepEqual(frameSize(frame(3840,2160),false,true),frameSize(frame(3840,2160),false,false))

  const photo=frameSize({...frame(3840,2160),photograph:true},false)
  assert.deepEqual(photo,{w:3840,h:2160,sw:3840,sh:2160,samples:1})
  const usual={w:2880,h:1800,sw:2880,sh:1800,samples:1}
  assert.deepEqual(frameSize(frame(2880,1800,'high',false),false),usual)
  assert.deepEqual(frameSize({...frame(2880,1800),studio:true},false),usual)
  const cloudy=frameSize({...frame(2880,1800,'high',false),cloudy:true},false)
  assert.deepEqual(frameSize({...frame(2880,1800),cloudy:true},false),cloudy)
  assert.equal(cloudy.w*cloudy.h,2880*1800)
  assert.equal(cloudy.samples,1)
  assert.ok(Math.abs(cloudy.sw*cloudy.sh-1550000)<2500)
 }finally{await vite.close()}
})
