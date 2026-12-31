import {beyondOrbit, beyondWorldNames, isBeyondWorld, mentionsBeyondWorld} from './beyond-worlds.mjs'

// Canonical route names are shared by the typed reader and the voice service.
const galaxies = {
 milkyway: ['Milky Way', 'milkyway', 'our galaxy'],
 andromeda: ['Andromeda', 'M31', 'M 31', 'Messier 31'],
 triangulum: ['Triangulum', 'M33', 'M 33', 'Messier 33'],
 lmc: ['Large Magellanic Cloud', 'LMC', 'L M C'],
 smc: ['Small Magellanic Cloud', 'SMC', 'S M C'],
 whirlpool: ['Whirlpool', 'M51', 'M 51', 'Messier 51'],
 centaurus: ['Centaurus A', 'Centaurus', 'NGC 5128', 'NGC5128'],
 sombrero: ['Sombrero', 'M104', 'M 104', 'Messier 104'],
 m87: ['Virgo A', 'M87', 'M 87', 'Messier 87'],
}
const otherPlaces = {
 midpoint: ['midpoint', 'local group midpoint', 'midpoint between the milky way and andromeda', 'midpoint between milky way and andromeda'],
 void: ['void', 'intergalactic void'],
 random: ['random void', 'random intergalactic void', 'random point in intergalactic space', 'random point in the void'],
 choir: ['choir gate', 'choir', 'choir outskirts'],
 gate: ['gate', 'choir passage', 'gate aperture'],
 resonator: ['resonator', 'choir resonator'],
}
const readback = ['atlas', 'signal', 'passage']
const places = {...galaxies, ...otherPlaces}
const aliases = new Map(Object.entries(places).flatMap(([id, names]) => names.map(name => [name.toLowerCase(), id])))
const sides = '(edge(?: on)?|pole(?: on)?|polar|face on|portrait)'
const angleSuffix = new RegExp(`,? ${sides}$`)
const anglePrefix = new RegExp(`^${sides} `)
const factors = new Map([
 ['1', 1], ['1.0', 1], ['one', 1],
 ['5', 5], ['5.0', 5], ['five', 5],
 ['9.9', 9.9], ['nine point nine', 9.9], ['9 point 9', 9.9],
])
export const beyondNames = [...Object.values(galaxies).map(([name]) => name), 'Choir Gate', 'Local Group midpoint', 'intergalactic void', ...beyondWorldNames]
const validFactor = new Set(factors.values())

const isGalaxy = id => Object.hasOwn(galaxies, id)
const placeFor = value => aliases.get(value) ?? aliases.get(value.replace(/ galaxy$/, ''))
const proposal = (id, side = '', factor = '') => ({action: 'explore', mode: 'beyond', target: null, message: [id, side, factor].join('|')})

export function decodeBeyond(message) {
 if (typeof message !== 'string') return
 const [id, side, factor, extra] = message.split('|')
 if (extra !== undefined || factor === undefined) return
 const observing = id.startsWith('look:') && isGalaxy(id.slice(5))
 if (readback.includes(id) || observing) return side === '' && factor === '' ? {id, side: undefined, factor: undefined} : undefined
 if ((!Object.hasOwn(places, id) && !isBeyondWorld(id)) || side && (!isGalaxy(id) || !['edge', 'pole', 'portrait'].includes(side))) return
 const speed = factor === '' ? undefined : Number(factor)
 if (speed !== undefined && (!validFactor.has(speed) || String(speed) !== factor)) return
 return {id, side: side || undefined, factor: speed}
}

export function beyondIntent(order) {
 if (/^(?:(?:open|show(?: me)?|view|switch to) (?:the )?)?(?:intergalactic atlas|beyond the milky way atlas|intergalactic map)$/.test(order)) return proposal('atlas')
 if (/^(?:(?:signal|hail|contact|transmit to) (?:the )?choir(?: gate)?|send (?:a |the )?(?:beacon|signal) to (?:the )?choir(?: gate)?|send (?:the )?choir (?:a |the )?(?:beacon|signal))$/.test(order)) return proposal('signal')
 if (/^(?:(?:fly|go|pass|travel) through (?:the )?(?:choir )?gate|(?:engage|start|begin) (?:the )?(?:choir )?passage assist)$/.test(order)) return proposal('passage')
 const orbit = beyondOrbit(order)
 if (orbit) {
  const factor = orbit.warp === undefined ? '' : factors.get(orbit.warp)
  if (factor !== undefined) return proposal(orbit.id, '', factor)
  return
 }
 const look = order.match(/^(?:look(?: back)? at|point at|turn toward) (?:the )?(.+)$/)
 if (look) {
  const id = placeFor(look[1])
  if (isGalaxy(id)) return proposal(`look:${id}`)
  return
 }
 const jump = order.match(/^(?:jump|warp|ftl|fly|go|travel|take (?:me|us)) to (?:the |a |an )?(.+)$/)
 if (!jump) return
 let destination = jump[1]
 const tail = destination.match(angleSuffix)
 if (tail) destination = destination.slice(0, tail.index)
 const speed = destination.match(/,? (?:at |using |with )?warp(?: factor)? (.+)$/)
 const factor = speed && factors.get(speed[1])
 if (speed) {
  if (!factor) return
  destination = destination.slice(0, speed.index)
 }
 const suffix = destination.match(angleSuffix), prefix = destination.match(anglePrefix)
 if ([tail, suffix, prefix].filter(Boolean).length > 1) return
 const angle = tail ?? suffix ?? prefix
 if (suffix) destination = destination.slice(0, suffix.index)
 if (prefix) destination = destination.slice(prefix[0].length)
 const id = placeFor(destination.replace(/^the /, ''))
 if (!id || angle && !isGalaxy(id)) return
 const side = angle && (/^edge/.test(angle[1]) ? 'edge' : /^pol/.test(angle[1]) ? 'pole' : 'portrait')
 return proposal(id, side || '', factor || '')
}

// A partial or conditional intergalactic request must not be reinterpreted
// as an unrelated solar-system action by the voice planner.
export function mentionsBeyond(text) {
 if (mentionsBeyondWorld(text)) return true
 if (/\b(?:intergalactic|andromeda|triangulum|magellanic|whirlpool|centaurus|sombrero|virgo a|choir|resonator|midpoint|m ?(?:31|33|51|87|104)|messier (?:31|33|51|87|104)|ngc ?5128|[ls] ?m ?c|random void)\b/.test(text)) return true
 return /\b(?:jump|warp|go|fly|travel) to (?:the )?(?:milky ?way|void)\b|\b(?:look(?: back)? at|point at|turn toward) (?:the )?milky ?way\b|\b(?:fly|go|pass|travel) through (?:the )?gate\b|\bpassage assist\b/.test(text)
}
