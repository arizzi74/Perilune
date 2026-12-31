import * as T from 'three'
import {ContactMesh, curve, dye, lights, plated, mixDye, point, turn, veil, type Dye, type Point} from './contact-mesh'

const bone = dye(0xe4cfaa), gold = dye(0xb78f61), pearl = dye(0xb7d2cb), silicate = dye(0x536e76)
const metalBlue = dye(0x334957), obsidian = dye(0x1d2534), purpleSteel = dye(0x5b4c66), copper = dye(0x8c5055)
const lantern = dye(0xffc270, 2.8), ivory = dye(0xffedca, 2.7), sea = dye(0x62ffeb, 2.95), lilac = dye(0xa6a7ff, 2.35)
const smooth = T.MathUtils.smoothstep, lerp = T.MathUtils.lerp
const instanceFrame = new T.Object3D()

type Section = readonly [x: number, y: number, z: number, width: number, depth: number]
type Model = {body: ContactMesh; foil: ContactMesh; lamps: ContactMesh; wake: ContactMesh}

function loft(body: ContactMesh, sections: readonly Section[], sides: number, palette: readonly Dye[]) {
 const band = ([x, y, z, width, depth]: Section) => Array.from({length: sides}, (_, i): Point => {
  const a = i * turn / sides + .17
  return [x, y + width * Math.cos(a), z + depth * Math.sin(a)]
 })
 const first = band(sections[0])
 let last = first
 for (const section of sections.slice(1)) {
  const next = band(section)
  for (let i = 0; i < sides; i++) {
   const k = (i + 1) % sides
   body.quad(last[i], last[k], next[k], next[i], palette[i % palette.length])
  }
  last = next
 }
 for (let i = 1; i < sides - 1; i++) {
  body.triangle(first[0], first[i + 1], first[i], palette[0])
  body.triangle(last[0], last[i], last[i + 1], palette[0])
 }
}

function model(): Model {return {body: new ContactMesh(), foil: new ContactMesh(), lamps: new ContactMesh(), wake: new ContactMesh()}}

function sheet(
 mesh: Model, inner: (t: number) => Point, outer: (t: number) => Point,
 curvature: number, tint: Dye, highlight: Dye, cells = 16,
) {
 const across = (t: number, u: number): Point => {
  const a = inner(t), b = outer(t)
  return [lerp(a[0], b[0], u), lerp(a[1], b[1], u), lerp(a[2], b[2], u) + curvature * Math.sin(Math.PI * u) * Math.sin(Math.PI * t)]
 }
 const wax = (t: number, u: number) => {
  const c = mixDye(tint, highlight, Math.min(1, .14 + u * .61 + .21 * Math.sin(Math.PI * t)))
  return mixDye(c, [c[0], c[1], c[2], c[3] * .38], Math.pow(Math.abs(2 * t - 1), 2))
 }
 for (let j = 0; j < 4; j++) for (let k = 0; k < cells; k++) {
  const a = k / cells, b = (k + 1) / cells, u = j / 4, v = (j + 1) / 4
  mesh.foil.quad(across(a, u), across(b, u), across(b, v), across(a, v), wax(a, u), wax(b, u), wax(b, v), wax(a, v))
 }
 mesh.body.tube(curve(cells, outer), t => 13 + 19 * Math.sin(Math.PI * t), 4, gold)
 mesh.body.tube(curve(cells, inner), 19, 4, silicate)
 mesh.lamps.tube(curve(cells, t => {
  const [x, y, z] = across(t, .84)
  return [x, y, z + 6]
 }), t => 3 + 4 * Math.sin(Math.PI * t), 3, tint[0] > tint[2] ? lantern : sea)
 for (const t of [.22, .39, .57, .74]) {
  mesh.body.tube(curve(5, u => across(t, u)), 7, 3, pearl)
 }
}

function ribbon(mesh: ContactMesh, x: number, y: number, z: number, length: number, width: number, tint: Dye, shear: number) {
 const color = (u: number, v: number) => [tint[0], tint[1], tint[2], tint[3] * Math.pow(1 - u, 2.7) * v] as const
 const p = (t: number, s: number): Point => [x - t * length, y + shear * t * t + s * width * (.64 + t * .95), z - t * 215]
 for (let i = 0; i < 12; i++) {
  const t = i / 12, u = (i + 1) / 12
  mesh.quad(p(t, -1), p(u, -1), p(u, 0), p(t, 0), color(t, 0), color(u, 0), color(u, 1), color(t, 1))
  mesh.quad(p(t, 0), p(u, 0), p(u, 1), p(t, 1), color(t, 1), color(u, 1), color(u, 0), color(t, 0))
 }
}

