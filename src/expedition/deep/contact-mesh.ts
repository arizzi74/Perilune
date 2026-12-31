import * as T from 'three'

export type Point = readonly [number, number, number]
export type Dye = readonly [number, number, number, number]
export type Profile = readonly [radius: number, height: number]

export const turn = 2 * Math.PI
export const white: Dye = [1, 1, 1, 1]
export const point = (angle: number, radius: number, height = 0): Point => [
 Math.cos(angle) * radius, Math.sin(angle) * radius, height,
]

export function dye(hex: number, brightness = 1, opacity = 1): Dye {
 const color = new T.Color(hex).multiplyScalar(brightness)
 return [color.r, color.g, color.b, opacity]
}

export function mixDye(a: Dye, b: Dye, t: number): Dye {
 return [T.MathUtils.lerp(a[0], b[0], t), T.MathUtils.lerp(a[1], b[1], t), T.MathUtils.lerp(a[2], b[2], t), T.MathUtils.lerp(a[3], b[3], t)]
}

export class ContactMesh {
 private positions: number[] = []
 private colors: number[] = []

 triangle(a: Point, b: Point, c: Point, ca = white, cb = ca, cc = ca) {
  this.positions.push(...a, ...b, ...c)
  this.colors.push(...ca, ...cb, ...cc)
 }

 quad(a: Point, b: Point, c: Point, d: Point, ca = white, cb = ca, cc = ca, cd = ca) {
  this.triangle(a, b, d, ca, cb, cd)
  this.triangle(b, c, d, cb, cc, cd)
 }

 // Walk a clockwise section in the local radius/height plane. Districts
 // use a different section at each end, so the shell has real bevels and gaps.
 band(start: number, end: number, count: number, tint: Dye | readonly Dye[], section: (t: number) => readonly Profile[], cap = true) {
  const shades = typeof tint[0] === 'number' ? undefined : tint as readonly Dye[]
  const color = (face: number) => shades ? shades[face % shades.length] : tint as Dye
  const ring = (t: number) => section(t).map(([r, z]) => point(T.MathUtils.lerp(start, end, t), r, z))
  const first = ring(0)
  let previous = first
  for (let i = 1; i <= count; i++) {
   const next = ring(i / count)
   for (let j = 0; j < next.length; j++) {
    const k = (j + 1) % next.length
    this.quad(previous[j], previous[k], next[k], next[j], color(j))
   }
   previous = next
  }
  if (cap) for (let i = 1; i < first.length - 1; i++) {
   this.triangle(first[0], first[i + 1], first[i], color(i))
   this.triangle(previous[0], previous[i], previous[i + 1], color(i))
  }
 }

 box(a: number, b: number, inner: number, outer: number, lower: number, upper: number, tint = white, steps = 1) {
  this.band(a, b, steps, tint, () => [[inner, upper], [outer, upper], [outer, lower], [inner, lower]])
 }

 strip(a: number, b: number, r: number, z: number, width: number, height: number, tint = white, steps = 8) {
  this.box(a, b, r - width / 2, r + width / 2, z - height / 2, z + height / 2, tint, steps)
 }

 tube(path: readonly Point[], radius: number | ((t: number) => number), sides: number, tint = white) {
  const axis = new T.Vector3(), tangent = new T.Vector3(), normal = new T.Vector3(0, 0, 1)
  let previous: Point[] = []
  for (let step = 0; step < path.length; step++) {
   tangent.fromArray(path[Math.min(path.length - 1, step + 1)])
   axis.fromArray(path[Math.max(0, step - 1)]).sub(tangent).normalize()
   normal.addScaledVector(axis, -normal.dot(axis))
   if (normal.lengthSq() < 1e-5) normal.set(1, 0, 0).addScaledVector(axis, -axis.x)
   normal.normalize()
   tangent.crossVectors(normal, axis)
   const r = typeof radius === 'number' ? radius : radius(step / (path.length - 1))
   const [x, y, z] = path[step]
   const ring: Point[] = []
   for (let i = 0; i < sides; i++) {
    const angle = turn * i / sides, p = Math.cos(angle) * r, q = Math.sin(angle) * r
    ring.push([x + normal.x * p + tangent.x * q, y + normal.y * p + tangent.y * q, z + normal.z * p + tangent.z * q])
   }
   if (step === 0) {
    for (let i = 1; i < sides - 1; i++) this.triangle(ring[0], ring[i + 1], ring[i], tint)
   } else {
    for (let i = 0; i < sides; i++) {
     const next = (i + 1) % sides
     this.quad(previous[i], previous[next], ring[next], ring[i], tint)
    }
   }
   if (step === path.length - 1) {
    for (let i = 1; i < sides - 1; i++) this.triangle(ring[0], ring[i], ring[i + 1], tint)
   }
   previous = ring
  }
 }

 get empty() {return this.positions.length === 0}

