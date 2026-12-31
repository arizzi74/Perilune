// npm run build:site builds the game with a relative base first. The
// landing page and the installed app can then share any Pages directory.
import assert from 'node:assert/strict'
import {constants} from 'node:fs'
import {copyFile,lstat,mkdir,mkdtemp,readFile,readdir,rename,rm,writeFile} from 'node:fs/promises'
import {dirname,join} from 'node:path'
import {fileURLToPath} from 'node:url'
import {flightPackage,gamePolicy,versionedWorker} from './pwa-build.mjs'

const root=fileURLToPath(new URL('../',import.meta.url))
const site=join(root,'site'),game=join(root,'dist'),out=join(root,'dist-site')
const landing=/^(?:index\.html|site\.js|styles\.css|sitemap\.xml|images\/[\w-]+\.(?:webp|jpe?g|png)|fonts\/[\w.-]+\.(?:woff2|txt)|films\/[\w-]+\.(?:mp4|en\.vtt))$/
const bundle=/^assets\/[\w.-]+-[\w-]{8}\.(?:js|css|woff2|bin)$/
const staticGame=/^(?:index\.html|tour\.html|sources\.html|sw\.js|microphone\.js|maps\/start\.js|manifest\.webmanifest|licenses\.txt|mark\.svg|icons\/perilune\.svg|maps\/etopo\.gz|maps\/pl01\.ao|(?:[\w-]+\/)*[\w-]+\.(?:webp|jpg|png|pdf|mp3|mp4|en\.vtt|bin))$/
const privatePath=/(?:^|\/)(?:\.|(?:private|server|deploy|inbound|checks|tests|node_modules|src|credentials?|secrets?)(?:\.|\/|$))/i
const secret=/-----BEGIN (?:[A-Z]+ )?PRIVATE KEY-----|\bsk-(?:(?:proj|svcacct)-)?[A-Za-z0-9_-]{32,}|\bgh[pousr]_[A-Za-z0-9_]{32,}|\bgithub_pat_[A-Za-z0-9_]{22,}|\b[A-Z_]*API_KEY\s*[:=]\s*["']?[A-Za-z0-9_-]{20,}/
const marker=file=>file==='.nojekyll'||file==='play/.nojekyll'
const text=file=>readFile(file,'utf8')

// Inspect directories before descending, including the input roots.
// Neither a symlink nor a special file may enter the published tree.
async function collect(files,dir,prefix=''){
 assert.ok((await lstat(dir)).isDirectory(),'Expected a real directory at '+dir)
 for(const name of await readdir(dir)){
  const file=prefix+name,path=join(dir,name),stat=await lstat(path)
  if(marker(file)){
   assert.ok(stat.isFile()&&!stat.size,'Invalid '+file)
   files.set(file,{path,size:0})
   continue
  }
  assert.ok(!privatePath.test(file),'Hidden or private entry '+file)
  if(stat.isDirectory()){
   assert.ok(/^[\w-]+$/.test(name),'Invalid directory '+file)
   if(!prefix)assert.ok(['images','films','fonts'].includes(name)||dir===out&&name==='play',
    'Unexpected site directory '+name)
   await collect(files,path,file+'/')
   continue
  }
  const allowed=file.startsWith('play/')?bundle.test(file.slice(5))||staticGame.test(file.slice(5)):landing.test(file)
  assert.ok(stat.isFile()&&allowed&&!files.has(file),'Unexpected site entry '+file)
  assert.ok(stat.size>0&&stat.size<100*1024*1024,'Invalid Pages file size for '+file)
  files.set(file,{path,size:stat.size})
 }
}

async function verify(files){
 for(const [file,{path}] of files){
  if(/\.(?:html|css|js|svg|txt|xml|vtt|webmanifest)$/.test(file))
   assert.ok(!secret.test(await text(path)),'Possible credential in '+file)
 }
 const read=name=>text(files.get(name)?.path??assert.fail('Missing '+name))
 const manifest=JSON.parse(await read('play/manifest.webmanifest'))
 assert.ok(manifest.scope==='./'&&manifest.start_url==='./'&&manifest.id===undefined,'Run npm run build:pages first')
 const index=await read('play/index.html'),tour=await read('play/tour.html')
 assert.ok(index.includes(gamePolicy)&&index.includes('href="./manifest.webmanifest"')&&
  index.includes('src="./assets/index-'),'Missing relative game entry')
 const entries=[...files.keys()].filter(file=>file.startsWith('play/assets/')).map(file=>file.slice(5))
 const pkg=await flightPackage(game,entries,'./')
 const worker=versionedWorker(await text(join(root,'public/sw.js')),pkg)
 assert.ok(await read('play/sw.js')===worker,'Rebuild the game and its service worker together')
 for(const name of entries.filter(name=>name.startsWith('assets/tour-')))
  assert.ok(tour.includes('"./'+name+'"'),'Unknown tour module '+name)
 assert.ok(await read('play/microphone.js')===await text(join(root,'public/microphone.js')),'Unknown microphone module')

 // Resolve links at a non-root mount to catch accidental absolute paths.
 const mount=new URL('https://static.invalid/project/')
 function local(url,from=''){
  if(url.startsWith('#'))return
  const resolved=new URL(url,mount.href+from)
  assert.ok(resolved.href.startsWith(mount.href+from),'Expected a relative link in '+(from||'site'))
  const file=resolved.pathname.slice(mount.pathname.length)
  assert.ok(files.has(file.endsWith('/')?file+'index.html':file),'Missing site asset '+file)
 }
 const home=await read('index.html')
 assert.ok(/href="(?:\.\/)?play\/"/.test(home),'Missing Play link')
 const scripts=html=>[...html.matchAll(/<script\b([^>]*)>/gi)].map(([,attrs])=>
  attrs.match(/\ssrc=["'](?:\.\/)?([^"']+)["']/i)?.[1])
 assert.deepEqual(scripts(home),['site.js'],'Unexpected landing page script')
 assert.deepEqual(scripts(index),['maps/start.js',entries.find(file=>/^assets\/index-.*\.js$/.test(file))])
 assert.deepEqual(scripts(tour),[entries.find(file=>/^assets\/tour-.*\.js$/.test(file))])
 assert.deepEqual(scripts(await read('play/sources.html')),[])
 for(const [html,from] of [[home,''],[index,'play/'],[tour,'play/']]){
  for(const [,attr,url] of html.matchAll(/\s(href|src|poster|data-small|data-large)=["']([^"']+)["']/g)){
   if(attr==='href'&&url.startsWith('https://'))continue
   local(url,from)
  }
 }
 for(const [,set] of home.matchAll(/\ssrcset="([^"]+)"/g))
  for(const entry of set.split(','))local(entry.trim().split(/\s+/)[0])
 for(const [,url] of (await read('styles.css')).matchAll(/url\(\s*["']?([^\s"')]+)/g))local(url)
 for(const [,url] of (await read('site.js')).matchAll(/["']((?:\.\/)?(?:images|films|play)\/[\w./-]+)["']/g))local(url)
}

const files=new Map()
await collect(files,site)
await collect(files,game,'play/')
for(const name of ['.nojekyll','play/.nojekyll'])files.set(name,{size:0})
const bytes=[...files.values()].reduce((sum,file)=>sum+file.size,0)
assert.ok(bytes+1024*files.size<1_000_000_000,'Site exceeds the Pages limit including archive overhead')
await verify(files)

// Do not remove arbitrary user directories, even if named dist-site.
const current=()=>lstat(out).catch(e=>{if(e.code!=='ENOENT')throw e})
const existing=await current()
if(existing){
 const previous=new Map()
 await collect(previous,out)
 if((await readdir(out)).length){
  for(const name of ['index.html','site.js','.nojekyll','play/.nojekyll','play/index.html','play/sw.js'])
   assert.ok(previous.has(name),'Refusing to overwrite an unrelated dist-site directory')
  assert.match(await text(previous.get('play/sw.js').path),/^const release=\{"id":"[a-f0-9]{24}","scope":"\.\/"/m)
 }
}

// Prepare the entire next release before replacing the previous one.
const stage=await mkdtemp(join(root,'.perilune-site-')),backup=stage+'.old'
try{
 for(const [file,{path,size}] of files){
  const target=join(stage,file)
  await mkdir(dirname(target),{recursive:true})
  if(path)await copyFile(path,target,constants.COPYFILE_EXCL|constants.COPYFILE_FICLONE)
  else await writeFile(target,'',{flag:'wx'})
  assert.equal((await lstat(target)).size,size,'File changed while copying '+file)
 }
 const next=await current()
 assert.ok(next?.ino===existing?.ino&&next?.dev===existing?.dev&&next?.mtimeMs===existing?.mtimeMs,
  'dist-site changed during the build')
 if(existing)await rename(out,backup)
 try{await rename(stage,out)}
 catch(error){
  if(existing)await rename(backup,out)
  throw error
 }
 if(existing)await rm(backup,{recursive:true})
}finally{await rm(stage,{recursive:true,force:true})}
console.log('Built dist-site with play/, '+files.size+' files, '+(bytes/1e6).toFixed(2)+' MB')