function canticle() {
 const craft = model(), {body, lamps, wake} = craft
 loft(body, [
  [-2300, -180, -106, 22, 23], [-2020, -164, -74, 106, 91], [-1535, -127, -6, 223, 173],
  [-790, -67, 53, 328, 267], [-290, 35, 115, 426, 352], [221, 110, 150, 394, 315],
  [632, 125, 186, 296, 265], [1105, 65, 160, 177, 174], [1540, -53, 100, 86, 90], [2220, -275, 4, 10, 17],
 ], 8, [gold, pearl, silicate, metalBlue, obsidian, purpleSteel, copper, gold])
 loft(body, [
  [-2110, 130, -110, 12, 14], [-1580, 470, -85, 101, 82], [-912, 890, 5, 148, 143],
  [-291, 1135, 60, 153, 164], [252, 1214, 120, 115, 132], [753, 1085, 178, 92, 116],
  [1322, 819, 142, 113, 120], [1840, 422, 85, 78, 64], [2560, -145, 7, 7, 9],
 ], 7, [bone, pearl, silicate, metalBlue, copper, gold, pearl])
 loft(body, [
  [-2015, -546, -55, 22, 23], [-1552, -772, 50, 123, 92], [-1017, -994, 143, 166, 157],
  [-308, -1035, 226, 190, 188], [366, -910, 271, 136, 172], [891, -629, 209, 98, 137], [1460, -206, 117, 17, 26],
 ], 7, [gold, bone, purpleSteel, metalBlue, obsidian, copper, bone])
 for (let i = 0; i < 7; i++) {
  const x = -1390 + 365 * i, y = 604 + 575 * Math.sin((i + 1) * Math.PI / 10)
  body.tube([[x - 225, 129, 290], [x, y * .49, 365], [x + 299, y, 208]], i % 2 === 0 ? 53 : 29, 5, i % 2 === 0 ? gold : silicate)
  body.tube([[x - 467, -68, 249], [x - 260, -503, 344], [x - 80, -916 + i * 36, 355]], i % 2 === 0 ? 47 : 24, 5, silicate)
  lamps.tube([[x - 183, 197, 465], [x - 66, 236, 483], [x + 70, 258, 462]], 16, 4, i % 2 === 0 ? sea : ivory)
  lamps.tube([[x - 210, -897, 372], [x - 100, -924, 407], [x + 13, -915, 414]], 12, 4, lantern)
 }
 const plate = (t: number, side: number): Point => [
  -1880 + 4060 * t + side * 335 * Math.sin(Math.PI * t),
  40 - 103 * t + (side < 0 ? -1 : 1) * (240 + 122 * Math.sin(t * Math.PI)) * Math.sin(Math.PI * t),
  9 + (430 - Math.abs(t - .45) * 620) * Math.sin(Math.PI * t),
 ]
 for (const d of [-1, 1]) {
  body.tube(curve(24, t => plate(t, d)), t => 18 + Math.sin(Math.PI * t) * 42, 5, gold)
  for (let i = 0; i < 16; i++) lamps.tube(curve(3, t => {
   const [x, y, z] = plate((i + .19 + .56 * t) / 16, d)
   return [x, y, z + 73]
  }), i % 3 === 0 ? 20 : 10, 3, i % 3 === 0 ? ivory : sea)
 }
 for (const j of [-1, 1]) {
  sheet(craft,
   t => [-1790 + 2210 * t, j * (220 + 160 * Math.sin(Math.PI * t)), 219 + 69 * t],
   t => [-2620 + 3290 * t, j * (330 + 580 * Math.sin(Math.PI * t) + 99 * t), 10 + 140 * t],
   159, dye(j < 0 ? 0x984578 : 0x7679af, 1.10, .41), dye(j < 0 ? 0xfa8167 : 0xe7d9a1, 1.75, .61), 22,
  )
  ribbon(wake, -2023, j * 181, 76, 1950, 149, dye(j > 0 ? 0x45dbf6 : 0xf26994, 1.95, .53), j * 290)
 }
 return craft
}

