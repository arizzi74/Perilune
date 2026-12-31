import assert from 'node:assert/strict'
import {test} from 'node:test'
import {compile} from '../scripts/webgpu/compiler.mjs'
import {flightShaders} from '../scripts/webgpu/library.mjs'

const shaders=flightShaders(process.cwd())
const implicitDerivatives=/\b(?:dpd[xy](?:Fine|Coarse)?|fwidth(?:Fine|Coarse)?|textureSample(?:Bias|Compare)?)\s*\(/

for(const name of ['earth','earth-air']){
 test(`${name} filters textures with projected, bounded mip levels`,()=>{
  const source=shaders.get(name)
  assert.ok(source)
  const {fragment,textures,uniforms}=compile(source)
  assert.doesNotMatch(fragment,implicitDerivatives)
  assert.doesNotMatch(fragment,/\btextureSampleGrad\(/)
  assert.doesNotMatch(fragment,/\bvar<private> [^;]*: mat2x2/)
  assert.match(fragment,/\btextureDimensions\(pv_map_texture,/)
  assert.match(fragment,/\btextureNumLevels\(pv_map_texture\)/)
  assert.match(fragment,/\btextureSampleLevel\(pv_map_texture,/)
  assert.match(fragment,/\breadEarthMap\(pv_localTile_texture,/)
  assert.match(fragment,/\btextureSampleLevel\(pv_randomMap_texture,/)
  assert.match(fragment,/\bfn earthFootprint\(/)
  assert.doesNotMatch(fragment,/\bfn (?:orbitClouds|jupiter|rock)\(/)
  assert.ok(uniforms.some(uniform=>uniform.name==='gpuViewportSize'))

  const active=new Set(textures.map(texture=>texture.name))
  for(const name of ['albedo','weather','ocean','localTile','nativeWeather'])assert.ok(active.has(name),name)
  assert.equal(active.has('heightTex'),false)
  for(const texture of ['solarDepth','droplets','rayOffsets','nativeCloudVolume']){
   assert.equal(active.has(texture),name==='earth-air',texture)
  }
 })
}

test('the compatibility Earth shader retains its existing filters',()=>{
 const source=shaders.get('earth')
 assert.ok(source)
 const {fragment,textures}=compile({...source,defines:{...source.defines,PERILUNE_NATIVE:false}})
 assert.match(fragment,implicitDerivatives)
 assert.match(fragment,/\btextureSampleGrad\(pv_map_texture,/)
 assert.doesNotMatch(fragment,/\bfn earthFootprint\(/)
 assert.equal(textures.some(texture=>texture.name==='nativeWeather'),false)
})
