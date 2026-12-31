// Build after scripts/textures.mjs when the sky atlas changes. The point
// catalogue in stars.bin remains independent of this diffuse background.
import sharp from 'sharp'
import {chmod} from 'node:fs/promises'

sharp.concurrency(1)
sharp.cache(false)
const sky=sharp('public/maps/milkyway.webp')
const {width,height}=await sky.metadata()
if(width!==3072||height!==1536)throw Error('Expected the 3072 × 1536 sky atlas')
const path='public/maps/milkyway1536.webp'
const result=await sky.resize(1536,768).webp({quality:94,smartSubsample:true,effort:4}).toFile(path)
await chmod(path,0o644)
console.log(path,result.width+' × '+result.height,result.size+' bytes')
