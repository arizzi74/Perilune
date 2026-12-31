import * as T from 'three'
import {ContactMesh, curve, dye, lights, metal, plated, point, turn, veil, type Point, type Profile} from './contact-mesh'
import {glowArc} from './contact-ring'

const bronze = dye(0xaf8454), copper = dye(0xbe6d54), turquoise = dye(0x64ffec, 3.2)
const aqua = dye(0x7dfff8, 1.65), amber = dye(0xffcb70, 2.45), pearl = dye(0xfff3cf, 3.5)
const pale = dye(0x79ffe4, 1.9, .74), honey = dye(0xff8d39, 2.2, .82)
const petalCount = 7
const frame = new T.Object3D(), axis = new T.Vector3(0, 0, 1), hinge = new T.Object3D()
const gate = (x: number, from: number, to: number) => T.MathUtils.smoothstep(x, from, to)

type LightMesh = T.Mesh<T.BufferGeometry, T.MeshBasicMaterial>

type ApertureMarker = {group: T.Group; glow: T.MeshBasicMaterial; core: T.MeshBasicMaterial}

function bloomTexture() {
 const size = 64, values = new Uint8Array(size * size * 4)
 for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
  const r = Math.hypot((x + .5) / size * 2 - 1, (y + .5) / size * 2 - 1), i = (y * size + x) * 4
  values[i] = values[i + 1] = values[i + 2] = 255
  values[i + 3] = 255 * Math.pow(Math.max(0, 1 - r), 4.3)
 }
 const texture = new T.DataTexture(values, size, size)
 texture.magFilter = T.LinearFilter
 texture.minFilter = T.LinearFilter
 texture.needsUpdate = true
 return texture
}

function halo(texture: T.DataTexture, size: number, tint: number) {
 const material = new T.SpriteMaterial({map: texture, color: tint, transparent: true, depthWrite: false, blending: T.AdditiveBlending, fog: false})
 const sprite = new T.Sprite(material)
 sprite.scale.set(size, size, 1)
 return sprite
}

function cantor(parent: T.Group) {
 const shell = new ContactMesh(), petals = new ContactMesh(), piping = new ContactMesh(), shard = new ContactMesh()
 const profile: readonly Profile[] = [[34, 1115], [211, 978], [439, 690], [465, 310], [555, 22],
  [389, -610], [232, -969], [59, -1170]]
 for (let i = 0; i < 9; i++) {
  const a = i * turn / 9, b = (i + 1) * turn / 9
  const opal = i % 3 === 0 ? dye(0x51c4bf, 1.25) : i % 3 === 1 ? dye(0x387f8b, 1.3) : dye(0x89edda)
  const shade = dye(i % 2 === 0 ? 0x9bfff2 : 0x3c7c92, 1.23)
  const get = (u: number, radius: number, z: number) => point(u + .19 * z / 1000, radius, z)
  for (let row = 1; row < profile.length; row++) {
   const [r, z] = profile[row - 1], [s, h] = profile[row]
   const p = get(a, r, z), q = get(b, r, z), v = get(b, s, h), w = get(a, s, h)
   const facet = get((a + b) * .5 + .13 * Math.sin(row + i), (r + s) * .535, z * .61 + h * .39)
   shard.triangle(p, q, facet, opal); shard.triangle(q, v, facet, shade)
   shard.triangle(v, w, facet, opal); shard.triangle(w, p, facet, opal)
  }
  piping.tube(profile.map(([r, z]) => get(a, r + 29, z)), 14, 3, turquoise)
 }
 for (const sign of [-1, 1]) for (let i = 0; i < 9; i++) {
  const start = i * turn / 9 + .04, end = start + .60
  shell.band(start, end, 5, [bronze, copper, dye(0x427b79), bronze], t => {
   const z = sign * (1012 + 96 * Math.sin(Math.PI * t)), next = z - sign * 155
   return sign > 0 ? [[108, z], [212, z], [307, next], [199, next]] : [[199, next], [307, next], [212, z], [108, z]]
  })
  piping.strip(start + .074, end - .031, 229, sign * 1021, 19, 28, i % 3 === 0 ? turquoise : amber, 6)
 }
 const opal = shard.mount(parent, 'Cantor • nine irregular opal facets', metal(0x65efde, .51, .28, .26))
 shell.mount(parent, 'Cantor • metallic suspension collars', plated(0x93664a, .12, .43, .40), 870)
 const crystalVeins = piping.mount(parent, 'Cantor • opal light conduits', lights())

 const spine = (t: number): Point => [520 * t + 239 * Math.sin(t * Math.PI), 145 * t * t, 1490 * t]
 const lip = (t: number, side: number): Point => {
  const [x, y, z] = spine(t), width = 218 * Math.pow(Math.sin(Math.PI * t), .92) + 10
  return [x + 112 * side * Math.sin(Math.PI * t), y + side * width, z - side * 115 * Math.sin(Math.PI * t)]
 }
 for (let i = 0; i < 18; i++) {
  const a = i / 18, b = (i + 1) / 18
  const l = lip(a, -1), r = lip(a, 1), s = lip(b, 1), t = lip(b, -1)
  const [x0, y0, z0] = spine(a), [x1, y1, z1] = spine(b)
  petals.quad(l, [x0 + 43, y0, z0], [x1 + 43, y1, z1], t, copper)
  petals.quad([x0 + 43, y0, z0], r, s, [x1 + 43, y1, z1], bronze)
  petals.quad(r, l, t, s, dye(0x463639))
 }
 petals.tube(curve(16, spine), t => 55 * (1 - t) + 13, 5, bronze)
 const edges = new ContactMesh()
 for (const side of [-1, 1]) edges.tube(curve(18, t => {
  const [x, y, z] = lip(t, side)
  return [x + 24, y, z]
 }), t => 13 * (1 - t) + 8, 4, side < 0 ? amber : turquoise)
 for (let i = 0; i < 6; i++) {
  const a = .16 + .117 * i
  const k = (u: number): Point => {
   const [x, y, z] = lip(a + .063 * u, -1), [r, h, j] = spine(a + .11 * u)
   return [T.MathUtils.lerp(x, r + 43, u) + 16, T.MathUtils.lerp(y, h, u), T.MathUtils.lerp(z, j, u)]
  }
  petals.tube(curve(5, k), 9, 3, i % 2 ? bronze : copper)
  edges.tube(curve(4, u => k(u * .48 + .12)), 4.5, 3, i % 3 === 0 ? turquoise : amber)
 }
 const petalHull = new T.InstancedMesh(petals.geometry(1040), plated(0xa67254, .10, .45, .41), petalCount)
 const petalLight = new T.InstancedMesh(edges.geometry(), lights(), petalCount)
 for (const mesh of [petalHull, petalLight]) {
  mesh.name = 'Cantor • unfurling resonator vanes'
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
  mesh.frustumCulled = false
  parent.add(mesh)
 }
 const meridians = Array.from({length: 3}, (_, i) => {
  const group = new T.Group(), ring = new ContactMesh(), beads = new ContactMesh()
  group.name = 'Cantor • armillary resonance yoke'
  const r = 1110 + i * 144
  for (let section = 0; section < 5; section++) {
   const a = section * turn / 5 + .073, b = a + 1.04
   ring.strip(a, b, r, 0, 45, 54, i === 1 ? copper : bronze, 20)
   ring.strip(a - .014, a + .093, r, 0, 104, 106, bronze, 3)
   for (let j = 0; j < 5; j++) beads.strip(a + .159 * j, a + .041 + .159 * j, r, 43, 41, 34, i === 1 ? honey : turquoise, 2)
  }
  ring.mount(group, 'Armillary metal girdle', metal(0x467c79, .13, .47, .47))
  beads.mount(group, 'Armillary light segments', lights())
  parent.add(group)
  return group
 })
 return {opal, crystalVeins, petalHull, petalLight, meridians}
}

