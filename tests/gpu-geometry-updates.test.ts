import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import * as T from 'three'
import { GeometryCache, drawBuffers } from '../src/webgpu/geometry'
import type { Program } from '../src/webgpu/abi'

Object.assign(globalThis, { GPUBufferUsage: { COPY_DST: 8, INDEX: 16, VERTEX: 32 } })

function geometryDevice() {
  const transfers: Array<{ label: string | undefined, offset: number, bytes: Uint8Array }> = []
  const device = {
    createBuffer: ({ size, label }: GPUBufferDescriptor) => ({ size, label, destroy() {} }),
    queue: { writeBuffer(
      buffer: { label?: string }, offset: number, data: ArrayBuffer | ArrayBufferView, start = 0, size?: number
    ) {
      const storage = data instanceof ArrayBuffer ? data : data.buffer
      const first = data instanceof ArrayBuffer ? start : data.byteOffset + start
      transfers.push({ label: buffer.label, offset, bytes: new Uint8Array(storage, first, size ?? data.byteLength - start).slice() })
    } }
  } as unknown as GPUDevice
  return { transfers, cache: new GeometryCache(device) }
}

function dynamicMesh() {
  const values = new Float32Array(68).subarray(3, 67)
  const attribute = new T.InstancedBufferAttribute(values, 4)
  const geometry = new T.InstancedBufferGeometry().setAttribute('position', new T.Float32BufferAttribute([0, 0, 0], 3))
  geometry.setAttribute('centers', attribute)
  const object = new T.Mesh(geometry, new T.MeshBasicMaterial())
  const program = {
    label: 'dynamic detail',
    points: false,
    attributes: [{ name: 'centers', type: 'vec4', columns: 1, size: 4, location: 0 }]
  } as Program
  return { attribute, object, program, values }
}

test('direct updates merge adjacent ranges and preserve cumulative WebGL ranges', () => {
  const { transfers, cache } = geometryDevice()
  const { attribute, object, program, values } = dynamicMesh()
  cache.bind(object, program)
  assert.equal(transfers.at(-1)?.bytes.length, values.byteLength)

  values.set([1, 2, 3, 4], 4)
  values.set([5, 6, 7, 8], 8)
  attribute.addUpdateRange(8, 4)
  attribute.addUpdateRange(4, 4)
  attribute.needsUpdate = true
  const started = transfers.length
  cache.bind(object, program)
  const first = transfers.slice(started)
  assert.deepEqual(first.map(write => [write.offset, write.bytes.length]), [[16, 32]])
  assert.deepEqual([...new Float32Array(first[0].bytes.buffer)], [1, 2, 3, 4, 5, 6, 7, 8])
  assert.deepEqual(attribute.updateRanges, [{ start: 8, count: 4 }, { start: 4, count: 4 }])

  values[51] = 9
  attribute.addUpdateRange(51, 1)
  attribute.needsUpdate = true
  cache.bind(object, program)
  assert.equal(transfers.at(-1)?.offset, 51 * 4)
  assert.deepEqual([...new Float32Array(transfers.at(-1)!.bytes.buffer)], [9])
  assert.equal(attribute.updateRanges.length, 3, 'WebGL still owns the cumulative ranges')
  cache.dispose(); object.geometry.dispose(); object.material.dispose()
})

test('direct updates upload the whole buffer after skipped versions or ranges consumed by WebGL', () => {
  const { transfers, cache } = geometryDevice()
  const { attribute, object, program, values } = dynamicMesh()
  cache.bind(object, program)
  values[7] = 1
  attribute.addUpdateRange(7, 1)
  attribute.needsUpdate = true
  attribute.clearUpdateRanges()
  values[37] = 2
  attribute.addUpdateRange(37, 1)
  attribute.needsUpdate = true
  cache.bind(object, program)
  let uploaded = transfers.at(-1)!
  assert.deepEqual([uploaded.offset, uploaded.bytes.length], [0, values.byteLength])
  let contents = new Float32Array(uploaded.bytes.buffer)
  assert.equal(contents[7], 1)
  assert.equal(contents[37], 2)

  values[29] = 10
  attribute.addUpdateRange(29, 1)
  attribute.needsUpdate = true
  attribute.clearUpdateRanges()
  cache.bind(object, program)
  uploaded = transfers.at(-1)!
  assert.deepEqual([uploaded.offset, uploaded.bytes.length], [0, values.byteLength])
  contents = new Float32Array(uploaded.bytes.buffer)
  assert.equal(contents[29], 10)

  values[24] = 3
  attribute.addUpdateRange(0, 60)
  attribute.needsUpdate = true
  cache.bind(object, program)
  assert.equal(transfers.at(-1)?.bytes.length, values.byteLength)
  cache.dispose(); object.geometry.dispose(); object.material.dispose()
})

