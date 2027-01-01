import * as T from 'three'

export type Point = [x: number, y: number, z: number]
export type Footprint = [x: number, z: number][]

const grainSize = 128
const tau = Math.PI * 2
const white = 0xffffff

export function seeded(seed: number) {
 let state = seed
 return () => {
  state = (Math.imul(state, 1664525) + 1013904223) >>> 0
  return state / 4294967296
 }
}

function grainTexture() {
 const rng = seeded(48732)
 const pixels = new Uint8Array(grainSize * grainSize * 4)
 for (let z = 0; z < grainSize; z++) {
  for (let x = 0; x < grainSize; x++) {
   const n = Math.sin(tau * (x * 3 + z) / grainSize) * Math.sin(tau * (3 * z - x) / grainSize)
   const scored = ((x + 2 * z) % 64 === 0 || (x + 2 * z) % 83 === 0) && rng() > .38
   const light = Math.min(255, 227 + n * 9 + rng() * 22 - (scored ? rng() * 25 : 0))
   const i = (z * grainSize + x) * 4
   pixels[i] = pixels[i + 1] = pixels[i + 2] = light
   pixels[i + 3] = 255
  }
 }
 const texture = new T.DataTexture(pixels, grainSize, grainSize)
 texture.colorSpace = T.SRGBColorSpace
 texture.wrapS = texture.wrapT = T.RepeatWrapping
 texture.magFilter = T.LinearFilter
 texture.minFilter = T.LinearMipmapLinearFilter
 texture.generateMipmaps = true
 texture.anisotropy = 4
 texture.needsUpdate = true
 return texture
}

export function createMaterials() {
 const grain = grainTexture()
 const finish = (roughness: number, metalness: number, map: T.Texture | null = null) =>
  new T.MeshStandardMaterial({roughness, metalness, map, vertexColors: true})
 const luminaire = (color: number, intensity: number) => new T.MeshStandardMaterial({
  color, emissive: color, emissiveIntensity: intensity, roughness: .48, metalness: .08,
 })
 return {
  deck: finish(.93, .08, grain), shell: finish(.82, .15, grain), metal: finish(.62, .28, grain),
  glazing: finish(.21, .29), photovoltaic: finish(.42, .2), paint: finish(.86, .02),
  amber: luminaire(0xff9a32, 3.2), white: luminaire(0xe6f7ff, 2.5),
  red: luminaire(0xff301d, 2.5), blue: luminaire(0x64d4ff, 1.8), window: luminaire(0xffc776, .85),
 }
}

export type Finish = keyof ReturnType<typeof createMaterials>

class Faces {
 readonly positions: number[] = []
 readonly normals: number[] = []
 readonly uvs: number[] = []
 readonly colors: number[] = []
 readonly indices: number[] = []
 private readonly tint = new T.Color()
 private readonly edge = new T.Vector3()
 private readonly normal = new T.Vector3()

 face(points: Point[], color: number) {
  const [a, b, c] = points
  this.edge.set(b[0] - a[0], b[1] - a[1], b[2] - a[2])
  const normal = this.normal.set(c[0] - a[0], c[1] - a[1], c[2] - a[2])
   .crossVectors(this.edge, this.normal).normalize()
  const offset = this.positions.length / 3
  const shade = this.tint.set(color)
  const uvFloor = Math.abs(normal.y) > .6
  const uvWallX = Math.abs(normal.x) > .6
  for (const [x, y, z] of points) {
   this.positions.push(x, y, z)
   this.normals.push(normal.x, normal.y, normal.z)
   this.uvs.push((uvWallX ? z : x) * .17, (uvFloor ? z : y) * .17)
   this.colors.push(shade.r, shade.g, shade.b)
  }
  for (let i = 1; i < points.length - 1; i++) this.indices.push(offset, offset + i, offset + i + 1)
 }

 mesh(material: T.Material, name: string, casts: boolean) {
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.Float32BufferAttribute(this.positions, 3))
  geometry.setAttribute('normal', new T.Float32BufferAttribute(this.normals, 3))
  geometry.setAttribute('uv', new T.Float32BufferAttribute(this.uvs, 2))
  geometry.setAttribute('color', new T.Float32BufferAttribute(this.colors, 3))
  geometry.setIndex(this.indices)
  geometry.computeBoundingSphere()
  const mesh = new T.Mesh(geometry, material)
  mesh.name = name
  mesh.castShadow = casts
  mesh.receiveShadow = true
  return mesh
 }
}

export class District {
 private readonly faces = new Map<Finish, Faces>()

 constructor(readonly name: string) {}

