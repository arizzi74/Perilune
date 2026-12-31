import {setEarthHeights,setLunarHeights,setWaterMask} from './terrain'

type Reader=(bytes:Uint8Array)=>void
type Preloader=HTMLScriptElement & {layers?:Map<string,Promise<Response|undefined>>}
const cache=new Map<string,Promise<void>>()
async function load(path:string,reader:Reader){
 // Forecast workers load their own maps. In the main window, consume and
 // release the early response if available. A failed prefetch gets one retry.
 const pre=typeof document==='undefined'?null:document.getElementById('terrain-start') as Preloader|null
 const request=pre?.layers?.get(path)
 pre?.layers?.delete(path)
 const res=await request??await fetch(import.meta.env.BASE_URL+'maps/'+path)
 if(!res.ok)throw Error('No data for '+path)
 const data=new Uint8Array(await res.arrayBuffer())
 if(path.endsWith('.gz')&&data[0]===31&&data[1]===139){
  const stream=new Blob([data]).stream().pipeThrough(new DecompressionStream('gzip'))
  reader(new Uint8Array(await new Response(stream).arrayBuffer()))
 }else reader(data)
}
export function terrainLayers(){
 for(const [name,read] of [['coast.bin',setWaterMask],['lola.bin',setLunarHeights],['etopo.gz',setEarthHeights]] as const){
  if(!cache.has(name))cache.set(name,load(name,read).catch(()=>console.warn('Terrain fallback',name)))
 }
 return [...cache.values()]
}
