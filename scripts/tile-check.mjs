import {pilot} from './browser.mjs'
import assert from 'node:assert/strict'

// Use the real orbit tiles without rendering a flight. Exercise sharing
// across longitude zero, an aborted request and an unavailable decoder.
const touch=!!process.env.MOBILE
const {browser,p,base,errors}=await pilot({width:touch?390:1240,height:touch?844:760,touch,local:true})
try{
 const path=base+'terrain-test'
 await p.route(path,r=>r.fulfill({contentType:'text/html',body:'<!doctype html><meta name="viewport" content="width=device-width">' }))
 await p.goto(path)
 const result=await p.evaluate(async()=>{
  const {GroundTiles}=await import('/space/src/view/tiles.ts')
  const {smallDevice}=await import('/space/src/view/assets.ts')
  let live=0,peak=0,total=0,fail=false,interrupt
  const tracked=new WeakSet()
  const decode=window.createImageBitmap,release=ImageBitmap.prototype.close
  window.createImageBitmap=async function(...args){
   if(fail)throw Error('Decoder failure')
   const bitmap=await decode.call(window,...args)
   tracked.add(bitmap)
   total++
   peak=Math.max(peak,++live)
   interrupt?.abort()
   return bitmap
  }
  ImageBitmap.prototype.close=function(){
   if(tracked.delete(this))live--
   return release.call(this)
  }
  const state={s:{primary:'moon'},d:{alt:100000},actualRate:500}
  const tiles=new GroundTiles()
  tiles.update(state,true,1)
  const load=(x,y)=>tiles.load('moon',x,y,(interrupt||new AbortController()).signal)
  await load(11,2)
  const before=tiles.map.value.image
  const first=total,width=before.width
  await load(0,2)
  const overlap=total-first,mosaic=tiles.map.value.image
  const reused=before.width===0&&before.height===0
  const fresh=new GroundTiles()
  await fresh.load('moon',0,2,new AbortController().signal)
  const a=fresh.map.value.image.getContext('2d'),b=mosaic.getContext('2d')
  let different=0
  for(let y=0;y<width;y+=128){
   const block=Math.min(128,width-y)
   const left=new Uint32Array(a.getImageData(0,y,width,block).data.buffer)
   const right=new Uint32Array(b.getImageData(0,y,width,block).data.buffer)
   for(let i=0;i<left.length;i++)if(left[i]!==right[i])different++
  }
  fresh.clear()
  interrupt=new AbortController()
  await load(0,3)
  const aborted=interrupt.signal.aborted&&mosaic===tiles.map.value.image&&tiles.key==='0_2'
  interrupt=undefined
  let failed=false
  fail=true
  try{await load(0,3)}catch(e){if(e.message!=='Decoder failure')throw e;failed=true}
  fail=false
  const kept=failed&&mosaic===tiles.map.value.image&&mosaic.width===width
  const restart=total
  await load(0,3)
  const retried=total-restart
  const active=tiles.map.value.image
  state.d.alt=1500000
  tiles.update(state,true,1)
  const released=!active.width&&!active.height&&tiles.body.value===-1
  return {compact:smallDevice(),width,first,overlap,reused,different,aborted,kept,retried,released,live,peak}
 })
 console.log('Lunar terrain',result)
 assert.deepEqual(result,{compact:touch,width:touch?2048:3840,first:4,overlap:2,reused:true,different:0,
  aborted:true,kept:true,retried:2,released:true,live:0,peak:1})
 assert.deepEqual(errors,[])
}finally{await browser.close()}
