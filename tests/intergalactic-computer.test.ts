import assert from 'node:assert/strict'
import {test} from 'node:test'
import {beyondNames, decodeBeyond, mentionsBeyond} from '../src/shared/beyond.mjs'
import {localPilot} from '../src/ui/local-pilot'
import {deepPreset, foldDuration, galaxies} from '../src/expedition/deep/model'
import {externalSystem} from '../src/expedition/deep/systems'
import {isGalaxyPlanet} from '../src/expedition/galaxy/ids'
import {startStation} from '../src/expedition/fleet/orbit'
import {Copilot} from '../src/expedition/copilot'
import {Flight} from '../src/sim/flight'
import {pilotIntent, plan, validate} from '../src/ai/planner.mjs'

const state = {primary: 'earth' as const, target: 'moon' as const}
const unrelatedManeuver = {action: 'jump', target: 'earth'}

test('intergalactic orders resolve to the same named operations in typed and voice modes', async () => {
 const examples: [string, string, string?, number?][] = [
  ['Open intergalactic atlas', 'atlas'],
  ['Computer, jump to Andromeda edge-on at warp five, please.', 'andromeda', 'edge', 5],
  ['Jump to Andromeda at warp five, edge on', 'andromeda', 'edge', 5],
  ['Warp to face-on M 87 at warp factor nine point nine', 'm87', 'portrait', 9.9],
  ['Jump to NGC 5128 pole-on at warp 1', 'centaurus', 'pole', 1],
  ['Jump to the midpoint between the Milky Way and Andromeda', 'midpoint'],
  ['Jump to the intergalactic void', 'void'],
  ['Warp to a random void', 'random'],
  ['Jump to the Choir Gate', 'choir'],
  ['Jump to the Choir passage', 'gate'],
  ['Jump to the resonator', 'resonator'],
  ['Signal the Choir', 'signal'],
  ['Send a beacon to the Choir Gate', 'signal'],
  ['Fly through the gate', 'passage'],
  ['Look at the Milky Way', 'look:milkyway'],
  ['Look back at M 33', 'look:triangulum'],
 ]
 const fetch = globalThis.fetch
 globalThis.fetch = () => {throw new Error('Named intergalactic commands should avoid a model call')}
 try {
  for (const [text, id, side, factor] of examples) {
   const typed = localPilot(text, state), voice = pilotIntent(unrelatedManeuver, text, state.primary, state.target)
   assert.equal(typed.action, 'explore', text)
   assert.equal(typed.mode, 'beyond', text)
   assert.deepEqual(decodeBeyond(typed.message), {id, side, factor}, text)
   assert.deepEqual(voice, typed, text)
   assert.deepEqual(await plan(text, state), typed, text)
  }
 } finally {
  globalThis.fetch = fetch
 }
})

test('every named intergalactic destination in the atlas can be reached by name and ID', () => {
 for (const galaxy of galaxies) for (const name of [galaxy.name, galaxy.id, galaxy.number].filter(name => name !== 'Home')) {
  const command = localPilot(`jump to ${name}`, state)
  assert.equal(decodeBeyond(command.message)?.id, galaxy.id, name)
  assert.ok(deepPreset(galaxy.id))
 }
 assert.equal(localPilot('Show the Milky Way', state).mode, 'galaxy')
 assert.equal(localPilot('Jump to the Moon', state).target, 'moon')
 assert.equal(localPilot('Close the intergalactic atlas', state).mode, 'returnView')
})