function folio() {
 const craft = model(), {body, lamps, wake} = craft
 loft(body, [
  [-660, 0, -56, 10, 16], [-431, 0, -4, 62, 58], [-191, 6, 32, 113, 109],
  [52, 16, 39, 144, 137], [309, 0, 22, 90, 96], [528, -51, -14, 14, 21], [731, -110, -64, 4, 4],
 ], 7, [gold, bone, pearl, silicate, purpleSteel, metalBlue, pearl])
 for (const sign of [-1, 1]) {
  const inner = (t: number): Point => [-336 + 745 * t, sign * (77 + 63 * Math.sin(Math.PI * t)), 84 - 49 * t]
  const outside = (t: number): Point => [-774 + 1355 * t - .09 * sign * 700 * Math.sin(Math.PI * t),
   sign * (248 + 572 * Math.sin(Math.PI * t) + t * 84), -117 + 216 * Math.sin(Math.PI * t)]
  const second = (t: number): Point => [-1010 + 1340 * t, sign * (253 + 370 * Math.sin(Math.PI * t)), -162 + 40 * t]
  sheet(craft, inner, outside, 115, dye(0x5c73ae, 1.23, .44), dye(sign > 0 ? 0xffd999 : 0xdcbdeb, 1.54, .69))
  sheet(craft, inner, second, -45, dye(0x5b9fb8, 1.13, .57), dye(0x96e7e5, 1.72, .46), 12)
  body.tube([[-391, 0, 71], [-789, sign * 295, -7], [-990, sign * 427, -134]], t => 32 * (1 - t) + 5, 5, gold)
  body.tube([[158, sign * 91, 67], [174, sign * 415, 139], [-47, sign * 825, 65]], t => 36 * (1 - t) + 9, 5, pearl)
  lamps.tube(curve(13, t => {
   const [x, y, z] = outside(t)
   return [x, y, z + 20]
  }), t => 11 - 5 * t, 3, sign < 0 ? sea : ivory)
  lamps.tube([[-382, sign * 48, 101], [-171, sign * 86, 158], [105, sign * 87, 195], [304, sign * 49, 134]], 15, 4, sign > 0 ? ivory : lilac)
  ribbon(wake, -514, sign * 139, 34, 1280, 82, dye(sign > 0 ? 0x64ffe6 : 0xf47ca4, 2.3, .56), sign * 107)
 }
 return craft
}

function shuttle() {
 const craft = model(), {body, lamps, wake} = craft
 loft(body, [
  [-355, 0, -17, 5, 7], [-208, -6, 38, 41, 54], [-20, 7, 56, 70, 61],
  [96, -8, 41, 57, 48], [260, -56, -5, 7, 8], [327, -76, -24, 2, 2],
 ], 6, [metalBlue, pearl, gold, silicate, copper, obsidian])
 for (const sign of [-1, 1]) {
  const hull = (t: number): Point => [-367 + 621 * t, sign * (19 + 210 * Math.sin(t * Math.PI) + 38 * t), -27 + 91 * Math.sin(t * Math.PI)]
  body.tube(curve(9, hull), t => 10 + 19 * Math.sin(Math.PI * t), 4, sign > 0 ? gold : pearl)
  body.tube([[-253, 0, 43], [-287, sign * 180, 39], [-381, sign * 276, -17]], t => 16 - 12 * t, 4, gold)
  lamps.tube(curve(8, t => {
   const [x, y, z] = hull(t)
   return [x, y, z + 32]
  }), 8, 3, sign > 0 ? sea : ivory)
  ribbon(wake, -270, sign * 65, 34, 755, 34, dye(sign > 0 ? 0x38ede9 : 0xf0b173, 2.5, .61), sign * 53)
 }
 return craft
}

class Formation {
 private meshes: T.InstancedMesh<T.BufferGeometry, T.Material>[]
 private engine: T.MeshBasicMaterial
 private trail: T.InstancedMesh<T.BufferGeometry, T.MeshBasicMaterial>

 constructor(parent: T.Group, name: string, model: Model, count: number) {
  this.engine = lights()
  this.trail = new T.InstancedMesh(model.wake.geometry(), veil(), count)
  const body = new T.InstancedMesh(model.body.geometry(920), plated(0x926f69, .16, .37, .46), count)
  const lamps = new T.InstancedMesh(model.lamps.geometry(), this.engine, count)
  this.meshes = [body, lamps, this.trail]
  if (!model.foil.empty) this.meshes.push(new T.InstancedMesh(model.foil.geometry(), veil(false), count))
  for (const mesh of this.meshes) {
   mesh.name = name
   mesh.frustumCulled = false
   mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
   parent.add(mesh)
  }
 }

 pose(index: number, center: Point, pitch: number, yaw: number, bank: number, size: number) {
  instanceFrame.position.fromArray(center)
  instanceFrame.rotation.set(pitch, yaw, bank)
  instanceFrame.scale.setScalar(size)
  instanceFrame.updateMatrix()
  for (const mesh of this.meshes) mesh.setMatrixAt(index, instanceFrame.matrix)
 }

 finish(shine: number, trail: number) {
  for (const mesh of this.meshes) mesh.instanceMatrix.needsUpdate = true
  this.engine.color.setScalar(shine)
  this.trail.material.opacity = trail
 }
}

export class ChoirFleet {
 readonly group = new T.Group()
 private looms = new Formation(this.group, 'Canticle • double-keel lattice tenders', canticle(), 2)
 private folios = new Formation(this.group, 'Folio • stained membrane sailing packets', folio(), 8)
 private shuttles = new Formation(this.group, 'Thread • silver outriders', shuttle(), 13)

