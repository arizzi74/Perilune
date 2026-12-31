import assert from 'node:assert/strict'
import { test } from 'node:test'
import { parseWgsl, validate, writeSpirv } from 'naga-wasm'
import { compile } from '../scripts/webgpu/compiler.mjs'
import { flightShaders } from '../scripts/webgpu/library.mjs'

const basicVertex = 'void main() { gl_Position = vec4(position, 1.); }'

function reflectedMemberOffsets(wgsl: string): number[] {
  const module = parseWgsl(wgsl)
  const info = validate(module)
  try {
    const words = writeSpirv(module, info, { flags: { debug: true } })
    const names = new Map<number, string>()
    const offsets = new Map<number, number[]>()
    for (let cursor = 5; cursor < words.length;) {
      const length = words[cursor] >>> 16
      const opcode = words[cursor] & 0xffff
      const id = words[cursor + 1]
      // OpName identifies the uniform structure. OpMemberDecorate with the
      // Offset decoration exposes the byte layout of its emitted WGSL fields.
      if (opcode === 5) {
        const bytes = new Uint8Array(words.buffer, words.byteOffset + (cursor + 2) * 4, (length - 2) * 4)
        names.set(id, new TextDecoder().decode(bytes).split('\0')[0])
      }
      if (opcode === 72 && words[cursor + 3] === 35) {
        let members = offsets.get(id)
        if (!members) offsets.set(id, members = [])
        members[words[cursor + 2]] = words[cursor + 4]
      }
      cursor += length
    }
    const uniform = [...names.entries()].find(([, name]) => name === 'PeriluneUniforms')
    assert.ok(uniform, 'WGSL contains the common uniform block')
    return offsets.get(uniform[0]) ?? []
  } finally {
    info.free()
    module.free()
  }
}

test('flight shader catalog compiles both stages of every registered variant', () => {
  const shaders = flightShaders(process.cwd())
  assert.ok(shaders.has('solar'))
  assert.ok(shaders.has('catalogue'))
  assert.ok(shaders.has('giant-air-rings'))
  assert.ok(shaders.has('charted-rock'))
  assert.ok(shaders.has('star-5-spin'))
  for (const [name, shader] of shaders) {
    const result = compile(shader)
    assert.match(result.vertex, /@vertex\nfn main\(/, name)
    assert.match(result.fragment, /@fragment\nfn main\(/, name)
    assert.equal(result.uniformByteLength % 16, 0, name)
  }
})

test('merged uniforms share the reflected WGSL offsets across stages', () => {
  const result = compile({
    vertex: `
      uniform vec2 track[3];
      uniform mat2 m;
      uniform float a;
      void main() { gl_Position = vec4(m * track[0], a, 1.); }
    `,
    fragment: `
      uniform bool enabled;
      uniform vec3 tint;
      uniform float weight;
      uniform mat3 normalBasis;
      uniform int count[1];
      void main() { gl_FragColor = enabled ? vec4(normalBasis * tint, weight * float(count[0])) : vec4(0.); }
    `
  })
  const expected = [
    ['track', 0, 16, 3], ['m', 48, 32, 1], ['a', 80, 4, 1], ['enabled', 84, 4, 1],
    ['tint', 96, 12, 1], ['weight', 108, 4, 1], ['normalBasis', 112, 48, 1], ['count', 160, 16, 1]
  ]
  assert.deepEqual(result.uniforms.map(({ name, offset, stride, count }) => [name, offset, stride, count]), expected)
  assert.equal(result.uniformByteLength, 176)
  assert.deepEqual(reflectedMemberOffsets(result.vertex), result.uniforms.map(uniform => uniform.offset))
  assert.deepEqual(reflectedMemberOffsets(result.fragment), result.uniforms.map(uniform => uniform.offset))
  assert.match(result.fragment, /pv_enabled: u32/)
  assert.match(result.fragment, /pv_count: array<vec4<i32>, 1>/)
})

test('points expand into indexed corners and instanced matrices use consecutive locations', () => {
  const result = compile({
    points: true,
    vertex: `
      attribute mat4 transform;
      void main() {
        gl_Position = transform * vec4(position, 1.);
        gl_PointSize = 10.;
      }
    `,
    fragment: 'void main() { gl_FragColor = vec4(gl_PointCoord + gl_FragCoord.xy, 0., 1.); }'
  })
  assert.deepEqual(result.attributes, [
    { name: 'transform', type: 'mat4', size: 16, location: 0, columns: 4 },
    { name: 'position', type: 'vec3', size: 3, location: 4, columns: 1 }
  ])
  for (let column = 0; column < 4; column++) {
    assert.match(result.vertex, new RegExp(`@location\\(${column}\\) pv_transform_${column}_?: vec4<f32>`))
  }
  assert.match(result.vertex, /@builtin\(vertex_index\)/)
  assert.match(result.vertex, /array<vec2<f32>, 6>/)
  assert.match(result.vertex, /gl_Position\.z = \(\(\w+\.z \+ \w+\.w\) \* 0\.5f\)/)
  assert.match(result.fragment, /pv_fragCoord = vec4<f32>\(\w+\.x, \(\w+\.y - \w+\.y\),/)
  assert.equal(result.uniforms.filter(uniform => uniform.name === 'gpuViewportSize').length, 1)
})

test('sampler helpers preserve live bindings and texel fetch avoids a sampler', () => {
  const result = compile({
    vertex: basicVertex,
    includes: { 'palette.glsl': 'vec4 readColour(sampler2D image, vec2 uv) { return texture(image, uv); }' },
    defines: { PALETTE: true },
    fragment: `#version 300 es
      uniform sampler2D sampled;
      uniform sampler2D pixels;
      uniform sampler2D dead;
      #include <palette.glsl>
      vec4 unused() { return texture(dead, vec2(0.)); }
      layout(location = 0) out vec4 color;
      void main() {
      #if PALETTE
        color = readColour(sampled, vec2(0.)) + texelFetch(pixels, ivec2(0), 0);
      #else
        color = vec4(0.);
      #endif
      }
    `
  })
  assert.deepEqual(result.textures.map(({ name, samplerBinding, samplerFragment, fragment }) =>
    [name, samplerBinding, samplerFragment, fragment]), [
    ['sampled', 2, true, true], ['pixels', null, false, true]
  ])
  assert.match(result.fragment, /textureSample\(/)
  assert.match(result.fragment, /textureLoad\(/)
})