function passageMarker(z: number): ApertureMarker {
 const group = new T.Group(), bright = new ContactMesh(), bloom = new ContactMesh()
 group.name = 'Aligned passage guide'
 group.position.set(3800, 0, z)
 for (let i = 0; i < 4; i++) {
  const a = .44 + i * turn / 4, b = a + .51
  bright.strip(a - .045, b + .06, 1440, 0, 24, 21, dye(0x14e7ff, 1.15), 10)
  bright.strip(a, b, 1498, 0, 11, 12, dye(0xffaf55, 1.4), 8)
  for (let k = 0; k < 5; k++) bright.box(a + k * .1, a + .015 + k * .1, 1465, 1510 + (k === 0 ? 93 : 0), -10, 10, aqua)
  glowArc(bloom, a - .075, b + .105, 1450, -22, 185, dye(0x21dfff, .85, .27), 12)
 }
 const core = veil(), glow = veil()
 bright.mount(group, 'Passage guide marks', core)
 bloom.mount(group, 'Diffuse guide light', glow)
 return {group, core, glow}
}

function answer(parent: T.Group) {
 const group = new T.Group(), threads = new ContactMesh(), chroma = new ContactMesh(), knots = new ContactMesh()
 group.name = 'Wavefront • polarized communications'
 for (let i = 0; i < 6; i++) {
  const a = i * turn / 6 + .065, b = a + .79, r = 4250 + (i % 3) * 130
  threads.strip(a, b, r, 0, 16, 11, pale, 22)
  threads.strip(a + .081, b - .081, r + 116, 0, 11, 9, honey, 18)
  glowArc(chroma, a - .032, b + .034, r, -8, 228, dye(0x39e6fd, 1.6, .18), 22)
  for (let j = 0; j < 5; j++) {
   const f = a + (j + .2) * (b - a) / 5.2, extent = (3 + (j * 5 + i) % 4) * .012
   knots.box(f, f + .010, r + 142, r + 245 + 800 * extent, -8, 8, j === 0 ? pearl : pale)
  }
 }
 const stream = new ContactMesh(), fog = new ContactMesh()
 for (let i = 0; i < 5; i++) {
  const a = i * turn / 5 - .13, b = a + .91
  stream.strip(a, b, 6930, 111, 21, 12, pale, 23)
  stream.strip(a + .18, b + .043, 6680, 390, 14, 12, honey, 22)
  glowArc(fog, a - .02, b + .02, 6930, 96, 299, dye(0x49f5ff, 1.27, .16), 24)
 }
 const rings = threads.mount(group, 'Spectral waveform carriers', veil())
 const faint = chroma.mount(group, 'Wavefront aureole', veil())
 const flecks = knots.mount(group, 'Measured phase markers', veil())
 const beaconGroup = new T.Group()
 beaconGroup.name = 'Communication capture in the inner shell'
 const capture = stream.mount(beaconGroup, 'Induction streams inside city ring', veil())
 const captureGlow = fog.mount(beaconGroup, 'Diffuse induction light', veil())
 const markers = [-1770, -70, 2280, 4280].map(passageMarker)
 for (const marker of markers) parent.add(marker.group)
 parent.add(group, beaconGroup)
 return {group, beaconGroup, rings, faint, flecks, capture, captureGlow, markers}
}