 constructor() {this.group.name = 'The Choir • cruising flotilla and docking craft'}

 update(time: number, phase: number, signal: number, mobile: boolean, stationAngle: number) {
  const t = time * .24, split = smooth(phase, .18, .66), latch = smooth(phase, .59, .98)
  // Approach in the ring's frame so each packet keeps its assigned lane as the ring turns.
  const berthHeading = .121
  this.group.rotation.z = stationAngle - berthHeading
  const drift = Math.sin(t * .17), flare = (.92 + .08 * Math.cos(t * 3.2)) * (1 + signal * .63)
  this.looms.pose(0, [-11780 + drift * 925 + split * 540, -1680 + drift * 471 - split * 515, 5440 - drift * 620],
   -.11 + .16 * drift, .23 + .20 * drift, .32 - .19 * split, .92)
  this.looms.pose(1, [12210 - drift * 1270 - split * 550, 7310 + drift * 467 + split * 720, -3380 - 610 * split],
   .39 - .22 * drift, 2.47 - .17 * drift, -.25 + .16 * split, 1.28)
  this.looms.finish(flare, .78 + split * .15)

  for (let i = 0; i < 7; i++) {
   const wing = i < 4 ? -1 : 1, rank = i < 4 ? i : i - 4, flow = Math.sin(.22 * t + i * .46)
   const outerLeader = wing < 0 && rank === 0
   const awake: Point = [wing * (6400 + rank * 1540) + flow * 1080,
    wing * (4500 - rank * 783) + 580 * Math.sin(.3 * t + i),
    (wing < 0 ? 5350 : 5900) + rank * 1140 + 480 * flow + (outerLeader ? 2200 : 0)]
   // Assign berths in the same angular order as the cruising ships.
   const berth = (wing < 0 ? 3 : 2) - rank
   const docked = point(berthHeading + (wing < 0 ? 3.32 + berth * .25 : .13 + berth * .31), 8655 + berth * 95, 3080 + 225 * (berth % 2))
   const progress = smooth(phase, .38 + rank * .032, .91 + rank * .023)
   const [x, y, z] = awake
   const arc = Math.sin(Math.PI * progress)
   // The outermost packet takes a higher arc across the Thread approach.
   const to: Point = [lerp(x, docked[0], progress), lerp(y, docked[1], progress) + wing * 2320 * arc,
    lerp(z, docked[2], progress) + (outerLeader ? 4800 : 2200) * arc]
   this.folios.pose(i, to, .15 + .35 * Math.sin(i * 3.1 + t * .29) * (1 - latch),
    .36 - wing * .27 + flow * .37 - progress * (wing > 0 ? .8 : 1.25),
    wing * (.09 + rank * .077) + progress * (berthHeading - .26), (.74 + .15 * Math.sin(i * 4.1)) * (rank === 0 ? 1.35 : 1))
  }
  // The host craft holds beyond the guide's rim while the larger packets berth.
  this.folios.pose(7, [6290 + drift * 230 + latch * 1240, -1000 + drift * 175 + latch * 310, 3080 + split * 640 - latch * 1440],
   -.22 + .18 * drift, .49 + split * .60, -.33 + latch * .42, .62)
  this.folios.finish(flare * (1 + latch * .24), 1 - latch * .78)

  for (let i = 0; i < 13; i++) {
   const sign = i % 2 ? 1 : -1, order = Math.floor(i / 2), k = i * .249
   // The final positive-wing Thread swings wide of the Folio approach.
   const a = (sign < 0 ? 3.64 : -.18) + order * .17 + (sign > 0 && order === 5 ? .30 : 0)
   const r = (sign < 0 ? 5340 : 4730) + order * 900
   const path = a + sign * .12 * (1 - latch) * Math.sin(k + t * .28) + split * sign * .17
   const fly = point(path, r, 2510 + order * 830 - sign * 1380 + 470 * Math.sin(k + t * .67))
   const dock = point(a + sign * .24 + berthHeading, 7980 + order % 3 * 145, 1390 + .62 * order * 240)
   const part = smooth(phase, .39 + order * .027, .9 + order * .015)
   this.shuttles.pose(i, [lerp(fly[0], dock[0], part), lerp(fly[1], dock[1], part), lerp(fly[2], dock[2], part) + 1510 * Math.sin(Math.PI * part)],
    -.36 + sign * .28 * Math.sin(k + t * .59), -.55 + sign * .34 + .35 * Math.cos(k + t * .29),
    .62 * Math.sin(path) - sign * split * .29 + part * berthHeading, mobile && i > 8 ? .0001 : .72 + .36 * Math.sin(i * 3.1 + 1.3))
  }
  this.shuttles.finish(flare * .91, .94 - latch * .83)
 }
}
