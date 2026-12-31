// Stable Beyond catalogue addresses for the browser and the voice service.
// The simulator builds these same registered bodies before a jump.
const systems = [
 [900000000001, 'Aster Vale', 'w2', [
  ['r1', 'Cinderbank'], ['w2', 'Pelagos'], ['w3', 'Vordane'], ['g4', 'Halcyon'], ['r5', 'Serein'],
 ]],
 [900000000002, 'Tern Meridian', 'w3', [
  ['r1', 'Pyralis'], ['r2', 'Copperwake'], ['w3', 'Rill'], ['g4', 'Nacre'],
 ]],
 [900000000003, 'Solenne', 'w2', [
  ['r1', 'Riven'], ['w2', 'Vela Shoal'], ['g3', 'Oriel'],
 ]],
 [900000000004, 'Vesper Shoal', 'w2', [
  ['r1', 'Onyx'], ['w2', 'Brine'], ['r3', 'Drift'], ['g4', 'Faraday'],
 ]],
 [900000000005, 'Ravel Arc', 'w3', [
  ['r1', 'Fallow'], ['w2', 'Marl'], ['w3', 'Inlet'], ['r4', 'Rime'], ['g5', 'Tideglass'],
 ]],
 [900000000006, 'Ember Strand', 'w2', [
  ['r1', 'Cairn'], ['w2', 'Saffron'], ['g3', 'Tenebra'], ['r4', 'Frostline'],
 ]],
 [900000000007, 'Sable Meridian', 'w3', [
  ['r1', 'Glassfall'], ['r2', 'Morrow'], ['w3', 'Avelune'], ['g4', 'Hemlock'],
 ]],
 [900000000008, 'Thale Reach', 'w2', [
  ['r1', 'Crownstone'], ['w2', 'Hearth Maris'], ['r3', 'Stillwater'],
 ]],
]

const names = new Map()
const planets = new Set()
for (const [address, system, main, worlds] of systems) {
 const name = system.toLowerCase(), primary = `mw${address}${main}`
 names.set(name, primary)
 names.set(`system ${name}`, primary)
 names.set(`${name} system`, primary)
 for (const [suffix, world] of worlds) {
  const name = world.toLowerCase(), id = `mw${address}${suffix}`
  planets.add(id)
  names.set(name, id)
  names.set(`planet ${name}`, id)
 }
}
const courseVerbs = '(?:enter )?orbit around|(?:jump|warp) to|set (?:a )?course (?:for|to)'
const directOrbit = new RegExp(`^(?:orbit|${courseVerbs}) (?:the )?(.+?)(?:,? at warp(?: factor)? (.+))?$`)

// Catch unsupported flight requests to these destinations before model fallback.
const otherVerbs = [
 '(?:ftl|fly|go|travel|transfer|return|navigate|take (?:me|us)) to',
 '(?:fly|go|pass|travel) (?:past|through|around)',
 '(?:land|splash ?down) (?:at|on)',
 '(?:(?:atmospheric )?entry|landing) (?:at|on|for|into)',
 '(?:enter|descend into|dive into|fly into)(?: (?:the )?atmosphere of)?',
 '(?:launch|take off|lift off) from',
].join('|')
const destination = `(?:the )?(${[...names.keys()].join('|')})\\b`
const reference = new RegExp(`\\b(?:${courseVerbs}|${otherVerbs}) ${destination}`)
const commandStart = '(?:^|[,:;] *|\\b(?:please|not|never|you|we|i|to|then|and|or|but) )'
const simpleReference = new RegExp(`${commandStart}(?:orbit|target|select) ${destination}`, 'g')
const orbitQualifier = /^(?:$|\p{P}| (?:at|using|with|without|in|after|before|and|or|then|but|please|now|orbit|atmosphere|surface|edge|polar|wide|retrograde|prograde|equatorial|tomorrow|tonight|later)\b)/u

export const beyondWorldNames = systems.flatMap(([, system, , worlds]) => [system, ...worlds.map(([, world]) => world)])
export const isBeyondWorld = id => planets.has(id)
export function beyondOrbit(text) {
 const order = text.match(directOrbit)
 const id = order && names.get(order[1])
 if (id) return {id, warp: order[2]}
}
export function mentionsBeyondWorld(text) {
 if (reference.test(text) || /\bmw90000000000[1-8][a-z0-9]*\b/.test(text)) return true
 for (const match of text.matchAll(simpleReference)) {
  const [phrase, name] = match
  if (name !== 'drift' && name !== 'onyx') return true
  // “Orbit drift correction” can describe a readout. A flight qualifier
  // or an explicit destination form such as “planet Drift” disambiguates it.
  if (orbitQualifier.test(text.slice(match.index + phrase.length))) return true
 }
 return false
}