 face(finish: Finish, color: number, points: Point[]) {
  let faces = this.faces.get(finish)
  if (!faces) this.faces.set(finish, faces = new Faces())
  faces.face(points, color)
 }

 prism(finish: Finish, color: number, footprint: Footprint, bottom: number, top: number, cover = true) {
  const floor = footprint.map(([x, z]): Point => [x, bottom, z])
  const roof = footprint.map(([x, z]): Point => [x, top, z])
  if (cover) this.face(finish, color, roof)
  for (let i = 0; i < footprint.length; i++) {
   const j = (i + 1) % footprint.length
   this.face(finish, color, [floor[i], floor[j], roof[j], roof[i]])
  }
 }

 box(finish: Finish, color: number, x: number, y: number, z: number, width: number, height: number, depth: number, yaw = 0) {
  const w = width / 2, d = depth / 2
  const c = Math.cos(yaw), s = Math.sin(yaw)
  const outline: Footprint = [[-w, -d], [-w, d], [w, d], [w, -d]]
  this.prism(finish, color, outline.map(([u, v]) => [x + u * c - v * s, z + u * s + v * c]), y - height / 2, y + height / 2)
  this.face(finish, color, outline.reverse().map(([u, v]) => [x + u * c - v * s, y - height / 2, z + u * s + v * c]))
 }

 slab(finish: Finish, color: number, x: number, y: number, z: number, width: number, depth: number, yaw = 0) {
  const w = width / 2, d = depth / 2
  const c = Math.cos(yaw), s = Math.sin(yaw)
  const outline: Footprint = [[-w, -d], [-w, d], [w, d], [w, -d]]
  this.face(finish, color, outline.map(([u, v]) => [x + u * c - v * s, y, z + u * s + v * c]))
 }

 rod(finish: Finish, color: number, a: Point, b: Point, width: number, depth = width) {
  const d = new T.Vector3().fromArray(b).sub(new T.Vector3().fromArray(a)).normalize()
  const u = new T.Vector3().crossVectors(d, new T.Vector3(0, 1, 0))
  if (u.lengthSq() < 1e-8) u.set(1, 0, 0)
  u.normalize().multiplyScalar(width * .5)
  const v = new T.Vector3().crossVectors(d, u).normalize().multiplyScalar(depth * .5)
  const section = (p: Point) => [[1, 1], [-1, 1], [-1, -1], [1, -1]].map(([i, j]): Point => [
   p[0] + i * u.x + j * v.x, p[1] + i * u.y + j * v.y, p[2] + i * u.z + j * v.z,
  ])
  const start = section(a), end = section(b)
  this.face(finish, color, [...start].reverse())
  this.face(finish, color, end)
  for (let i = 0; i < 4; i++) {
   const j = (i + 1) % 4
   this.face(finish, color, [start[i], start[j], end[j], end[i]])
  }
 }

 cylinder(finish: Finish, color: number, x: number, z: number, low: number, high: number,
  radius: number, topRadius = radius, sides = 16, yaw = 0) {
  this.revolve(finish, color, x, z, [[radius, low], [topRadius, high]], sides, yaw)
  if (topRadius > 0) {
   const top: Point[] = []
   for (let i = sides - 1; i >= 0; i--) top.push(radial(x, z, topRadius, high, yaw + i * tau / sides))
   this.face(finish, color, top)
  }
 }

 revolve(finish: Finish, color: number, x: number, z: number, profile: [radius: number, y: number][], sides = 32, yaw = 0) {
  for (let j = 0; j < profile.length - 1; j++) {
   const [r0, y0] = profile[j], [r1, y1] = profile[j + 1]
   if (r0 === r1 && y0 === y1) continue
   for (let i = 0; i < sides; i++) {
    const a = yaw + i * tau / sides, b = yaw + (i + 1) * tau / sides
    const points = [radial(x, z, r0, y0, a), radial(x, z, r1, y1, a), radial(x, z, r1, y1, b), radial(x, z, r0, y0, b)]
    if (r1 === 0) points.splice(2, 1)
    this.face(finish, color, points)
   }
  }
 }