test('all Beyond planets and system defaults resolve from exact typed orders and voice transcripts', async () => {
 const orders: [text: string, id: string, factor?: number][] = []
 let systemCount = 0, planetCount = 0
 for (const galaxy of galaxies) {
  const system = externalSystem(galaxy.id)
  if (!system) continue
  systemCount++
  assert.ok(beyondNames.includes(system.name), `${system.name} is in the voice vocabulary`)
  orders.push([`Set course for ${system.name}`, system.main.id])
  for (const planet of system.planets) {
   planetCount++
   assert.ok(beyondNames.includes(planet.name), `${planet.name} is in the voice vocabulary`)
   orders.push([`Orbit ${planet.name}`, planet.id], [`Jump to ${planet.name} at warp five`, planet.id, 5])
  }
 }
 assert.deepEqual([systemCount, planetCount], [8, 32])
 orders.push(['Computer, warp to Saffron at warp factor nine point nine, please.', 'mw900000000006w2', 9.9],
  ['Enter orbit around the planet Onyx at warp one.', 'mw900000000004r1', 1],
  ['Set a course to the Vesper Shoal system.', 'mw900000000004w2'])
 const fetch = globalThis.fetch
 globalThis.fetch = () => {throw new Error('Named Beyond planet orders should avoid a model call')}
 try {
  for (const [text, id, factor] of orders) {
   const command = localPilot(text, state)
   assert.equal(command.mode, 'beyond', text)
   assert.equal(command.target, null, text)
   assert.deepEqual(decodeBeyond(command.message), {id, side: undefined, factor}, text)
   assert.deepEqual(pilotIntent(unrelatedManeuver, text), command, text)
   assert.deepEqual(await plan(text, state), command, text)
  }
 } finally {
  globalThis.fetch = fetch
 }
})

test('Copilot dispatches the atlas and routes to the intergalactic controls', () => {
 const calls: unknown[][] = []
 const beyond = {
  shown: false,
  command(id: string, side?: string, factor?: number) {calls.push([id, side, factor]); return 'Flight acknowledged.'},
 }
 const c = {f: {}, exp: {beyond}, action(path: string) {calls.push([path]); beyond.shown = true}}
 const copilot: Copilot = Object.assign(Object.create(Copilot.prototype), {c, back: () => true})
 const send = (text: string) => {
  const {mode, target, message} = localPilot(text, state)
  return copilot.run(mode, target, message)
 }
 assert.match(send('Open the intergalactic atlas'), /atlas is open/)
 assert.match(send('Open the intergalactic atlas'), /atlas is open/)
 assert.equal(send('Jump to Andromeda edge on at warp five'), 'Flight acknowledged.')
 assert.equal(send('Signal the Choir'), 'Flight acknowledged.')
 assert.equal(send('Fly through the gate'), 'Flight acknowledged.')
 assert.equal(send('Look at Milky Way'), 'Flight acknowledged.')
 assert.equal(send('Jump to Saffron at warp five'), 'Flight acknowledged.')
 assert.deepEqual(calls, [['beyond'], ['andromeda', 'edge', 5], ['signal', undefined, undefined],
  ['passage', undefined, undefined], ['look:milkyway', undefined, undefined], ['mw900000000006w2', undefined, 5]])
})

test('a rejected or invented intergalactic command cannot trigger another maneuver', () => {
 for (const text of [
  'Do not jump to Andromeda', 'Jump to the Choir then open my journal', 'Where is the Choir Gate?',
  'Fly through the gate?', 'Jump to Andromeda at warp three', 'Warp to the Sombrero edge on pole on',
  'Jump to Intergalactic Void pole on', 'What if we jump to M 87?', 'Could you jump to L M C without warp?',
 ]) {
  assert.equal(localPilot(text, state).action, 'answer', text)
  assert.equal(pilotIntent(unrelatedManeuver, text).action, 'answer', text)
 }
 for (const command of [
  {message: 'atlas|edge|1'}, {message: 'random||9.8'}, {message: 'resonator|pole|'},
  {message: 'look:moon||'}, {message: 'signal|||'}, {message: 'constructor||'},
  {message: 'signal||', target: 'moon'}, {message: 'andromeda||', amount: 5},
 ]) assert.throws(() => validate({action: 'explore', mode: 'beyond', ...command}))
 assert.equal(pilotIntent({action: 'explore', mode: 'beyond', message: 'passage||'}, 'show the old book').action, 'answer')
 assert.equal(localPilot('Jump to Andromeda', {...state, phase: 'Tesseract'}).action, 'answer')
})

