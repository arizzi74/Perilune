// Regenerate the launch icons with node scripts/perilune-icons.mjs.
// The SVG stays editable. Only the platform-specific crop changes.
import {readFile,writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
import sharp from 'sharp'

const root=new URL('../public/icons/',import.meta.url)
const source=await readFile(new URL('perilune.svg',root),'utf8')
const mark='<g id="mark">'
assert.ok(source.includes(mark))
// Preserve the background to the edge of the tile. The most distant
// point of the ship, including its shadow, fits inside the 40% safe radius.
const scale=.7
assert.ok((Math.hypot(450-256,54-256)+7.5)*scale<512*.4)
const safe=source.replace(mark,`<g transform="translate(256 256) scale(${scale}) translate(-256 -256)">`)
const corners=Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512">
  <rect width="512" height="512" rx="114" fill="white"/>
</svg>`)
const outputs=[
 ['icon-1024',1024,'rounded'],
 ['icon-512',512,'rounded'],
 ['icon-192',192,'rounded'],
 ['favicon-32',32,'rounded'],
 ['apple-touch-icon',180,'square'],
 ['maskable-512',512,'maskable'],
 ['maskable-192',192,'maskable']
]
for(const [name,size,shape] of outputs){
 const rounded=shape==='rounded'
 const density=72*Math.max(1,size/256)
 const vector=shape==='maskable'?safe:source
 const drawing=sharp(Buffer.from(vector),{density})
 if(rounded)drawing.composite([{input:corners,density,blend:'dest-in'}])
 const {data,info}=await drawing.ensureAlpha().raw().toBuffer({resolveWithObject:true})
 const pixels=sharp(data,{raw:info}).resize(size,size,{kernel:'lanczos3'})
 if(!rounded)pixels.removeAlpha()
 const png=await pixels.png({compressionLevel:9}).toBuffer()
 const {width,height,hasAlpha}=await sharp(png).metadata()
 assert.ok(width===size&&height===size&&hasAlpha===rounded)
 await writeFile(new URL(name+'.png',root),png)
 console.log(name,size+' px',shape)
}
