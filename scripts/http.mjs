// Verify the published static build, PWA metadata and retired API routes.
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import path from 'node:path'
const dist=process.env.TEST_DIR||'dist'
const origin='https://iaiabox.modo2.org'
const base=(process.env.TEST_BASE||origin+'/space').replace(/\/$/,'')
if(![origin+'/space','http://127.0.0.1:18519/space'].includes(base))throw Error('Use production or the local Nginx test server')
const check=async(route,code,headers={},options={})=>{
 const r=await fetch(base+route,{headers,method:'GET',redirect:'error',...options})
 assert.equal(r.status,code,route+' should return '+code+' but received '+r.status)
 assert.equal(r.headers.get('www-authenticate'),null)
 assert.equal(r.headers.get('set-cookie'),null)
 return r
}
for(const route of ['/.apikey','/.env','/server/index.mjs','/src/main.ts','/deploy/perilune.service'])await check(route,404)
const index=await fs.readFile(path.join(dist,'index.html'),'utf8')
for(const query of ['','?start=gargantua','?launch=day&step=separation','?journey=wormsign','?journey=odyssey']){
 const r=await check(query,308,{},{redirect:'manual'})
 assert.equal(new URL(r.headers.get('location'),base).href,base+'/'+query)
}
for(const page of ['/','/?journey=odyssey','/?journey=swarm','/?journey=nova','/?journey=europa-dawn','/?start=gargantua','/?launch=day&step=separation','/?heighliner=routes','/?start=earth&heighliner=saturn&linerAt=.35']){
 const r=await check(page,200)
 assert.match(r.headers.get('content-security-policy')||'',/default-src 'none'/)
 assert.ok(r.headers.get('content-security-policy').includes("connect-src 'self' https://api.openai.com;"))
 assert.match(r.headers.get('permissions-policy')||'',/microphone=\(self\)/)
 assert.equal(await r.text(),index)
}
for(const filename of await fs.readdir(dist,{recursive:true})){
 const info=await fs.stat(path.join(dist,filename))
 if(info.isDirectory())continue
 const r=await check('/'+filename,200,{},{method:'HEAD'})
 if(r.headers.has('content-length'))assert.equal(Number(r.headers.get('content-length')),info.size)
}
assert.equal(await (await check('/tour.html',200)).text(),await fs.readFile(path.join(dist,'tour.html'),'utf8'))
for(const file of ['expedition.en.vtt','lesson.en.vtt','liftoff.en.vtt','webgpu.en.vtt','beyond.en.vtt','spacetime.en.vtt','heighliners.en.vtt','imperium.en.vtt']){
 const captions=await check('/'+file,200)
 assert.match(captions.headers.get('content-type'),/^text\/vtt(\s*;|$)/)
 assert.equal(captions.headers.get('cache-control'),'no-cache')
 assert.equal(captions.headers.get('x-content-type-options'),'nosniff')
 assert.equal(await captions.text(),await fs.readFile(dist+'/'+file,'utf8'))
}
for(const [file,mime] of [
 ['preview.mp4','video/mp4'],['fleet.mp4','video/mp4'],['gargantua.mp4','video/mp4'],['fall.mp4','video/mp4'],
 ['expedition.mp4','video/mp4'],['expedition-480.mp4','video/mp4'],['pilot-guide.pdf','application/pdf'],
 ['lesson.mp4','video/mp4'],['lesson-480.mp4','video/mp4'],['lesson.webp','image/webp'],['lesson-posters/8.webp','image/webp'],
 ['liftoff.mp4','video/mp4'],['liftoff-480.mp4','video/mp4'],['liftoff.webp','image/webp'],['liftoff-posters/8.webp','image/webp'],
 ['webgpu.mp4','video/mp4'],['webgpu-480.mp4','video/mp4'],['webgpu.webp','image/webp'],['webgpu-posters/4.webp','image/webp'],
 ['spacetime.mp4','video/mp4'],['spacetime-480.mp4','video/mp4'],['spacetime.webp','image/webp'],['spacetime-posters/7.webp','image/webp'],
 ['heighliners.mp4','video/mp4'],['heighliners-480.mp4','video/mp4'],['heighliners.webp','image/webp'],['heighliners-posters/6.webp','image/webp'],
 ['heighliners-chart.pdf','application/pdf'],
 ['second-sun-guide.pdf','application/pdf'],
 ['imperium/convoys.webp','image/webp'],['imperium/storm-flight.webp','image/webp'],['explore/passage.webp','image/webp'],
 ['imperium/wormsign.webp','image/webp'],['imperium/wormsign-approach.webp','image/webp'],
 ['icons/icon-192.png','image/png'],['icons/icon-512.png','image/png'],['icons/maskable-512.png','image/png'],
 ['icons/apple-touch-icon.png','image/png'],['icons/favicon-32.png','image/png'],
 ['imperium/vernii.webp','image/webp'],['imperium/vernii-lift.webp','image/webp'],
 ['imperium/ix.webp','image/webp'],['imperium/ven.webp','image/webp'],['imperium/palace.webp','image/webp'],
 ['globes/arrakis.webp','image/webp'],['thumbs/krelln.webp','image/webp'],['vehicles/ornithopter.webp','image/webp'],
 ['imperium.mp4','video/mp4'],['imperium-480.mp4','video/mp4'],['imperium-poster.webp','image/webp'],
 ['imperium.webp','image/webp'],['imperium-posters/7.webp','image/webp'],['imperium-guide.pdf','application/pdf'],
 ['spacetime/hypercube.webp','image/webp'],['spacetime/bridge.webp','image/webp'],['spacetime-chart.pdf','application/pdf'],
 ['beyond-1080.mp4','video/mp4'],['beyond.mp4','video/mp4'],['beyond-480.mp4','video/mp4'],['beyond.webp','image/webp'],['beyond-posters/city.webp','image/webp'],
 ['beyond/whirlpool.webp','image/webp'],['score/beyond.mp3','audio/mpeg'],
 ['explore/sites/monolith.webp','image/webp'],['explore/swarm.webp','image/webp'],['explore/nova.webp','image/webp'],
 ['effects/pulse.mp3','audio/mpeg'],['effects/relay.mp3','audio/mpeg'],['effects/impact.mp3','audio/mpeg'],['score/penumbra.mp3','audio/mpeg'],
 ['score/traces.mp3','audio/mpeg'],['trajectories/jupiter.bin','application/octet-stream'],
 ['maps/earth-compact/0-0.webp','image/webp'],['explore/sky/rim.webp','image/webp'],['explore/lights/jupiter.webp','image/webp']
]){
 const bytes=await fs.readFile(dist+'/'+file)
 for(const start of [0,bytes.length-256]){
  const r=await check('/'+file,206,{Range:'bytes='+start+'-'+(start+255)})
  assert.equal(r.headers.get('content-type'),mime)
  assert.equal(r.headers.get('content-range'),'bytes '+start+'-'+(start+255)+'/'+bytes.length)
  assert.deepEqual(Buffer.from(await r.arrayBuffer()),bytes.subarray(start,start+256))
 }
}
for(const file of ['manifest.webmanifest','sw.js']){
 const r=await check('/'+file,200)
 assert.match(r.headers.get('content-type'),file==='sw.js'?/(?:application|text)\/javascript/:/application\/manifest\+json/)
 assert.equal(r.headers.get('cache-control'),'no-cache')
 assert.equal(await r.text(),await fs.readFile(dist+'/'+file,'utf8'))
}
for(const route of ['/api/health','/api/command','/api/voice','/api/voice/login','/api/voice/session']){
 await check(route,404)
 await check(route,404,{},{method:'POST'})
}
console.log('Public HTML, assets, media ranges, PWA, direct API policy and retired routes passed.')
