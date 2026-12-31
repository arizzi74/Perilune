// Link the shared shader graph with the actual Three.js WebGL 2 prefix.
// Compiler acceptance in the WebGPU path alone does not catch all GLSL ES
// reserved identifiers, varying mismatches, or sampler limits.
import {strict as assert} from 'node:assert'
import {pilot} from './browser.mjs'
import {flightShaders} from './webgpu/library.mjs'

const {p,browser,base,errors}=await pilot({width:320,height:240,local:true,quality:'low'})
try{
 await p.goto(base+'sources.html',{waitUntil:'domcontentloaded'})
 const catalog=[...flightShaders(process.cwd())]
 const results=await p.evaluate(async programs=>{
  const T=await import('/space/node_modules/three/build/three.module.js')
  const renderer=new T.WebGLRenderer()
  const camera=new T.PerspectiveCamera(),gl=renderer.getContext()
  const failed=[]
  const geometry=new T.PlaneGeometry(1,1)
  try{
   for(const [name,shader] of programs){
    const material=new T.ShaderMaterial({name,vertexShader:shader.vertex,fragmentShader:shader.fragment,
     vertexColors:name.startsWith("terrain-")?!!shader.defines.USE_COLOR:/\bcolor\b/.test(shader.vertex),defines:{...shader.defines}})
    delete material.defines.PERILUNE_NATIVE
    // Three supplies these from the mesh. Their explicit copies in the
    // native terrain catalogue are only needed by the standalone compiler.
    for(const key of ['USE_COLOR','USE_INSTANCING','USE_INSTANCING_COLOR'])delete material.defines[key]
    const scene=new T.Scene()
    const instances=name.startsWith('terrain-')?shader.defines.USE_INSTANCING:shader.attributes.instanceMatrix
    const item=shader.points?new T.Points(geometry,material):instances?
     new T.InstancedMesh(geometry,material,1):new T.Mesh(geometry,material)
    if(instances&&shader.attributes.instanceColor)item.setColorAt(0,new T.Color(1,1,1))
    scene.add(item)
    try{
     renderer.compile(scene,camera)
     const program=renderer.properties.get(material).currentProgram.program
     if(!gl.getProgramParameter(program,gl.LINK_STATUS)){
      const message=[gl.getProgramInfoLog(program),...gl.getAttachedShaders(program).map(s=>gl.getShaderInfoLog(s))].filter(Boolean).join(' ')
      failed.push([name,message])
     }
    }catch(error){failed.push([name,error.message])}
    material.dispose()
    if(item.isInstancedMesh)item.dispose()
   }
   if(gl.isContextLost()||gl.getError()!==gl.NO_ERROR)throw Error('WebGL shader validation failed')
   return failed
  }finally{geometry.dispose();renderer.dispose()}
 },catalog)
 for(const [name,reason] of results)console.error(name,reason.slice(0,320))
 console.log(catalog.length-results.length,'of',catalog.length,'programs linked in WebGL 2')
 assert.deepEqual(errors,[])
 assert.equal(results.length,0)
}finally{await browser.close()}