test('compound, unsupported and fabricated world orders cannot start another maneuver', () => {
 for (const text of [
  'Do not orbit Drift', 'Orbit Pelagos?', 'Could you jump to Onyx?', 'Land on Drift', 'Enter the atmosphere of Saffron',
  'Jump to Onyx without warp', 'Orbit Pelagos at 200 km', 'Orbit around Onyx polar', 'Set course for Aster Vale at warp three',
  'Jump to Saffron then jump to Earth', 'Orbit Pelagos; land on Mars', 'Jump to Pelagos, jump to the Moon',
  'Jump to mw900000000001w2', 'Orbit mw900000000001a', 'Jump to mw900000000001g8',
 ]) {
  assert.equal(localPilot(text, state).action, 'answer', text)
  assert.equal(pilotIntent(unrelatedManeuver, text).action, 'answer', text)
 }
 for (const text of ['What is the drift?', 'orbit drift correction', 'show orbit drift in telemetry', 'show target drift rate',
  'select onyx paint', 'compare onyx and basalt', 'show me the starship', 'jump to the moon']) {
  assert.equal(mentionsBeyond(text.toLowerCase()), false, text)
  assert.notEqual(localPilot(text, state).mode, 'beyond', text)
 }
 for (const message of ['mw900000000001a||', 'mw900000000001g8||', 'mw123w2||',
  'mw900000000001w1||', 'mw900000000001w2|polar|5', 'mw900000000001w2||05', 'mw900000000001w2||5|land']) {
  assert.throws(() => validate({action: 'explore', mode: 'beyond', message}), /Invalid intergalactic route/, message)
 }
 const modelCommand = {action: 'explore', mode: 'beyond', message: 'mw900000000001w2||'}
 assert.equal(pilotIntent(modelCommand, 'What is the drift?').action, 'answer')
 assert.equal(pilotIntent(modelCommand, 'Orbit Pelagos', 'earth', null, true).action, 'answer')
 assert.equal(localPilot('Orbit Pelagos', {...state, phase: 'Tesseract'}).action, 'answer')
 const c = {f: {}, exp: {beyond: {}}}
 const copilot: Copilot = Object.assign(Object.create(Copilot.prototype), {c, back: () => {throw Error('Rejected route changed a view')}})
 assert.match(copilot.run('beyond', null, 'mw900000000001a||'), /No matching/)
})

test('unsupported Beyond flight requests cannot be replaced with a model-selected destination', () => {
 const cases = [
  ["Dive into Saffron's atmosphere", {action: 'entry', target: 'earth'}],
  ['Enter the atmosphere of Pelagos', {action: 'entry', target: 'earth'}],
  ['Land on Pelagos tomorrow', {action: 'land', target: 'moon'}],
  ['Launch from Onyx', {action: 'launch', target: 'moon'}],
  ['Orbit Drift retrograde', {action: 'orbit', target: 'earth'}],
  ['Orbit Pelagos one more time', {action: 'orbit', target: 'earth'}],
  ['Orbit the planet Drift at 180 km', {action: 'orbit', target: 'earth'}],
 ] as const
 for (const [text, proposed] of cases) {
  assert.equal(mentionsBeyond(text.toLowerCase()), true, text)
  assert.equal(pilotIntent(proposed, text).action, 'answer', text)
  assert.equal(localPilot(text, state).action, 'answer', text)
 }
 assert.equal(pilotIntent({action: 'camera', mode: 'orbit'}, 'Show orbit drift in telemetry').action, 'camera')
 assert.equal(pilotIntent({action: 'entry', target: 'titan'}, 'Enter the atmosphere of Titan').target, 'titan')
})

test('a named planet order uses the ordinary parking orbit and cannot bypass docked flight checks', () => {
 const order = decodeBeyond(localPilot('Jump to Saffron at warp five', state).message)
 assert.ok(order)
 const {id, factor} = order
 assert.ok(isGalaxyPlanet(id) && factor === 5)
 const navigate = (flight: Flight) => flight.navigate('warp', id, undefined, undefined, undefined, factor)
 const flight = new Flight()
 navigate(flight)
 assert.equal(flight.jump?.target, order.id)
 assert.equal(flight.jump?.duration, foldDuration(5))
 for (let frame = 0; flight.jump && frame < 60; frame++) flight.advance(.15)
 assert.equal(flight.s.primary, order.id)
 assert.equal(flight.s.onGround, false)
 assert.ok(flight.d.alt > flight.d.b.atmos)

 const docked = new Flight()
 assert.ok(startStation(docked, 'iss'))
 docked.s.station!.docked = true
 assert.match(navigate(docked), /Undock/)
 assert.equal(docked.jump, undefined)
})
