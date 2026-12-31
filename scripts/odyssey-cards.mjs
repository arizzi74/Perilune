// Generate cards from the game renderer with "node scripts/odyssey-film.mjs
// --stills". The optional frame 189 insert is from the scripted close pass.
import sharp from 'sharp'
import {existsSync} from 'node:fs'
import assert from 'node:assert/strict'

const source='checks/odyssey/stills-1920/'
async function resize(name,dest,w,h,quality){
 const raw=sharp(name)
 const {width,height}=await raw.metadata()
 assert.ok(width===1920&&height===1080,'Expected a native Full HD capture for '+dest)
 const info=await raw.removeAlpha().resize(w,h,{fit:'cover',position:'centre'}).webp({quality,effort:6,smartSubsample:true}).toFile(dest+'.webp')
 console.log(dest,info.width,info.height,info.size)
}
const insert='checks/odyssey/film-1920/0189.png'
await resize(existsSync(insert)?insert:source+'pulse.png','public/explore/sites/monolith',900,563,91)
for(const name of ['swarm','nova'])await resize(source+name+'.png','public/explore/'+name,900,563,91)
await resize(source+'nova.png','site/images/dawn-1920',1920,1080,91)
await resize(source+'nova.png','site/images/dawn-740',740,416,90)