test('indexed and unindexed line loops close their effective draw range', () => {
  const { transfers, cache } = geometryDevice()
  const geometry = new T.BufferGeometry().setAttribute('position', new T.Float32BufferAttribute(new Float32Array(30), 3))
  geometry.setDrawRange(1, 5)
  const loop = new T.LineLoop(geometry, new T.LineBasicMaterial())
  const group = { start: 2, count: 3 }
  const first = cache.bind(loop, undefined, group)!
  assert.deepEqual([first.first, first.count, first.format], [0, 4, 'uint16'])
  assert.deepEqual([...new Uint16Array(transfers.at(-1)!.bytes.buffer)], [2, 3, 4, 2])
  const calls: number[][] = []
  drawBuffers({
    setVertexBuffer() {}, setIndexBuffer() {}, drawIndexed: (...args: number[]) => calls.push(args)
  } as unknown as GPURenderPassEncoder, first)
  assert.deepEqual(calls, [[4, 1, 0]])
  const total = transfers.length
  cache.bind(loop, undefined, group)
  assert.equal(transfers.length, total, 'unchanged loops reuse their index buffer')

  geometry.setIndex([1, 5, 9, 0, 6, 2, 3])
  const indexed = cache.bind(loop, undefined, group)!
  assert.deepEqual([indexed.first, indexed.count, indexed.format], [0, 4, 'uint16'])
  assert.deepEqual([...new Uint16Array(transfers.at(-1)!.bytes.buffer)], [9, 0, 6, 9])
  cache.dispose(); geometry.dispose(); loop.material.dispose()
})

test('a closing index never uses the reserved uint16 strip-restart value', () => {
  const { transfers, cache } = geometryDevice()
  const geometry = new T.BufferGeometry().setAttribute('position', new T.Float32BufferAttribute(new Float32Array(3 * 65536), 3))
  geometry.setDrawRange(65534, 2)
  const loop = new T.LineLoop(geometry, new T.LineBasicMaterial())
  const binding = cache.bind(loop)!
  assert.equal(binding.format, 'uint32')
  assert.deepEqual([...new Uint32Array(transfers.at(-1)!.bytes.buffer)], [65534, 65535, 65534])
  cache.dispose(); geometry.dispose(); loop.material.dispose()
})

test('a same-version replacement still invalidates the packed physical stream', () => {
  const { transfers, cache } = geometryDevice()
  const geometry = new T.BufferGeometry()
    .setAttribute('position', new T.Float32BufferAttribute([0, 0, 0], 3))
    .setAttribute('normal', new T.Float32BufferAttribute([0, 0, 1], 3))
    .setAttribute('uv', new T.Float32BufferAttribute([0, 0], 2))
  const mesh = new T.Mesh(geometry, new T.MeshBasicMaterial())
  cache.bind(mesh)
  const initial = transfers.length

  geometry.setAttribute('normal', new T.Float32BufferAttribute([0, 1, 0], 3))
  geometry.setAttribute('uv', new T.Float32BufferAttribute([.25, .75], 2))
  cache.bind(mesh)
  assert.equal(transfers.length, initial + 1)
  const packed = new Float32Array(transfers.at(-1)!.bytes.buffer)
  assert.deepEqual([...packed.slice(3, 8)], [0, 1, 0, .25, .75])
  assert.deepEqual([...packed.slice(12, 14)], [.25, .75])
  cache.bind(mesh)
  assert.equal(transfers.length, initial + 1, 'unchanged replacement attributes remain cached')
  cache.dispose(); geometry.dispose(); mesh.material.dispose()
})
