// The chart embeds each original JPEG. Keep a reproducible build even
// after the WebGPU capture directories have been cleared.
import {existsSync} from 'node:fs'
import {readFile} from 'node:fs/promises'
import {createHash} from 'node:crypto'
import sharp from 'sharp'

// Chromium puts its full user agent, OS and clock into the document
// information. Keep only the guide title. Blank the remaining dictionary
// bytes in place so links, object offsets and original JPEGs stay intact.
export function publicationPdf(pdf){
 const head=pdf.subarray(0,2048).toString('latin1')
 const info=/\n1 0 obj\s*<<\/Title <[0-9A-Fa-f]+>([\s\S]*?)>>\s*endobj/.exec(head)
 if(!info)throw Error('Unexpected Chromium PDF information block')
 const start=info.index+info[0].indexOf('>')+1
 pdf.fill(32,start,start+info[1].length)
 return pdf
}

const plates={
 mercury:'714956b08e66ee0fe8e0f1f215541c3e69826f2e6d28ba5c5383b54c13a23fcb',
 venus:'fd882c4cdb226c0be1aebd0329b16996541c9d8b03728e89bea313effb203687',
 earth:'a3df775879430c3d955a5d885232a59e2dc72a9ea64c3b2ba18274f56d5a2f5e',
 mars:'b2df842437604d807dd4b15609eb8374d977cc756ae5963f8cd2686658a5d923',
 jupiter:'e718a6ed930c711ca66173fc3ef884fa45302fd9c12d465c69a8a8edad859ba2',
 saturn:'b094d5b5d395c9fbcbdeee447d12454187755618a4c43fae05059599a63b39d4',
 uranus:'7ff03c3240b072223f3100c9fe9d73c1e59d4d7f669026a9b88037e7b6c23e1b',
 neptune:'b46a92a30101086acb7430fd01d282e1f697b3e505d4eef6613815347135efa0',
 Threshold:'b9ea7bc6d6b5f9a0f562775eec2e2921fe8835ea0e2da517c941344e28b4853b',
 Guild:'1d5a0baeec2d64e00e2296ebe016478ced38d35c891687e8f934ed705f8e7754'
}
export function archivedJpegs(pdf){
 const photos=new Map()
 for(const m of pdf.toString('latin1').matchAll(/\/DCTDecode[^>]{0,80}?\/Length (\d+)>>\s*stream\r?\n/g)){
  const offset=m.index+m[0].length
  const jpg=pdf.subarray(offset,offset+Number(m[1]))
  photos.set(createHash('sha256').update(jpg).digest('hex'),jpg)
 }
 return photos
}
let chart
export async function linerPlate(id){
 if(!Object.hasOwn(plates,id))throw Error('Unknown flight chart plate '+id)
 const solar=id===id.toLowerCase()
 const source=solar?'checks/hx/render-webgpu/through-'+id+'.png':'checks/regatta/traffic/hero/'+id+'.png'
 if(existsSync(source)){
  const image=sharp(source)
  if(solar)image.resize({width:960,withoutEnlargement:true})
  return image.jpeg({quality:93,chromaSubsampling:'4:4:4'}).toBuffer()
 }
 chart??=readFile('public/heighliners-chart.pdf').then(archivedJpegs)
 const jpeg=(await chart).get(plates[id])
 if(!jpeg)throw Error('Restore '+source+' or the published Heighliner chart')
 return jpeg
}
