import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { parseWgsl, validate } from 'naga-wasm'
import { ShaderMaterial, Vector2, Vector4 } from 'three'
import { createServer } from 'vite'
import { compile } from '../scripts/webgpu/compiler.mjs'
import { flightShaders } from '../scripts/webgpu/library.mjs'
import type { FlightFrame, GpuTexture } from '../src/webgpu/abi'

test('weather compute modules validate and are bound only in their native planet variants', () => {
  for (const file of ['weather.wgsl', 'volume.wgsl']) {
    const source = readFileSync(new URL(`../src/webgpu/${file}`, import.meta.url), 'utf8')
    const module = parseWgsl(source)
    try {
      validate(module).free()
    } finally {
      module.free()
    }
  }
  const records = flightShaders(process.cwd())
  for (const name of ['earth', 'earth-air', 'giant-rings', 'giant-air-rings', 'distant-air']) {
    const shader = records.get(name)
    assert.ok(shader, name)
    const nativeTextures = compile(shader).textures
    const native = nativeTextures.find(texture => texture.name === 'nativeWeather')
    assert.ok(native?.fragment, name)
    assert.equal(native.type, 'sampler2D', name)
    assert.equal(native.samplerFragment, true, name)
    const volume = nativeTextures.find(texture => texture.name === 'nativeCloudVolume')
    if (name.includes('-air')) assert.equal(volume?.type, 'sampler3D', name)
    else assert.equal(volume, undefined, name)
    assert.equal(compile({ ...shader, defines: { ...shader.defines, PERILUNE_NATIVE: false } })
      .textures.some(texture => ['nativeWeather', 'nativeCloudVolume'].includes(texture.name)), false, name)
  }
  const moon = records.get('moon')
  assert.ok(moon)
  assert.equal(compile(moon).textures.some(texture => texture.name === 'nativeWeather'), false)
})

test('weather updates once per cadence, reinitializes on seeks, and isolates the other planets', async () => {
  const vite = await createServer({
    configFile: false, optimizeDeps: { noDiscovery: true },
    server: { middlewareMode: true }, appType: 'custom'
  })
  try {
    const { WeatherField } = await vite.ssrLoadModule('/src/webgpu/weather.ts') as typeof import('../src/webgpu/weather')
    Object.assign(globalThis, {
      GPUTextureUsage: { COPY_SRC: 1, COPY_DST: 2, TEXTURE_BINDING: 4, STORAGE_BINDING: 8 },
      GPUBufferUsage: { COPY_DST: 8, UNIFORM: 64 }
    })
    const sampledGroups: string[] = []
    const copies: Array<[string, string]> = []
    const submitted: number[][] = []
    const destroyed: string[] = []
    const make = ({ label }: { label: string }) => ({
      label,
      createView: () => ({ label }),
      destroy: () => { destroyed.push(label) }
    })
    const gpu = {
      createSampler: make, createBuffer: make, createTexture: make, createShaderModule: make, createBindGroup: make,
      createComputePipeline: ({ label }: { label: string }) => ({ label, getBindGroupLayout: () => ({}) }),
      queue: { writeBuffer: (_target: unknown, _offset: number, data: Float32Array) => { submitted.push([...data]) } }
    } as unknown as GPUDevice
    const encoder = {
      beginComputePass: () => ({
        setPipeline: () => {},
        setBindGroup: (_index: number, group: { label: string }) => { sampledGroups.push(group.label) },
        dispatchWorkgroups: (x: number, y: number) => assert.deepEqual([x, y], [64, 32]),
        end: () => {}
      }),
      copyTextureToTexture: (source: { texture: { label: string } }, destination: { texture: { label: string } }) =>
        copies.push([source.texture.label, destination.texture.label])
    } as unknown as GPUCommandEncoder

    const weather = new WeatherField(gpu)
    const world = (distance: number, radius: number) => ({
      visible: true,
      material: new ShaderMaterial({ uniforms: {
        c: { value: distance ** 2 - 1 }, radius: { value: radius }, uSize: { value: new Vector2(1, 1) },
        mwStorm: { value: new Vector4() }
      } })
    })
    const earth = world(2.4, 6371000)
    const jupiter = world(14.8, 71492000)
    const flight = { clock: 0, startCount: 1 }
    const sky = { weather: { value: 10000 }, planets: new Map([['earth', earth], ['jupiter', jupiter]]) }
    const frame = { flight, sky, quality: 'high', dt: .05 } as unknown as FlightFrame
    const slot: GpuTexture = { name: 'nativeWeather', type: 'sampler2D', textureBinding: 1, samplerBinding: 2 }

    weather.update(encoder, frame)
    const first = weather.resolve(slot, earth.material)
    const blank = weather.resolve(slot, jupiter.material)
    assert.ok(first && blank)
    assert.notEqual(first.view, blank.view)
    assert.equal(weather.resolve({ ...slot, name: 'weather' }, earth.material), undefined)
    assert.equal(submitted.length, 1)
    assert.equal(submitted[0][3], -1)
    assert.equal(submitted[0][5], 1)

    flight.clock = .05
    sky.weather.value += 30
    weather.update(encoder, frame)
    assert.equal(submitted.length, 1)
    flight.clock = .1
    sky.weather.value += 30
    weather.update(encoder, frame)
    assert.deepEqual(sampledGroups, ['Planet weather update 0', 'Planet weather update 1'])
    assert.deepEqual(copies, [
      ['Planet weather history 1', 'Current planet weather'],
      ['Planet weather history 0', 'Current planet weather']
    ])
    assert.equal(submitted[1][5], 0)
    assert.ok(Math.abs(submitted[1][1] - 60 / 86400) < 1e-8)
    assert.equal(weather.resolve(slot, earth.material), first)

    weather.update(encoder, frame)
    assert.equal(submitted.length, 2, 'holding the weather clock does not dispatch')
    earth.visible = false
    weather.update(encoder, frame)
    assert.equal(submitted[2][3], 0)
    assert.equal(submitted[2][5], 1, 'a different planet discards the previous field')
    assert.equal(weather.resolve(slot, earth.material), blank)
    assert.equal(weather.resolve(slot, jupiter.material), first)

    sky.weather.value -= 500
    weather.update(encoder, frame)
    assert.equal(submitted[3][5], 1, 'a backward weather seek resets the tracer')
    sky.weather.value += 86400
    weather.update(encoder, frame)
    assert.equal(submitted[4][5], 1, 'a long forward jump resets the tracer')
    jupiter.visible = false
    weather.update(encoder, frame)
    assert.equal(weather.resolve(slot, jupiter.material), blank)
    weather.dispose()
    assert.deepEqual(destroyed.sort(), [
      'Current planet weather', 'Empty planet weather', 'Planet weather history 0',
      'Planet weather history 1', 'Planet weather parameters'
    ])
    earth.material.dispose()
    jupiter.material.dispose()
  } finally {
    await vite.close()
  }
})
