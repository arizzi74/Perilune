import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { parseWgsl, validate } from 'naga-wasm'
import { angularRate } from '../src/expedition/environment/ice'
import { TAU } from '../src/sim/math'
import { ringOrbitRows, ringParticleCapacity, ringRowCapacity, ringRowStride } from '../src/webgpu/ring-orbits'

function rows(radius: number, angle: number, time: number, low = false) {
  const values = new Float32Array(ringRowCapacity * ringRowStride)
  const ids = new Uint32Array(values.buffer)
  const count = ringOrbitRows(radius, angle, time, low, values, ids)
  return Array.from({ length: count }, (_, index) => {
    const start = index * ringRowStride
    return {
      radius: radius + values[start],
      fadeRange: values[start + 3],
      phase: ids[start + 9] + values[start + 2],
      key: ids[start + 8],
      circumference: ids[start + 10],
      candidates: ids[start + 11]
    }
  })
}

test('ring detail keeps fixed orbital identities across the longitude seam and quality modes', () => {
  const radius = 130000000
  const forward = rows(radius, Math.PI + .000037, 184624)
  const wrapped = rows(radius, -Math.PI + .000037, 184624)
  assert.equal(forward.length, ringRowCapacity)
  assert.deepEqual(forward.map(row => row.key), wrapped.map(row => row.key))
  forward.forEach((row, i) => assert.ok(Math.abs(row.phase - wrapped[i].phase) < 1e-5))
  assert.equal(forward.reduce((total, row) => total + row.candidates, 0), ringParticleCapacity)
  const byKey = new Map(forward.map(row => [row.key, row]))
  const compact = rows(radius, Math.PI + .000037, 184624, true)
  assert.ok(compact.length < forward.length)
  for (const row of compact) {
    const same = byKey.get(row.key)
    assert.ok(same)
    assert.equal(row.radius, same.radius)
    assert.equal(row.phase, same.phase)
    assert.ok(row.fadeRange < same.fadeRange)
  }
  assert.equal(rows(120000000, 0, 0).length, 0, 'Cassini Division remains empty')
})

test('ring rows advance with the existing circular orbital rate', () => {
  const radius = 130000000
  const first = rows(radius, .62, 184624)
  const elapsed = .25
  const last = rows(radius, .62, 184624 + elapsed)
  for (const [index, row] of first.entries()) {
    const observed = row.phase - last[index].phase
    const expected = angularRate(row.radius) * elapsed * row.circumference / TAU
    assert.ok(Math.abs(observed - expected) < 1e-5)
  }
})

test('ring compute and per-particle illumination WGSL validate together', () => {
  const source = readFileSync(new URL('../src/webgpu/ring-detail.wgsl', import.meta.url), 'utf8')
  const module = parseWgsl(source)
  try {
    validate(module).free()
  } finally {
    module.free()
  }
})