export class ChoirSignal {
 readonly group = new T.Group()
 private cantor = cantor(this.group)
 private answer = answer(this.group)
 private readonly bloom = bloomTexture()
 private readonly glare = halo(this.bloom, 3770, 0x68ffec)
 private readonly aureole = halo(this.bloom, 2200, 0x88e9fb)

 constructor() {
  this.group.name = 'The Choir • independent Cantor and passage lights'
  this.glare.name = 'Cantor • optical scatter'
  this.aureole.name = 'Cantor • front response light'
  this.aureole.position.z = 1130
  this.group.add(this.glare, this.aureole)
 }

 update(time: number, phase: number, signal: number, distance: number, mobile: boolean) {
  const {opal, crystalVeins, petalHull, petalLight, meridians} = this.cantor
  const awaken = gate(phase, 0, .39), radiant = .88 + .12 * Math.sin(time * 1.9)
  opal.material.emissiveIntensity = .33 + awaken * .67 + signal * .43
  crystalVeins.material.color.setScalar(.85 + awaken * .57 * radiant + signal * .7)
  for (let i = 0; i < petalCount; i++) {
   const turnRate = turn * i / petalCount + time * .043
   frame.position.set(0, 0, -712)
   frame.quaternion.setFromAxisAngle(axis, turnRate)
   frame.translateX(113)
   hinge.rotation.set(0, -.14 + awaken * .64 + Math.sin(i + time * .8) * .018, 0)
   hinge.updateMatrix()
   frame.updateMatrix()
   frame.matrix.multiply(hinge.matrix)
   petalHull.setMatrixAt(i, frame.matrix)
   petalLight.setMatrixAt(i, frame.matrix)
  }
  petalHull.instanceMatrix.needsUpdate = true
  petalLight.instanceMatrix.needsUpdate = true
  petalLight.material.color.setScalar(.72 + awaken * .40 + signal * .55)
  for (let i = 0; i < meridians.length; i++) {
   const arm = meridians[i]
   arm.rotation.set(.41 + .47 * i, .57 * Math.sin(i + time * .06), i * 1.8 + time * (.06 - .039 * i))
  }
  this.glare.material.opacity = .11 + awaken * .29 + signal * .30
  this.aureole.material.opacity = .28 + awaken * .52 + signal * .39
  this.aureole.scale.setScalar(1860 + awaken * 920 + signal * 720)
  const {group, beaconGroup, rings, faint, flecks, capture, captureGlow, markers} = this.answer
  const communication = gate(phase, .13, .47)
  const open = gate(phase, .62, 1)
  group.visible = communication > 0
  group.rotation.z = time * .035 + phase * .67
  const spread = .66 + .75 * phase + .11 * Math.sin(time * .65)
  group.scale.set(spread, spread, 1)
  group.position.z = 105 + Math.sin(time * .6) * 420 * communication
  this.fade([rings, faint, flecks], communication * (.56 + .4 * radiant) + signal * .28)
  faint.visible = !mobile
  beaconGroup.visible = communication > 0
  beaconGroup.rotation.z = -time * .026
  this.fade([capture, captureGlow], communication * .7 + signal * .29)
  captureGlow.visible = !mobile
  for (let i = 0; i < markers.length; i++) {
   const marker = markers[i], pulse = .76 + .24 * Math.sin(time * 2.6 - i * .72)
   marker.group.rotation.z = -.05 + i * .075 + .09 * Math.sin(time * .37 - i * .5)
   const far = 1 - gate(distance, 15500, 38000)
   marker.group.visible = open * far > .008
   marker.core.opacity = (open * pulse + signal * .33) * far
   marker.glow.opacity = (open * .79 + signal * .19) * far
  }
 }

 private fade(meshes: LightMesh[], opacity: number) {
  for (const mesh of meshes) mesh.material.opacity = opacity
 }
}
