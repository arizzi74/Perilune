// Check the artifact actually being published. Resolve every product
// relative to the build directory and avoid following symbolic links.
import {readFile,readdir,lstat,writeFile} from 'node:fs/promises'
import path from 'node:path'
import assert from 'node:assert/strict'
import {gamePolicy} from './pwa-build.mjs'
const dir=path.resolve('dist')
const pages=process.argv.includes('--pages')
const read=file=>readFile(path.join(dir,file),'utf8')
const metadata=JSON.parse(await read('manifest.webmanifest'))
assert.equal(metadata.start_url,metadata.scope)
if(pages){
 assert.equal(metadata.start_url,'./','Pages needs a relative base')
 assert.equal(metadata.id,undefined)
}
const html=await read('index.html')
assert.ok(html.includes('"'+metadata.start_url+'assets/'))
assert.ok(html.includes('manifest.webmanifest'))
assert.ok(html.includes('content="'+gamePolicy+'"')&&html.indexOf(gamePolicy)<html.indexOf('<script'),'Missing early content policy')
const sw=await read('sw.js')
assert.ok(!sw.includes('/*PERILUNE_PACKAGE*/null')&&sw.includes('sha256-'),'Missing offline index')
let count=0,total=0
for(const file of await readdir(dir,{recursive:true})){
 const stat=await lstat(path.join(dir,file))
 assert.ok(!stat.isSymbolicLink(),'Unexpected link '+file)
 const name=file.split(path.sep).join('/')
 if(name==='.nojekyll')continue
 assert.ok(!/(^|\/)\.|(^|\/)(?:server|private|deploy|inbound|checks|tests|node_modules|src|credentials?|secrets?)(?:\/|$)|\.(?:pem|pfx|p12|key|env|apikey|htpasswd|map|log|bak|ts|zip|sh)$/i.test(name),'Private or development file in build: '+name)
 if(stat.isDirectory())continue
 assert.ok(stat.isFile(),'Unexpected entry '+name)
 if(pages)assert.ok(stat.size<100*1024*1024,'File exceeds GitHub size limit: '+name)
 if(/\.(?:html?|js|mjs|css|json|webmanifest|txt|svg|vtt)$/i.test(name)){
  const content=await read(name)
  assert.ok(!/-----BEGIN (?:[A-Z]+ )?PRIVATE KEY-----|\bsk-(?:(?:proj|svcacct)-)?[A-Za-z0-9_-]{32,}|\bgh[pousr]_[A-Za-z0-9_]{32,}|\bgithub_pat_[A-Za-z0-9_]{22,}|\b[A-Z_]*API_KEY\s*[:=]\s*["']?[A-Za-z0-9_-]{20,}/.test(content),'Possible secret in '+name)
  assert.ok(!/\/space\/api\/(?:voice|command|health)\b/.test(content),'Obsolete backend route in '+name)
 }
 total+=stat.size
 count++
}
if(pages){
 assert.ok(total+count*1024<1e9,'Site may exceed the Pages size limit')
 await writeFile(path.join(dir,'.nojekyll'),'')
}
console.log((pages?'Relocatable Pages':'Static')+' build verified, '+count+' files, '+(total/1e6).toFixed(2)+' MB')