 ring(finish: Finish, color: number, x: number, z: number, outer: number, inner: number, y: number,
  start = 0, end = tau, height = 0) {
  const segments = Math.max(1, Math.ceil((end - start) * Math.max(14, outer * .125)))
  for (let i = 0; i < segments; i++) {
   const a = start + (end - start) * i / segments, b = start + (end - start) * (i + 1) / segments
   const outerA = radial(x, z, outer, y, a), outerB = radial(x, z, outer, y, b)
   const innerA = radial(x, z, inner, y, a), innerB = radial(x, z, inner, y, b)
   this.face(finish, color, [outerA, innerA, innerB, outerB])
   if (height > 0) {
    this.face(finish, color, [radial(x, z, outer, y - height, a), outerA, outerB, radial(x, z, outer, y - height, b)])
    this.face(finish, color, [radial(x, z, inner, y - height, b), innerB, innerA, radial(x, z, inner, y - height, a)])
   }
  }
  if (height > 0 && end - start < tau - .0001) {
   const lower = y - height
   this.face(finish, color, [radial(x, z, inner, lower, start), radial(x, z, inner, y, start),
    radial(x, z, outer, y, start), radial(x, z, outer, lower, start)])
   this.face(finish, color, [radial(x, z, outer, lower, end), radial(x, z, outer, y, end),
    radial(x, z, inner, y, end), radial(x, z, inner, lower, end)])
  }
 }

 lamp(finish: 'amber' | 'red' | 'white' | 'blue' | 'window', x: number, y: number, z: number, scale = 1, yaw = 0) {
  this.box('metal', 0x36393b, x, y, z, .65 * scale, .26 * scale, .39 * scale, yaw)
  this.box(finish, white, x, y + .14 * scale, z, .48 * scale, .18 * scale, .26 * scale, yaw)
 }

 appendTo(group: T.Group, materials: ReturnType<typeof createMaterials>) {
  for (const [finish, faces] of this.faces) {
   const casts = finish === 'shell' || finish === 'metal' || finish === 'photovoltaic'
   group.add(faces.mesh(materials[finish], `${this.name} · ${finish}`, casts))
  }
 }
}

export function radial(x: number, z: number, radius: number, y: number, angle: number): Point {
 return [x + Math.cos(angle) * radius, y, z + Math.sin(angle) * radius]
}

export function at(x: number, z: number, yaw: number) {
 const c = Math.cos(yaw), s = Math.sin(yaw)
 return (u: number, y: number, v: number): Point => [x + u * c - v * s, y, z + u * s + v * c]
}

const glyphs: Record<string, string[]> = {
 '0': ['111', '101', '101', '101', '111'], '1': ['010', '110', '010', '010', '111'],
 '2': ['111', '001', '111', '100', '111'], '3': ['111', '001', '111', '001', '111'],
 '4': ['101', '101', '111', '001', '001'], '5': ['111', '100', '111', '001', '111'],
 '6': ['111', '100', '111', '101', '111'], '7': ['111', '001', '010', '010', '010'],
 '8': ['111', '101', '111', '101', '111'], '9': ['111', '101', '111', '001', '111'],
 A: ['010', '101', '111', '101', '101'], B: ['110', '101', '110', '101', '110'],
 C: ['111', '100', '100', '100', '111'], D: ['110', '101', '101', '101', '110'],
 E: ['111', '100', '110', '100', '111'], F: ['111', '100', '110', '100', '100'],
 G: ['111', '100', '101', '101', '111'], H: ['101', '101', '111', '101', '101'],
 I: ['111', '010', '010', '010', '111'], J: ['011', '001', '001', '101', '111'],
 K: ['101', '101', '110', '101', '101'], L: ['100', '100', '100', '100', '111'],
 M: ['101', '111', '111', '101', '101'], N: ['101', '111', '111', '111', '101'],
 O: ['111', '101', '101', '101', '111'], P: ['111', '101', '111', '100', '100'],
 R: ['110', '101', '110', '101', '101'], S: ['111', '100', '111', '001', '111'],
 T: ['111', '010', '010', '010', '010'], U: ['101', '101', '101', '101', '111'],
 V: ['101', '101', '101', '101', '010'], X: ['101', '101', '010', '101', '101'], '-': ['000', '000', '111', '000', '000'],
}

export function stencil(d: District, text: string, x: number, y: number, z: number, height: number, yaw: number,
 color = 0xcac9b6, wall = false, finish:Finish='paint') {
 const local = at(x, z, yaw)
 const size = height / 5
 for (let c = 0; c < text.length; c++) {
  const glyph = glyphs[text[c]]
  if (!glyph) continue
  for (let r = 0; r < 5; r++) {
   for (let j = 0; j < glyph[r].length; j++) {
    if (glyph[r][j] !== '1') continue
    const u = (4 * c + j - (4 * text.length - 2) / 2) * size
    const v = (r - 2) * size
    const pad = size * .5
    if (wall) {
     d.face(finish, color, [local(u - pad, y - v - pad, 0), local(u + pad, y - v - pad, 0),
      local(u + pad, y - v + pad, 0), local(u - pad, y - v + pad, 0)])
    } else {
     const [a, b, e] = local(u, y, v)
     d.slab('paint', color, a, b, e, size, size, yaw)
    }
   }
  }
 }
}
