import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {ShaderLib} from 'three'
import {parseWgsl,validate} from 'naga-wasm'
import {compile} from '../scripts/webgpu/compiler.mjs'
import {terrainProgram} from '../scripts/webgpu/terrain.mjs'
import {flightShaders} from '../scripts/webgpu/library.mjs'
import type {Program} from '../src/webgpu/abi'
import {patchGroundShader,patchGlacierShader} from '../src/view/terrain-shaders.js'

const source=(file:string)=>readFileSync(new URL('../src/'+file,import.meta.url),'utf8')
const root=fileURLToPath(new URL('../',import.meta.url))

test('Native terrain variants preserve their geometry attributes and sample the directional depth map',()=>{
 const expected=new Map([
  ['terrain-ground','terrainDatum,position,normal'],
  ['terrain-ocean','terrainDatum,position,normal'],
  ['terrain-glacier','position,normal'],
  ['terrain-slab','position,normal,instanceMatrix,instanceColor'],
  ['terrain-rock','position,normal,instanceMatrix,instanceColor'],
  ['terrain-landscape','marks,position,normal,color'],
  ['terrain-apron','position,normal'],
  ['terrain-padSteel','luminous,position,normal,color'],
 ])
 const shaders=flightShaders(root)
 for(const [label,attributes] of expected){
  const variant=shaders.get(label)
  assert.ok(variant,`registered program for ${label}`)
  const program:Program=terrainProgram(compile(variant))
  const shadow=program.textures.find(texture=>texture.name==='terrainShadowMap')
  assert.equal(shadow?.samplerBinding,null)
  assert.equal(shadow?.type,'depth2D')
  assert.equal(program.attributes.map(attribute=>attribute.name).join(),attributes)
  if(label==='terrain-ocean')assert.equal(program.textures.some(texture=>texture.name==='stone'),false)
  if(label==='terrain-glacier')assert.ok(program.textures.some(texture=>texture.name==='iceShade'))
  const module=parseWgsl(program.fragment)
  try{validate(module).free()}finally{module.free()}
 }
 const regular={textures:[]}
 assert.equal(terrainProgram(regular),regular)
})

test('WebGL still injects ground waves, coast blending and ice contact into its standard material',()=>{
 const ground={vertexShader:ShaderLib.standard.vertexShader,fragmentShader:ShaderLib.standard.fragmentShader}
 patchGroundShader(ground,source('view/ground.frag'))
 assert.match(ground.vertexShader,/terrainDatum <|terrainDatum</)
 assert.match(ground.vertexShader,/1\.815\*tClock/)
 assert.match(ground.vertexShader,/stokes/)
 assert.match(ground.fragmentShader,/diffuseColor\.a\*=fade\*localFade/)
 assert.match(ground.fragmentShader,/#include <colorspace_fragment>/)
 const glacier={vertexShader:ShaderLib.standard.vertexShader,fragmentShader:ShaderLib.standard.fragmentShader}
 patchGlacierShader(glacier,source('view/glacier.frag'))
 assert.match(glacier.vertexShader,/#ifdef USE_INSTANCING/)
 assert.match(glacier.fragmentShader,/outgoingLight\*=iceShadow\(icePoint\.xz\)/)
 assert.match(glacier.fragmentShader,/#include <opaque_fragment>/)
})

test('Surface weather and scenery programs compile with the same variants used by flight',()=>{
 const shaders=flightShaders(root)
 for(const label of ['cloud-deck-5','cloud-deck-9','surface-precipitation','surface-vortex','surface-vortex-spray',
  'meadow','forest','terrain-traces','bow-spray','surface-vents','volcanic-ash']){
  const variant=shaders.get(label)
  assert.ok(variant,`registered program for ${label}`)
  const program=compile(variant)
  assert.equal(program.points,label==='bow-spray')
 }
})
