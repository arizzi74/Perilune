import * as T from 'three'
import {ContactMesh, curve, dye, lights, metal, plated, point, turn, veil, type Dye, type Point, type Profile} from './contact-mesh'

const districts = 18
const spacing = turn / districts
const hull: readonly Dye[] = [
 dye(0x807365), dye(0x506671), dye(0x687d7d), dye(0x3c545b), dye(0x687377),
 dye(0x36434a), dye(0x392e35), dye(0x253343), dye(0x5b575a), dye(0x5e6369),
]
const hullLight: readonly Dye[] = [
 dye(0xa58f74), dye(0x637375), dye(0x879293), dye(0x5d665f), dye(0x7d8178),
 dye(0x485251), dye(0x504147), dye(0x323d49), dye(0x615d65), dye(0x706f6b),
]
const truss = dye(0x576b73), cool = dye(0x29414a), slate = dye(0x1c2a3a)
const brass = dye(0xb08b55), bronze = dye(0x665144), ivory = dye(0xd0b28e)
const teal = dye(0x7dfff8, 2.6), cyan = dye(0x40b8fc, 1.6)
const gold = dye(0xffaf54, 2.7), whiteGold = dye(0xffe6ba, 2.8), ember = dye(0xf47953, .88)

function elevation(angle: number) {
 return 280 * Math.sin(angle * 3 - .7) + 115 * Math.sin(angle * 6 + 1.2)
}

function inhabitedShell(angle: number, districtProgress: number): readonly Profile[] {
 const lift = elevation(angle), chamfer = 250 * Math.pow(Math.abs(2 * districtProgress - 1), 5)
 return [
  [7580 + chamfer, 360 + lift * .40], [7870 + chamfer * .37, 840 + lift * .76],
  [8430, 1150 + lift * .86 - chamfer], [8950, 1045 + lift - chamfer],
  [9380 - chamfer * .37, 645 + lift * .81 - chamfer], [9695 - chamfer, 240 + lift * .44],
  [9665 - chamfer, -85], [9260, -315], [8250, -350], [7550 + chamfer, -118],
 ]
}

function roof(angle: number, radius: number, start: number, span: number) {
 const points = inhabitedShell(angle, (angle - start) / span)
 const i = radius < 8430 ? 1 : radius < 8950 ? 2 : 3
 const [r, z] = points[i], [s, h] = points[i + 1]
 return T.MathUtils.lerp(z, h, (radius - r) / (s - r))
}

function network(rail: ContactMesh, color: Dye, start: number, end: number, radius: number, z: number, width: number) {
 rail.strip(start, end, radius, z, width, width * .52, color, 9)
}

function tower(ornament: ContactMesh, rail: ContactMesh, a: number, lift: number, index: number) {
 const r = 8880 + 130 * (index % 2), z = 1080 + lift
 const spire = curve(7, t => point(a + t * (.065 - .013 * (index % 2)), r + 1130 * t, z + Math.sin(t * 2.26) * 810))
 ornament.tube(spire, t => 211 * (1 - t) + 15, 5, brass)
 const back = curve(7, t => point(a + .037 + t * .040, r + 1260 * t, z + Math.sin(t * 2.46) * 640))
 ornament.tube(back, t => 172 * (1 - t) + 12, 4, truss)
 ornament.tube([spire[2], back[3], spire[5]], 42, 4, ivory)
 rail.tube(spire.map(([x, y, h]) => [x, y, h + 55]), t => 24 * (1 - t) + 11, 4, whiteGold)
 rail.tube(back.map(([x, y, h]) => [x, y, h + 42]), t => 19 * (1 - t) + 8, 4, teal)
 const a0 = a + .082, r0 = r + 1110, k = z + 585
 ornament.band(a0 - .049, a0 + .049, 6, [truss, brass, bronze, cool, ivory, brass], t => {
  const pinch = 320 * Math.pow(Math.abs(2 * t - 1), 2)
  return [[r0 - 480 + pinch, k], [r0 - 160, k + 180 - pinch * .4], [r0 + 250 - pinch, k + 35],
   [r0 + 205 - pinch, k - 165], [r0 - 120, k - 275 + pinch * .4], [r0 - 460 + pinch, k - 154]]
 })
 network(rail, gold, a0 - .032, a0 + .035, r0 + 38, k + 141, 41)
}

