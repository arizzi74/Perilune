import {terrainShader,terrainVariants} from '../../src/view/terrain-shaders.js'

export function addTerrain(add,source,literal,embedded){
 const vertex=source('webgpu/terrain.vert'),fragment=source('webgpu/terrain.frag')
 const ground=source('view/ground.frag'),glacier=source('view/glacier.frag')
 const slab=source('expedition/ascent/pad-slab.glsl')
 for(const kind of Object.keys(terrainVariants)){
  const shader=terrainShader(kind,vertex,fragment,ground,glacier,slab)
  add('terrain-'+kind,shader.vertexShader,shader.fragmentShader,shader.defines)
 }
 const local='expedition/surface/'
 const weather=local+'weather'
 const weatherText=source(weather+'.ts'),header=literal(weather,'uniforms')
 const withWeather=key=>{
  const expression=new RegExp('const '+key+'\\s*=\\s*uniforms\\s*\\+\\s*\x60([^\x60]+)\x60')
  const content=expression.exec(weatherText)?.[1]
  if(!content||content.includes('${'))throw Error('Missing local weather shader '+key)
  return header+content
 }
 for(const SURFACE_STEPS of [5,9])add('cloud-deck-'+SURFACE_STEPS,literal(weather,'skyVertex'),withWeather('skyFragment'),{SURFACE_STEPS})
 add('surface-precipitation',withWeather('particleVertex'),literal(weather,'particleFragment'))
 add('surface-vortex',withWeather('funnelVertex'),withWeather('funnelFragment'))
 add('surface-vortex-spray',withWeather('skirtVertex'),literal(weather,'skirtFragment'))
 embedded('meadow',local+'earth','leaf')
 embedded('forest',local+'earth','#')
 embedded('terrain-traces',local+'tracks')
 embedded('bow-spray',local+'spray','#',true)
 embedded('surface-vents',local+'vents')
 embedded('volcanic-ash',local+'vents','#')
}

export function terrainProgram(program){
 const shadow=program.textures.find(texture=>texture.name==='terrainShadowMap')
 if(!shadow)return program
 // The GLSL compiler represents read-only texture fetches as vec4. A depth
 // texture returns a scalar in WGSL, so keep the vector interface at the load.
 const declaration=new RegExp(`(@group\\(0\\) @binding\\(${shadow.textureBinding}\\)\\s+var\\s+)(\\w+): texture_2d<f32>;`)
 const binding=declaration.exec(program.fragment)
 if(!binding||shadow.samplerBinding!==null)throw Error('Unexpected terrain shadow texture interface')
 const [,prefix,identifier]=binding
 const loader=new RegExp(`\\btextureLoad\\(\\s*${identifier}\\s*,`, 'g')
 if(!loader.test(program.fragment))throw Error('Terrain shadow texture must use direct depth loads')
 const fragment=program.fragment
  .replace(declaration,`${prefix}${identifier}: texture_depth_2d;`)
  .replace(loader,'terrainDepthLoad(')
  +`\nfn terrainDepthLoad(coord: vec2i, level: i32) -> vec4f {\n return vec4f(textureLoad(${identifier}, coord, level));\n}\n`
 return {...program,fragment,textures:program.textures.map(texture=>texture===shadow?{...shadow,type:'depth2D'}:texture)}
}
