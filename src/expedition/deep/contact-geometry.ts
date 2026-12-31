export type ContactVector = readonly [x: number, y: number, z: number]

export const contactRadius = 10450
export const contactClearance = 250
export const contactApertureRadius = 7000
export const contactCantorRadius = 1540
export const contactGateHalfDepth = 2300
export const contactCantorHalfDepth = 1720
export const contactMinimumNear = 2.4
export const contactFar = 115000

function unit([x, y, z]: ContactVector): ContactVector {
 const length = Math.hypot(x, y, z)
 return [x / length, y / length, z / length]
}

function dot([ax, ay, az]: ContactVector, [bx, by, bz]: ContactVector) {
 return ax * bx + ay * by + az * bz
}

export const contactAxis = unit([.32, .39, .865])
export const contactRight = unit([contactAxis[2], 0, -contactAxis[0]])
export const contactUp: ContactVector = [
 contactAxis[1] * contactRight[2],
 contactAxis[2] * contactRight[0] - contactAxis[0] * contactRight[2],
 -contactAxis[1] * contactRight[0],
]
export const contactKey = unit([-.68, .47, .67])
export const contactInitialOffset: ContactVector = [1500, 1050, -23500]

// Coordinates are offsets from the Choir's center, with positive Z on the visitor side.
export function contactWorldPoint([x, y, z]: ContactVector): ContactVector {
 return [
  x * contactRight[0] + y * contactUp[0] + z * contactAxis[0],
  x * contactRight[1] + y * contactUp[1] + z * contactAxis[1],
  x * contactRight[2] + y * contactUp[2] + z * contactAxis[2],
 ]
}

export function contactLocalPoint(point: ContactVector): ContactVector {
 return [dot(point, contactRight), dot(point, contactUp), dot(point, contactAxis)]
}

export const contactArrivals = {
 outskirts: {
  position: contactLocalPoint([-contactInitialOffset[0], -contactInitialOffset[1], -contactInitialOffset[2]]),
  lookAt: [0, 0, 0],
 },
 gate: {position: [3800, 0, 5700], lookAt: [3800, 0, 0]},
 resonator: {position: [-2050, -630, 4050], lookAt: [0, 0, 0]},
} as const satisfies Record<string, {position: ContactVector; lookAt: ContactVector}>

export const contactTransit: ContactVector = [3800, 0, -3200]

export function inContactAperture([x, y]: ContactVector, clearance = contactClearance) {
 const radius = Math.hypot(x, y)
 return radius > contactCantorRadius + clearance && radius < contactApertureRadius - clearance
}

export function contactObstruction([x, y, z]: ContactVector, clearance = contactClearance) {
 const radius = Math.hypot(x, y), depth = Math.abs(z)
 return depth < contactCantorHalfDepth + clearance && radius < contactCantorRadius + clearance ||
  depth < contactGateHalfDepth + clearance && radius > contactApertureRadius - clearance && radius < contactRadius + clearance
}