function gallery(shell: ContactMesh, ornament: ContactMesh, rail: ContactMesh, phase: ContactMesh, start: number, end: number, sector: number) {
 const span = end - start, a = (t: number) => start + t * span
 const deck = (radius: number, t: number) => roof(a(t), radius, start, span)
 for (const [radius, bandWidth, offset] of [[8180, 108, 160], [8535, 194, 144], [8850, 136, 158]]) {
  for (let tile = 0; tile < 8; tile++) {
   const t = .097 + tile * .102, extent = .05 + .024 * Math.sin(tile * 5 + sector)
   const finish = (tile + sector * 3) % 7 === 0 ? ivory : (tile + sector) % 3 === 0 ? brass : truss
   shell.band(a(t - extent / 2), a(t + extent / 2), 3, [finish, bronze, slate, cool], u => {
    const z = deck(radius, t + (u - .5) * extent) + offset
    return [[radius - bandWidth, z - 10], [radius + bandWidth - 40 * u, z + 18],
     [radius + bandWidth - 40 * u, z - 174], [radius - bandWidth, z - 182]]
   })
   if ((tile + sector) % 3 === 0) {
    const y = deck(radius, t) + offset + 66
    network(rail, tile % 3 === 0 ? teal : gold, a(t - extent * .36), a(t + extent * .30), radius - 25, y, 35)
   }
  }
 }
 const crown = a(.539), r = 8510, z = deck(r, .54)
 ornament.band(crown - .081, crown + .051, 10, [brass, truss, cool, bronze, slate, cool], u => {
  const h = Math.sin(Math.PI * u) * 335
  return [[r - 650, z + 112], [r - 490 - h * .38, z + 260 + h], [r - 310, z + 237 + h * .77],
   [r + 80, z + h * .44], [r - 410, z - 236], [r - 610, z - 194]]
 })
 for (let j = 0; j < 5; j++) {
  const angle = crown - .074 + .023 * j
  const height = z + 242 + Math.sin(Math.PI * (angle - crown + .081) / .132) * 335
  ornament.box(angle - .004, angle + .004, r - 640, r - 173, height - 250, height - 60, truss)
  rail.strip(angle, angle + .011, r - 525, height + 12, 35, 38, j === 0 ? whiteGold : gold, 1)
 }
 network(phase, teal, crown - .069, crown + .047, r - 804, z + 294, 41)

 // Recessed windows belong to the terraced face of each district. The
 // silvery lintels and glazing supply an inhabited scale during a flyby.
 for (let building = 0; building < 3; building++) {
  const u = .17 + building * .32, x = a(u), r = 9040 + 101 * Math.sin(building * 2.8 + sector)
  const top = deck(r, u) + 157 + 69 * (building % 2)
  const width = .036 + .012 * Math.sin(sector + building)
  ornament.band(x - width, x + width, 5, [bronze, brass, cool, slate, truss], t => {
   const step = 76 * Math.sin(Math.PI * t)
   return [[r - 73, top + 50 + step], [r + 117, top + 24 + step], [r + 196, top - 118],
    [r + 91, top - 292], [r - 71, top - 222]]
  })
  for (let deck = 0; deck < 3; deck++) {
   const r0 = r + .438 * (deck * 48 + 11) + 106, z0 = top + 19 - deck * 47
   for (let w = 0; w < 9; w++) {
    const theta = x - width * .81 + width * .18 * w
    if ((w + deck * 3 + building * 2 + sector) % 7 === 0) continue
    rail.strip(theta, theta + width * .11, r0 + 34 * Math.sin(Math.PI * w / 8), z0 + 59 * Math.sin(Math.PI * w / 8),
     12, 16, (w + sector) % 5 === 0 ? cyan : w % 3 === 0 ? teal : whiteGold, 1)
   }
  }
  const cap = top + 93
  ornament.box(x - width * .69, x + width * .65, r - 22, r + 115, cap - 43, cap, truss, 4)
  rail.strip(x - width * .62, x + width * .57, r + 51, cap + 31, 24, 21, teal, 6)
 }
}

