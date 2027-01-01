import * as T from 'three'
import {District, createMaterials, type Point} from './moonbase-model'
import {alloy, silver, ceramic, graphite, ochre} from './moonbase-architecture'

interface Rover {
 chassis: T.Group
 shoulder: T.Group
 elbow: T.Group
 wrist: T.Group
 start: [number, number]
 end: [number, number]
 delay: number
 steer: number
}

const vehicles = new WeakMap<T.Group, Rover[]>()
const dark = 0x232524
const blue = 0x305d6c
const steel = 0x828885
const deck = .28
const tau = Math.PI * 2
const walkerClearance = 1.91

function wheel(d: District, x: number, y: number, z: number, radius: number) {
 const point = (r: number, u: number, a: number): Point => [x + u, y + Math.cos(a) * r, z + Math.sin(a) * r]
 const profile = [[-.27, radius * .85], [-.23, radius], [.23, radius], [.27, radius * .85]]
 const count = 14
 for (let i = 0; i < count; i++) {
  const a = i / count * tau, b = (i + 1) / count * tau
  for (let f = 0; f < profile.length - 1; f++) {
   const [u, r] = profile[f], [v, s] = profile[f + 1]
   d.face('metal', i % 2 ? graphite : dark, [point(r, u, a), point(r, u, b), point(s, v, b), point(s, v, a)])
  }
  for (const sign of [-1, 1]) {
   const section = [point(radius * .85, sign * .27, a), point(radius * .85, sign * .27, b),
    point(radius * .49, sign * .286, b), point(radius * .49, sign * .286, a)]
   if (sign < 0) section.reverse()
   d.face('metal', dark, section)
  }
 }
 d.rod('metal', silver, [x - .32, y, z], [x + .32, y, z], radius * .78)
 d.rod('metal', graphite, [x - .38, y, z], [x + .38, y, z], radius * .37)
}

function articulatedSegment(d: District, length: number, lower: number, tip: number) {
 d.box('metal', silver, 0, length * .53, 0, lower, length * .86, lower * .82)
 d.box('metal', blue, 0, 0, 0, lower * 1.7, lower * 1.23, lower * 1.27)
 d.box('metal', blue, 0, length, 0, tip * 1.86, tip * 1.21, tip * 1.57)
 for (const side of [-1, 1]) {
  d.rod('metal', graphite, [side * lower * .5, length * .13, -lower * .29],
   [side * lower * .5, length * .74, -lower * .29], .12)
  d.rod('metal', ceramic, [side * lower * .54, length * .57, -lower * .29],
   [side * tip * .48, length * .91, -lower * .29], .072)
  d.rod('metal', steel, [side * lower * .52, .03, 0], [side * tip * .79, length - .026, 0], .087)
 }
}

