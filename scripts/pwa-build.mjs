import {createHash} from 'node:crypto'
import {readFile,readdir,writeFile} from 'node:fs/promises'
import {join,resolve} from 'node:path'
import sharp from 'sharp'

// Bound the decoded package, not just its compressed network transfer.
// The simulator streams hundreds of MiB of scenery and films separately.
export const startupLimit=22*1024*1024
const marker='/*PERILUNE_PACKAGE*/null'
const hash=bytes=>createHash('sha256').update(bytes).digest('base64')
const fixed=[
 'index.html','manifest.webmanifest','mark.svg','posters/1.webp',
 'icons/apple-touch-icon.png','icons/favicon-32.png',
 'icons/icon-192.png','icons/icon-512.png','icons/maskable-192.png','icons/maskable-512.png',
 'maps/start.js','maps/coast.bin','maps/etopo.gz','maps/lola.bin',
 'maps/stars.bin','maps/solar.bin','maps/milkyway1536.webp','maps/milkyway.webp',
 'maps/earth2048.webp','maps/ocean2048.webp','maps/clouds2048.jpg','maps/portraits.bin'
]

// One integrity-checked request covers every target in a restored flight.
// A little-endian uint32 prefixes the byte length of the UTF-8 index.
// Its ordered [path, size] entries describe the concatenated WebP files.
// The default Earth and Moon targets retain their original resolution.
export async function writePortraits(dir){
 const thumbs=join(dir,'thumbs')
 const entries=[],images=[]
 for(const file of (await readdir(thumbs)).sort()){
  if(!/^[a-z0-9-]+\.webp$/.test(file))throw Error('Unexpected target image '+file)
  const source=await readFile(join(thumbs,file))
  const preview=await sharp(source).resize({height:104,width:224,fit:'inside',withoutEnlargement:true})
   .webp({quality:82}).toBuffer()
  const image=file==='moon.webp'||file==='earth.webp'||source.length<=preview.length?source:preview
  entries.push(['thumbs/'+file,image.length])
  images.push(image)
 }
 if(!images.length)throw Error('Missing target images')
 const index=Buffer.from(JSON.stringify(entries))
 const size=Buffer.alloc(4)
 size.writeUInt32LE(index.length)
 await writeFile(join(dir,'maps/portraits.bin'),Buffer.concat([size,index,...images]))
}

export async function flightPackage(dir,output,scope){
 // Include both rendering paths and simulation workers. All native
 // shaders must be available to reopen a saved flight without a GPU reset.
 const modules=output.filter(name=>
  /^assets\/[\w.-]+-[\w-]{8}\.(?:js|css|woff2|bin)$/.test(name)&&!name.startsWith('assets/tour-'))
 const plates=(await readdir(join(dir,'maps'))).filter(name=>/^[a-z0-9]+512\.webp$/.test(name))
 const names=[...fixed,...modules,...plates.map(name=>'maps/'+name)].sort()
 const files=[]
 let bytes=0
 for(const name of names){
  const data=await readFile(join(dir,name))
  if(!data.length)throw Error('Empty startup file '+name)
  bytes+=data.length
  if(bytes>startupLimit)throw Error('Offline flight package exceeds '+startupLimit/1048576+' MiB')
  files.push([name,'sha256-'+hash(data)])
 }
 const index=await readFile(join(dir,'index.html'),'utf8')
 const entries=[...index.matchAll(/(?:href|src)="([^"]+)"/g)].map(([,path])=>path)
  .filter(path=>path.startsWith(scope+'assets/'))
 if(!entries.length||entries.some(path=>!modules.includes(path.slice(scope.length))))throw Error('Incomplete offline entry modules')
 return {scope,bytes,files}
}

export function versionedWorker(template,pack){
 if(!template.includes(marker))throw Error('Missing service worker package marker')
 const id=createHash('sha256').update(template).update(JSON.stringify(pack)).digest('hex').slice(0,24)
 return template.replace(marker,JSON.stringify({id,...pack}))
}

// Plain static hosts may supply no security headers. Apply the same
// restricted script, resource and API origins in the document itself.
// frame-ancestors is valid only in the HTTP response header.
export const gamePolicy="default-src 'none'; manifest-src 'self'; script-src 'self'; worker-src 'self' blob:; "+
 "style-src 'self' 'unsafe-inline'; font-src 'self' data:; img-src 'self' data: blob:; media-src 'self' blob:; "+
 "connect-src 'self' https://api.openai.com; base-uri 'none'; form-action 'self'; object-src 'none'"

/** @returns {import('vite').Plugin} */
export function flightOffline(){
 let scope
 return {
  name:'perilune-offline',apply:'build',enforce:'post',
  transformIndexHtml(html,ctx){
   if(!ctx.filename.endsWith('/index.html')&&!ctx.filename.endsWith('\\index.html'))return html
   return html.replace('<meta charset="utf-8">','<meta charset="utf-8">\n  <meta http-equiv="Content-Security-Policy" content="'+gamePolicy+'">')
  },
  configResolved(config){
   scope=config.base
   if(scope!=='./'&&(!/^\/(?:[A-Za-z0-9._~-]+\/)*$/.test(scope)||new URL(scope,'https://localhost').pathname!==scope))
    throw Error('PERILUNE_BASE must be a same-origin directory such as /, /space/ or ./')
  },
  async writeBundle(options,bundle){
   const dir=resolve(options.dir)
   // Manifest ids resolve against the origin, unlike relative icon URLs.
   // A relocatable build takes its identity from the resolved start_url.
   const path=join(dir,'manifest.webmanifest')
   const manifest=JSON.parse(await readFile(path,'utf8'))
   const id=scope==='./'?undefined:scope
   await writeFile(path,JSON.stringify({...manifest,id,start_url:scope,scope},null,2)+'\n')
   const template=await readFile(join(dir,'sw.js'),'utf8')
   await writePortraits(dir)
   const pack=await flightPackage(dir,Object.keys(bundle),scope)
   await writeFile(join(dir,'sw.js'),versionedWorker(template,pack))
   this.info('Offline flight package '+(pack.bytes/1048576).toFixed(2)+' MiB, '+pack.files.length+' files')
  }
 }
}
