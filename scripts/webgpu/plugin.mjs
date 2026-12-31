import {flightShaders} from './library.mjs'
import {terrainProgram} from './terrain.mjs'

const library='virtual:perilune-flight-shaders'
const prefix='virtual:perilune-wgsl/'
export function flightPrograms(){
 let root,base,building,shaders
 const watched=new Set()
 return {
  name:'perilune-native-shaders',
  configResolved(config){root=config.root;base=config.base;building=config.command==='build'},
  configureServer(server){
   // Recording and regression tests deliberately run with HMR disabled.
   // Invalidate the virtual source table on disk changes in those sessions
   // too, so newly opened tabs cannot pick up a stale variant signature.
   server.watcher.on('change',path=>{
    if(!shaders||!watched.has(path))return
    shaders=undefined
    for(const entry of server.moduleGraph.idToModuleMap.values()){
     if(entry.id==='\0'+library||entry.id?.startsWith('\0'+prefix))server.moduleGraph.invalidateModule(entry)
    }
   })
  },
  resolveId(id){
   if(id===library||id.startsWith(prefix))return '\0'+id
  },
  async load(id){
   if(id[0]!=='\0')return
   id=id.slice(1).split('?')[0]
   if(id!==library&&!id.startsWith(prefix))return
   if(!shaders)shaders=flightShaders(root,path=>{watched.add(path);this.addWatchFile(path)})
   if(id===library){
    const imports=[...shaders.entries()].map(([name,s])=>{
     const module=prefix+name
     const url=building?'import.meta.ROLLUP_FILE_URL_'+this.emitFile({type:'chunk',id:module,name}):
      JSON.stringify(base+'@id/__x00__'+module)
     return `${JSON.stringify(s.id)}:(retry)=>retry?reload(${url}):import(${JSON.stringify(module)})`
    })
    // Keep regular imports statically visible to Vite. Subsequent requests
    // need a fresh URL if a browser has cached the failed module fetch.
    return `let retries=0;
async function reload(path){
 const url=new URL(path,import.meta.url)
 url.searchParams.set('shader-retry',Date.now().toString(36)+'-'+ ++retries)
 return import(/* @vite-ignore */ url.href)
}
export default {${imports.join(',')}}`
   }
   const label=id.slice(prefix.length),input=shaders.get(label)
   if(!input)throw Error('Unknown WebGPU source '+label)
   const {compile}=await import('./compiler.mjs')
   let program
   try{program=terrainProgram(compile(input))}
   catch(error){throw new Error('WebGPU compilation failed for '+label+'\n'+error.message,{cause:error})}
   return 'export default '+JSON.stringify({label,...program})
  }
 }
}