export interface ChoirRing {
 group: T.Group
 buses: T.Mesh<T.BufferGeometry, T.MeshBasicMaterial>[]
 skirts: T.Mesh<T.BufferGeometry, T.MeshBasicMaterial>
}

// Flight and both sides of the optical fold can see the same station.
// Keep one set of immutable vertex buffers. Each view retains its own spin,
// response colours and translucent skirt opacity.
let shellTemplate: ChoirRing | undefined
export function buildChoirRing(): ChoirRing {
 const template = shellTemplate ??= createShell()
 const group = template.group.clone()
 const circuit = (source: ChoirRing['skirts']) => {
  const mesh = group.children[template.group.children.indexOf(source)] as ChoirRing['skirts']
  mesh.material = source.material.clone()
  return mesh
 }
 return {group, buses: template.buses.map(circuit), skirts: circuit(template.skirts)}
}

function createShell(): ChoirRing {
 const group = new T.Group()
 group.name = 'The Choir • inhabited rotating shell'
 const shell = new ContactMesh(), ornament = new ContactMesh(), back = new ContactMesh(), rail = new ContactMesh()
 const buses = Array.from({length: 6}, () => new ContactMesh())
 const skirts = new ContactMesh()
 for (let i = 0; i < districts; i++) {
  const middle = spacing * i + .067, span = spacing * (.77 + .025 * Math.sin(i * 2.173))
  const start = middle - span * .5, end = middle + span * .5, district = buses[i % buses.length]
  const lift = elevation(middle)
  shell.band(start, end, 16, i % 3 === 0 ? hullLight : hull, t => inhabitedShell(start + t * span, t))
  back.band(start - .014, end + .018, 13, [cool, truss, bronze, cool, slate, truss, cool, slate], t => {
   const z = -105 * Math.sin(turn * t + middle * 6), taper = 195 * Math.pow(Math.abs(2 * t - 1), 4)
   return [[7620 + taper, -94], [8050, -260], [9065, -290], [9540 - taper, -360],
    [9360 - taper, -767 + z], [8820, -1030 + z], [7960, -840 + z], [7600 + taper, -570 + z]]
  })
  gallery(shell, ornament, rail, district, start, end, i)
  for (const sign of [-1, 1]) {
   const z = sign * (296 + lift * .31)
   ornament.strip(start - .022, end + .023, 7260, z, 274, 200, bronze, 11)
   ornament.strip(start - .027, end + .031, 7155, z, 120, 110, cool, 11)
   ornament.strip(start - .012, end + .012, 7530, z + sign * 67, 166, 82, truss, 11)
   network(rail, gold, start - .018, end + .024, 7192, z + sign * 118, 49)
   network(rail, ember, start - .018, end + .024, 7299, z + sign * 122, 34)
   network(district, teal, start - .015, end + .017, 7370, z + sign * 137, 53)
   for (let j = 0; j < 13; j++) {
    const a = start + (j + .35) * span / 13
    ornament.box(a - .005, a + .007, 7297, 7725, z - 88, z + 88, j % 4 === 0 ? brass : truss)
    rail.strip(a, a + .0061, j % 4 === 0 ? 7410 : 7472, z + sign * 128, j % 4 === 0 ? 124 : 72, 30, j % 4 === 0 ? teal : whiteGold, 1)
   }
  }
  for (const r of [7630, 8010, 8585, 9120, 9500, 9800]) {
   const height = lift * .24 - 355 + 88 * Math.sin(r * .008)
   ornament.strip(end - .02, start + spacing + .028, r, height, r > 9600 ? 209 : 197, 200, r > 9600 ? truss : brass, 8)
   network(rail, r === 8010 || r === 9500 ? teal : gold, end + .002, start + spacing - .001, r, height + 140, 38)
  }
  for (let j = 0; j < 8; j++) {
   const a = start + .014 + (j + .6) * span / 9.2, z = lift * .58 + Math.sin(j * .76) * 114
   const tint = j % 3 === 0 ? bronze : truss
   ornament.band(a - .009, a + .01, 2, tint, () => [[9030, -480], [9330, z + 659], [9740, z + 412], [9830, 40], [9560, -690]])
   rail.strip(a, a + .011, 9742, z + 388, j % 3 === 0 ? 87 : 51, 40, j % 3 === 0 ? gold : cyan, 1)
  }
  ornament.band(start + .008, end - .009, 14, [brass, bronze, truss, cool], t => {
   const z = elevation(start + t * span) * .49
   return [[9685, 93 + z], [9905, 145 + z], [9950, -101 + z], [9692, -180 + z]]
  })
  network(rail, i % 3 === 0 ? whiteGold : ember, start + .014, end - .015, 9830, lift * .49 + 180, 39)
  if (i % 3 === 0) tower(ornament, rail, middle - .013, lift, i)
  if (i % 2 === 0) {
   const a = middle - .14, b = middle + .21
   for (const [r, z, color] of [[10080, -525, teal], [10255, -760, amberEdge]] as const) {
    ornament.strip(a, b, r, z, 49, 55, bronze, 17)
    network(district, color, a + .026, b - .026, r, z + 46, 37)
   }
   for (let j = 0; j < 12; j++) {
    const a = middle - .12 + j * .029
    district.box(a - .0025, a + .0025, 10270, 10322 + (j % 4) * 34, -760, -739, j % 4 === 0 ? gold : teal)
   }
  }
  for (const [r, z, w, hue] of [[7192, 474, 220, warmSheen], [7485, 447, 144, blueSheen]] as const) {
   glowArc(skirts, start + .012, end - .013, r, z + lift * .29, w, hue, 11)
  }
 }
 shell.mount(group, 'Radially terraced metal habitation cells', plated(0x436070, .10, .45, .49), 1530)
 back.mount(group, 'Keel and aft storage decks', plated(0x495663, .09, .43, .56), 1980)
 ornament.mount(group, 'Bronze galleries, meridian bridges and axial spurs', metal(0x63544c, .11, .38, .44))
 rail.mount(group, 'Occupied districts and lit service trenches', lights())
 return {
  group,
  buses: buses.map((bus, i) => bus.mount(group, `Answering district circuit ${i + 1}`, lights())),
  skirts: skirts.mount(group, 'Scatter along active concourses', veil()),
 }
}

const amberEdge = dye(0xfcb663, 2.15)
const warmSheen = dye(0xff690d, 1.15, .12)
const blueSheen = dye(0x3bdcfd, 1.25, .085)

export function glowArc(mesh: ContactMesh, a: number, b: number, r: number, z: number, width: number, center: Dye, steps: number) {
 const empty: Dye = [center[0], center[1], center[2], 0]
 const taper = (t: number): Dye => [center[0], center[1], center[2], center[3] * Math.min(1, t * 9, (1 - t) * 9)]
 for (let i = 0; i < steps; i++) {
  const p = T.MathUtils.lerp(a, b, i / steps), q = T.MathUtils.lerp(a, b, (i + 1) / steps)
  const inner: Point = point(p, r - width, z), outer: Point = point(p, r + width, z)
  const nextInner: Point = point(q, r - width, z), nextOuter: Point = point(q, r + width, z)
  const first = taper(i / steps), last = taper((i + 1) / steps)
  mesh.quad(inner, point(p, r, z), point(q, r, z), nextInner, empty, first, last, empty)
  mesh.quad(point(p, r, z), outer, nextOuter, point(q, r, z), first, empty, empty, last)
 }
}