 geometry(tileSize?: number) {
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.Float32BufferAttribute(this.positions, 3))
  geometry.setAttribute('color', new T.Float32BufferAttribute(this.colors, 4))
  geometry.computeVertexNormals()
  if (tileSize) {
   const uv = new Float32Array(this.positions.length * 2 / 3), normals = geometry.getAttribute('normal')
   for (let i = 0; i < normals.count; i += 3) {
    const x = Math.abs(normals.getX(i)), y = Math.abs(normals.getY(i)), z = Math.abs(normals.getZ(i))
    const u = x > y && x > z ? 1 : 0, v = z >= Math.max(x, y) ? 1 : 2
    for (let j = i; j < i + 3; j++) {
     uv[j * 2] = this.positions[j * 3 + u] / tileSize
     uv[j * 2 + 1] = this.positions[j * 3 + v] / tileSize
    }
   }
   geometry.setAttribute('uv', new T.BufferAttribute(uv, 2))
  }
  geometry.computeBoundingSphere()
  return geometry
 }

 mount<Material extends T.Material>(parent: T.Group, name: string, material: Material, tileSize?: number) {
  const mesh = new T.Mesh(this.geometry(tileSize), material)
  mesh.name = name
  parent.add(mesh)
  return mesh
 }
}

export function metal(emissive: number, emission: number, metalness: number, roughness: number) {
 return new T.MeshStandardMaterial({vertexColors: true, emissive, emissiveIntensity: emission, metalness, roughness})
}

let finish: {map: T.DataTexture; normalMap: T.DataTexture} | undefined

function rolledMetal() {
 const side = 256, rgb = new Uint8Array(side * side * 4), normal = new Uint8Array(rgb.length)
 const height = new Float32Array(side * side)
 const index = (x: number, y: number) => ((y + side) % side) * side + (x + side) % side
 let state = 51955871
 const random = () => {
  state = (Math.imul(state, 1664525) + 1013904223) | 0
  return (state >>> 0) / 4294967296
 }
 for (let y = 0; y < side; y++) for (let x = 0; x < side; x++) {
  const row = y >> 5, column = (x + side + row * 29) % 64, localY = y % 32
  const seam = Math.min(column, 63 - column, localY, 31 - localY)
  const socket = Math.hypot(Math.min(Math.abs(column - 5), Math.abs(column - 58)), Math.min(Math.abs(localY - 5), Math.abs(localY - 26)))
  const dent = Math.max(0, 1 - socket / 2.45), groove = Math.max(0, 1 - seam / 4)
  const brush = .34 * Math.sin(y * .94 + .24 * Math.sin(x * .079)) + .66 * random()
  const panel = Math.cos((row * 3 + ((x + row * 29) >> 6)) * 2.29)
  const p = index(x, y), i = p * 4
  const finish = 227 - 54 * groove + 8 * brush + 14 * panel - 32 * dent
  rgb[i] = finish + 1; rgb[i + 1] = finish - 2; rgb[i + 2] = finish - 4; rgb[i + 3] = 255
  height[p] = -1.35 * groove - 1.17 * dent + .17 * brush
 }
 const normalDirection = new T.Vector3()
 for (let y = 0; y < side; y++) for (let x = 0; x < side; x++) {
  const dx = (height[index(x - 1, y)] - height[index(x + 1, y)]) * .64
  const dy = (height[index(x, y - 1)] - height[index(x, y + 1)]) * .64
  const i = index(x, y) * 4, n = normalDirection.set(dx, dy, 1).normalize()
  normal[i] = (n.x + 1) * 127.5; normal[i + 1] = (n.y + 1) * 127.5
  normal[i + 2] = (n.z + 1) * 127.5; normal[i + 3] = 255
 }
 const map = new T.DataTexture(rgb, side, side)
 const normalMap = new T.DataTexture(normal, side, side)
 for (const texture of [map, normalMap]) {
  texture.wrapS = texture.wrapT = T.RepeatWrapping
  texture.magFilter = T.LinearFilter
  texture.minFilter = T.LinearMipmapLinearFilter
  texture.generateMipmaps = true
  texture.needsUpdate = true
 }
 return {map, normalMap}
}

export function plated(emissive: number, emission: number, metalness: number, roughness: number) {
 finish ??= rolledMetal()
 const material = metal(emissive, emission, metalness, roughness)
 return Object.assign(material, finish, {normalScale: new T.Vector2(.47, .47)})
}

export function lights() {
 return new T.MeshBasicMaterial({vertexColors: true, fog: false})
}

export function veil(additive = true) {
 return new T.MeshBasicMaterial({
  vertexColors: true, transparent: true, depthWrite: false, side: T.DoubleSide, forceSinglePass: true,
  blending: additive ? T.AdditiveBlending : T.NormalBlending, fog: false,
 })
}

export function curve(steps: number, position: (t: number) => Point) {
 return Array.from({length: steps + 1}, (_, i) => position(i / steps))
}
