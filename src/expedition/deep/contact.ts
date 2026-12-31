import * as T from 'three'
import {contactAxis, contactFar, contactInitialOffset, contactRadius, contactRight, contactUp} from './contact-geometry'
import {ChoirFleet} from './contact-fleet'
import {buildChoirRing} from './contact-ring'
import {ChoirSignal} from './contact-signal'

export * from './contact-geometry'

export interface ContactSample {
 /** Gate center in ship-relative world coordinates, in meters. */
 offset: T.Vector3
 /** Continuous local simulation time, in seconds. */
 time: number
 /** Progress through the reply and passage opening. */
 phase: number
 /** Momentary extra illumination from the visitor's transmission. */
 signal: number
 distance: number
 mobile: boolean
}

export class ContactScene {
 readonly group = new T.Group()
 readonly radius = contactRadius
 readonly axis = new T.Vector3(...contactAxis)
 readonly initialOffset = new T.Vector3(...contactInitialOffset)
 private readonly ring = buildChoirRing()
 private readonly response = new ChoirSignal()
 private readonly fleet = new ChoirFleet()

 constructor() {
  this.group.name = 'The Choir'
  this.group.visible = false
  this.group.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(
   new T.Vector3(...contactRight), new T.Vector3(...contactUp), this.axis,
  ))
  this.group.add(this.ring.group, this.response.group, this.fleet.group)
 }

 update(sample: ContactSample) {
  const {offset, time, distance, mobile} = sample
  this.group.visible = Number.isFinite(distance) && distance < contactFar
  if (!this.group.visible) return
  this.group.position.copy(offset)
  const phase = T.MathUtils.clamp(sample.phase, 0, 1)
  const signal = T.MathUtils.clamp(sample.signal, 0, 1)
  const {group, buses, skirts} = this.ring
  group.rotation.z = .121 + time * .0049
  for (let i = 0; i < buses.length; i++) {
   const from = .065 + i * .063
   const progress = T.MathUtils.smoothstep(phase, from, from + .22)
   const pulse = .81 + .19 * Math.cos(time * 1.65 - i * .91)
   buses[i].visible = progress > .004 || signal > .025
   buses[i].material.color.setScalar(progress * (.72 + .60 * pulse) + signal * .63)
  }
  skirts.material.opacity = .68 + phase * .26 + signal * .43
  skirts.visible = !mobile || distance < 11500
  this.response.update(time, phase, signal, distance, mobile)
  this.fleet.update(time, phase, signal, mobile, group.rotation.z)
 }
}