function serviceVehicle(materials: ReturnType<typeof createMaterials>, index: number): Rover {
 const chassis = new T.Group()
 chassis.name = index ? 'Apron vehicle · mechanical inspection' : 'Apron vehicle · umbilical service'
 const lower = new District(chassis.name)
 lower.box('metal', graphite, 0, .66, 0, 1.71, .44, 3.46)
 lower.box('shell', index ? silver : ceramic, 0, 1.02, .06, 1.91, .55, 2.73)
 lower.box('metal', alloy, 0, 1.29, .045, 1.44, .24, 2.2)
 lower.box('metal', blue, 0, .92, 1.44, 1.82, .44, .27)
 lower.box('metal', blue, 0, .92, -1.42, 1.82, .44, .27)
 lower.box('metal', ochre, 0, 1.29, 1.41, 1.42, .16, .37)
 lower.box('glazing', 0x2d3e40, 0, 1.24, 1.55, .63, .34, .18)
 lower.box('metal', graphite, 0, .51, 1.73, 1.39, .21, .28)
 lower.box('metal', graphite, 0, .51, -1.76, 1.39, .21, .28)
 for (const side of [-1, 1]) {
  for (const z of [-1.32, 0, 1.32]) {
   lower.rod('metal', steel, [side * .33, .77, z], [side * 1.07, .52, z], .14)
   lower.rod('metal', ochre, [side * .47, .83, z + .19], [side * 1.07, .49, z], .076)
   wheel(lower, side * 1.19, .472, z, .47)
  }
  lower.box('white', ceramic, side * .56, .93, 1.61, .24, .24, .13)
  lower.box('red', ceramic, side * .58, .92, -1.59, .24, .12, .13)
  lower.box('metal', steel, side * .81, 1.47, -.6, .3, .61, .63)
  lower.rod('metal', ceramic, [side * .81, 1.77, -.63], [side * .81, 2.41, -.63], .052)
  lower.lamp('blue', side * .81, 2.43, -.63, .32)
 }
 lower.cylinder('metal', graphite, 0, -.49, 1.39, 1.54, .52, .52, 13)
 lower.cylinder('metal', silver, 0, -.49, 1.54, 1.71, .47, .39, 13)
 lower.appendTo(chassis, materials)
 const shoulder = new T.Group()
 shoulder.position.set(0, 1.7, -.49)
 chassis.add(shoulder)
 const shoulderParts = new District('Robotic service arm · shoulder')
 articulatedSegment(shoulderParts, 2.03, .32, .25)
 shoulderParts.appendTo(shoulder, materials)
 const elbow = new T.Group()
 elbow.position.y = 2.03
 shoulder.add(elbow)
 const elbowParts = new District('Robotic service arm · forearm')
 articulatedSegment(elbowParts, 1.73, .24, .18)
 elbowParts.appendTo(elbow, materials)
 const wrist = new T.Group()
 wrist.position.y = 1.73
 elbow.add(wrist)
 const tool = new District('Robotic service arm · inspection tooling')
 tool.box('metal', graphite, 0, .15, 0, .37, .44, .33)
 tool.box('blue', ceramic, 0, .32, .16, .21, .12, .065)
 for (const sign of [-1, 1]) {
  tool.rod('metal', ceramic, [sign * .14, .3, -.015], [sign * .27, .62, -.01], .073)
  tool.rod('metal', steel, [sign * .27, .62, -.01], [sign * .15, .81, .009], .068)
 }
 tool.appendTo(wrist, materials)
 return {
  chassis, shoulder, elbow, wrist, start: index ? [25.2, 6.3] : [-23.4, -5.8],
  end: index ? [11.4, 8.5] : [-12.5, -2.35], delay: index ? 1.35 : .65, steer: index ? -.15 : .15,
 }
}

export function addGroundTraffic(group: T.Group, materials: ReturnType<typeof createMaterials>) {
 const traffic = [serviceVehicle(materials, 0), serviceVehicle(materials, 1)]
 for (const rover of traffic) group.add(rover.chassis)
 vehicles.set(group, traffic)
 updateGroundTraffic(group, 0, -1)
}

const ease = (value: number) => {
 const t = Math.max(0, Math.min(1, value))
 return t * t * (3 - 2 * t)
}

export function updateGroundTraffic(group: T.Group, clock: number, landedFor: number,wide=false) {
 const traffic = vehicles.get(group)
 if (!traffic) return
 for (const rover of traffic) {
  rover.chassis.visible=!wide
  const localTime = landedFor - rover.delay
  const deploy = ease((localTime + 1.95) / 2.8)
  const move = ease(localTime / 7.5)
  const active = ease((localTime - 6.1) / 2.7)
  const x = T.MathUtils.lerp(rover.start[0], rover.end[0], move)
  const z = T.MathUtils.lerp(rover.start[1], rover.end[1], move)
  rover.chassis.position.set(x, deck, z)
  rover.chassis.rotation.y = Math.atan2(-x, -z) + rover.steer
  rover.shoulder.rotation.set(.29 + .41 * deploy + .16 * Math.sin(clock * .83 + rover.delay) * active, 0, rover.steer * .41)
  rover.elbow.rotation.x = 1.1 + .23 * deploy + .2 * Math.sin(clock * 1.11 + rover.delay) * active
  rover.wrist.rotation.x = -.35 + .52 * active + .13 * Math.cos(clock * 1.4) * active
 }
}

export function trafficBlocks(group: T.Group, x: number, z: number) {
 return vehicles.get(group)?.some(({chassis}) => Math.hypot(x - chassis.position.x, z - chassis.position.z) < walkerClearance) ?? false
}

export function resolveTraffic(group: T.Group, p: T.Vector3, radius: number) {
 const traffic = vehicles.get(group)
 if (!traffic) return
 for (const {chassis} of traffic) {
  const {x,z} = chassis.position
  const dx = p.x - x, dz = p.z - z
  const dist = Math.hypot(dx,dz), limit = radius + walkerClearance
  if (dist >= limit) continue
  if (dist < .001) p.x = x + limit
  else {
   p.x = x + dx * limit / dist
   p.z = z + dz * limit / dist
  }
 }
}
