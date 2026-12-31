import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { compile } from '../scripts/webgpu/compiler.mjs'
import { addEvents } from '../scripts/webgpu/events.mjs'
import { signature } from '../src/webgpu/signature.js'

const source = (path: string) => readFileSync(new URL('../src/' + path, import.meta.url), 'utf8')
function literal(path: string, key: string) {
  const match = new RegExp('const ' + key + '=`([^`]*)`').exec(source(path + '.ts'))
  assert.ok(match, path + ' ' + key)
  return match[1]
}

test('observatory backdrop, planet, and belt-point programs compile with distinct runtime signatures', () => {
  const results = new Map<string, ReturnType<typeof compile>>()
  const signatures = new Set<string>()
  const add = (name: string, vertex: string, fragment: string, defines = {}, points = false) => {
    const id = signature(vertex, fragment, defines, points)
    assert.equal(signatures.has(id), false, name)
    signatures.add(id)
    results.set(name, compile({ vertex, fragment, defines: { ...defines, PERILUNE_NATIVE: 1 }, points }))
  }
  addEvents(add, source, literal, (name: string, path: string, stem: string, points: boolean) => {
    assert.equal(stem, '')
    add(name, literal(path, 'vertex'), literal(path, 'fragment'), {}, points)
  })
  assert.deepEqual([...results.keys()], [
    'event-scenery', 'event-observer', 'event-orion', 'event-eagle', 'event-crab',
    'event-collision', 'event-meteors', 'event-disruption', 'event-supernova',
    'event-kilonova', 'event-plasma', 'event-planet', 'event-belt-map'
  ])
  assert.equal(results.get('event-observer')?.uniforms.find(uniform => uniform.name === 'track')?.count, 21)
  assert.equal(results.get('event-orion')?.textures.find(texture => texture.name === 'vapor')?.type, 'sampler3D')
  assert.equal(results.get('event-belt-map')?.points, true)
  assert.notEqual(results.get('event-supernova')?.fragment, results.get('event-kilonova')?.fragment)
})
