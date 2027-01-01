import {chromium,webkit} from 'playwright'
import fs from 'node:fs'
import path from 'node:path'

export async function pilot({width=1280,height=720,pixelRatio=1,touch=false,quality='auto',local=false,hardware=false}={}){
 const url=new URL(local?'http://127.0.0.1:5178/space/':process.env.TEST_BASE||'https://arizzi74.github.io/perilune/play/')
 if(url.username||url.password)throw Error('Use a browser test URL without embedded credentials')
 url.pathname=url.pathname.replace(/\/?$/,'/')
 const base=url.href
 const exec=process.env.CHROMIUM||[chromium.executablePath(),process.env.HOME+'/.cache/ms-playwright/chromium-1243/chrome-linux-arm64/chrome'].find(s=>fs.existsSync(s))
 const args=hardware?[]:['--no-sandbox','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader','--disable-dev-shm-usage','--ignore-gpu-blocklist']
 if(!hardware&&process.env.OPTICS==='ultra')args.push('--enable-unsafe-webgpu','--enable-features=Vulkan,WebGPUService','--use-vulkan=swiftshader')
 const apple=process.env.TEST_ENGINE==='webkit'
 const wpe=process.env.WEBKIT||[webkit.executablePath(),path.resolve('checks/browsers/webkit-2413/pw_run.sh'),process.env.HOME+'/.cache/ms-playwright/webkit-2359/pw_run.sh'].find(s=>fs.existsSync(s))
 const env={...process.env}
 delete env.OPENAI_API_KEY
 delete env.API_KEY
 // PulseAudio can expose a socket with no working output in headless Linux.
 // Use GStreamer's synchronized dummy sink for these WebKit tests.
 if(apple&&process.platform==='linux'&&!env.PULSE_SERVER){
  env.GST_PLUGIN_FEATURE_RANK??='pulsesink:0,osssink:0,oss4sink:0,alsasink:0,jackaudiosink:0,pipewiresink:0,openalsink:0'
 }
 const browser=apple?await webkit.launch({headless:true,executablePath:wpe,env:{...env,LIBGL_ALWAYS_SOFTWARE:'1',WEBKIT_DISABLE_DMABUF_RENDERER:'1'}}):await chromium.launch({executablePath:exec,headless:!hardware,args,env})
 const context=await browser.newContext({viewport:{width,height},deviceScaleFactor:pixelRatio,isMobile:touch,hasTouch:touch})
 const p=await context.newPage()
 if(apple){console.log('WebKit',browser.version());p.on('crash',()=>console.error('Page crashed'))}
 const errors=[]
 const error=m=>{console.error(m);errors.push(String(m))}
 p.on('pageerror',err=>error(err.message+' '+err.stack))
 p.on('console',m=>{
  if(m.type()==='error'||/INVALID_|\bGL ERROR|violates the following|WebGL context lost/.test(m.text()))error(m.text().slice(-800))
 })
 p.on('requestfailed',r=>{if(r.failure()?.errorText!=='net::ERR_ABORTED')error('fail '+r.url()+' '+r.failure()?.errorText)})
 p.on('response',r=>{if(r.status()>=400)error(r.status()+' '+r.url())})
 p.setDefaultTimeout(apple?120000:90000)
 fs.mkdirSync('checks',{recursive:true})
 await p.addInitScript(settings=>{localStorage.setItem('perilune.settings',JSON.stringify(settings))},{quality,audio:process.env.SILENT?false:process.env.SOUND?true:undefined})
 const open=async()=>{
  const r=await p.goto(base,{waitUntil:'domcontentloaded'})
  console.log('status',r.status(),r.url())
  if(r.status()!==200)throw Error('Authentication or HTTP error')
  await p.waitForSelector('#talk',{state:'visible'})
  await p.waitForSelector('#boot',{state:'detached'})
  await p.waitForFunction(()=>document.querySelector('#elapsed')?.textContent!=='00:00:00')
 }
 const click=s=>p.locator(s).filter({visible:true}).first().click()
 const action=(a)=>click('[data-action="'+a+'"]')
 const shot=t=>p.screenshot({path:'checks/'+t+'.png',animations:'disabled'})
 return {p,browser,context,open,errors,click,action,shot,base}
}
