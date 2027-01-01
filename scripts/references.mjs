import assert from 'node:assert/strict'
import {pilot} from './browser.mjs'

const touch=process.env.MOBILE==='1'
const {browser,p,context,open,errors,shot,base}=await pilot({width:touch?390:980,height:touch?820:636,touch,quality:'low'})
const urls=[]
p.on('request',r=>urls.push(r.url()))
const act=async action=>{
 const button=p.locator('[data-action="'+action+'"]').first()
 await (touch?button.tap():button.click())
}
try{
 await open()
 console.log('ready')
 if(!touch){
  await p.keyboard.press('Tab')
  await p.locator('#throttle').focus()
  await p.keyboard.press('ArrowRight')
  await p.keyboard.press('ArrowRight')
  assert.equal(await p.locator('#throttle').inputValue(),'2')
  await p.keyboard.press('ArrowLeft')
  assert.equal(await p.locator('#throttle').inputValue(),'1')
  await p.keyboard.press('x')
  await p.waitForFunction(()=>document.querySelector('#throttle').value==='0')
  await p.locator('#throttle').blur()
  console.log('Keyboard throttle and engine cutoff passed')
 }
 await act('pause')
 await act('settings')
 const guide=p.locator('a[href$="pilot-guide.pdf"]')
 const preview=p.locator('a[href$="preview.mp4"]')
 await preview.scrollIntoViewIfNeeded()
 await shot(touch?'reference-settings-touch':'reference-settings')
 assert.equal(urls.some(u=>/preview\.mp4|pilot-guide\.pdf/.test(u)),false)
 for(const item of [guide,preview]){
  assert.equal(await item.getAttribute('target'),'_blank')
  assert.equal(await item.getAttribute('rel'),'noopener')
 }
 // Test the anchor event through the full game key handler. Prevent viewer
 // plugins from intercepting it after the game has handled the key.
 await p.evaluate(()=>{
  window.opened=[]
  window.addEventListener('click',e=>{
   const a=e.target.closest('a')
   if(a&&!e.defaultPrevented){window.opened.push(a.pathname);e.preventDefault()}
  })
 })
 for(const item of [guide,preview]){
  if(touch)await item.tap()
  else{await item.focus();await p.keyboard.press('Enter')}
 }
 assert.deepEqual(await p.evaluate(()=>window.opened),['pilot-guide.pdf','preview.mp4'].map(file=>new URL(file,base).pathname))
 assert.equal(await p.locator('#panel').getAttribute('data-kind'),'settings')
 console.log('Guide and preview launch only on request')
 const result=await p.evaluate(async source=>{
  const video=document.createElement('video')
  if(!video.canPlayType('video/mp4; codecs="avc1.64001f"'))return 'No H.264 playback in this browser build'
  video.muted=true
  video.playsInline=true
  video.src=source
  document.body.appendChild(video)
  await video.play()
  await new Promise((ok,fail)=>{
   const timeout=setTimeout(()=>fail(Error('Seek timed out')),15000)
   video.onseeked=()=>{clearTimeout(timeout);ok()}
   video.currentTime=16.5
  })
  const info=[video.duration,video.videoWidth,video.videoHeight,video.currentTime]
  video.pause();video.remove()
  return info
 },new URL('preview.mp4',base).href)
 if(Array.isArray(result)){
  assert.ok(Math.abs(result[0]-42)<.05)
  assert.deepEqual(result.slice(1,3),[1280,720])
  assert.ok(result[3]>=16.48)
 }
 console.log('Media',result)
 assert.deepEqual(errors,[])
 console.log('PASS',touch?'touch':'keyboard')
}catch(e){
 console.error('Reference check failed',e)
 await shot('reference-failure'+(touch?'-touch':'')).catch(()=>{})
 process.exitCode=1
}finally{await browser.close()}
