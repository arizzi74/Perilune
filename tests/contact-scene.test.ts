import assert from 'node:assert/strict'
import {test} from 'node:test'
import * as T from 'three'
import {
 contactArrivals, contactAxis, contactFar, contactInitialOffset, contactLocalPoint, contactObstruction,
 contactTransit, contactWorldPoint, inContactAperture,
} from '../src/expedition/deep/contact-geometry'
import {ContactScene} from '../src/expedition/deep/contact'
import {drawList} from '../src/webgpu/visible'

function near(a: readonly number[], b: readonly number[]) {
 assert.equal(a.length, b.length)
 for (let i = 0; i < a.length; i++) assert.ok(Math.abs(a[i] - b[i]) < 1e-8, `${a[i]} differs from ${b[i]}`)
}

test('the Choir uses the same right-handed metric frame for flight and rendering', () => {
 near(contactWorldPoint([0, 0, 1]), contactAxis)
 near(contactLocalPoint(contactWorldPoint([5000, -700, 1600])), [5000, -700, 1600])
 near(contactWorldPoint(contactArrivals.outskirts.position), contactInitialOffset.map(value => -value))
 const x = new T.Vector3(...contactWorldPoint([1, 0, 0]))
 const y = new T.Vector3(...contactWorldPoint([0, 1, 0]))
 near(x.cross(y).toArray(), contactAxis)
})

test('the entry points and the full passage have clearance from the shell and Cantor', () => {
 for (const {position} of Object.values(contactArrivals)) assert.equal(contactObstruction(position), false)
 const {position, lookAt} = contactArrivals.gate
 near(position.slice(0, 2), contactTransit.slice(0, 2))
 near(lookAt.slice(0, 2), contactTransit.slice(0, 2))
 const [x, y, z] = contactTransit
 for (let at = position[2]; at >= z; at -= 25) {
  assert.ok(inContactAperture([x, y, at]))
  assert.equal(contactObstruction([x, y, at]), false)
 }
 assert.ok(contactObstruction([1200, 0, 180]))
 assert.ok(contactObstruction([8490, 0, 800]))
 assert.ok(contactObstruction([7200, 0, -700]))
 assert.equal(inContactAperture([1200, 0, 0]), false)
 assert.equal(inContactAperture([8490, 0, 0]), false)
})

test('the Choir shows an illuminated idle shell and reveals the passage as its ships dock', () => {
 const contact = new ContactScene(), scene = new T.Scene()
 scene.add(contact.group)
 const offset = new T.Vector3(...contactInitialOffset), distance = offset.length()
 const camera = new T.PerspectiveCamera(54, 16 / 9, 2.4, 230000)
 camera.lookAt(offset)
 camera.updateMatrixWorld()
 const read = () => {
  scene.updateMatrixWorld()
  return drawList(scene, camera, false)
 }
 const mesh = contact.group.getObjectByName('Folio • stained membrane sailing packets') as T.InstancedMesh
 const before = new T.Matrix4(), after = new T.Matrix4()
 const sample = {offset, time: 0, phase: 0, signal: 0, distance, mobile: false}
 contact.update(sample)
 const idle = read()
 mesh.getMatrixAt(0, before)
 assert.equal(contact.group.position.equals(offset), true)
 assert.ok(idle.some(({object}) => object.name === 'Occupied districts and lit service trenches'))
 assert.ok(!idle.some(({object}) => object.name === 'Passage guide marks'))
 contact.update({...sample, time: 16, phase: 1})
 const active = read()
 mesh.getMatrixAt(0, after)
 assert.ok(!before.equals(after))
 const ring = contact.group.getObjectByName('The Choir • inhabited rotating shell')!
 // Docked positions must stay fixed in the station's frame even when
 // rotation lives on a common fleet parent instead of each instance.
 const berth = (i: number) => {
  mesh.getMatrixAt(i, after)
  return ring.worldToLocal(mesh.localToWorld(new T.Vector3().setFromMatrixPosition(after)))
 }
 const angle = ring.rotation.z, docked = Array.from({length: 7}, (_, i) => berth(i))
 contact.update({...sample, time: 76, phase: 1})
 assert.ok(Math.abs((ring.rotation.z - angle) - 60 * .0049) < 1e-8)
 docked.forEach((point, i) => assert.ok(point.distanceTo(berth(i)) < .002))
 assert.ok(active.some(({object}) => object.name === 'Passage guide marks'))
 assert.ok(active.length > idle.length && active.length <= 60)
 for (const {object, material} of active) {
  assert.ok(material instanceof T.MeshBasicMaterial || material instanceof T.MeshStandardMaterial || material instanceof T.SpriteMaterial)
  if (object instanceof T.Mesh && material instanceof T.MeshStandardMaterial && material.map) {
   assert.equal(object.geometry.getAttribute('uv').count, object.geometry.getAttribute('position').count)
  }
 }
 contact.update({...sample, distance: contactFar * 2})
 assert.equal(read().length, 0)
})

test('both ends of a fold reuse the station geometry with independent state', async () => {
 const {buildChoirRing}=await import('../src/expedition/deep/contact-ring')
 const a=buildChoirRing(),b=buildChoirRing()
 assert.notEqual(a.group,b.group)
 assert.equal(a.group.children.length,b.group.children.length)
 const bytes=new Set<T.BufferGeometry>()
 for(const [i,piece] of a.group.children.entries()){
  assert.ok(piece instanceof T.Mesh)
  assert.equal(piece.geometry,(b.group.children[i] as T.Mesh).geometry)
  bytes.add(piece.geometry)
 }
 assert.ok(bytes.size>=10)
 const shade=b.buses[0].material.color.clone(),opacity=b.skirts.material.opacity,rotation=b.group.rotation.z
 a.buses[0].material.color.setHex(0xff0000)
 a.skirts.material.opacity=.0234
 a.group.rotation.z+=.04
 assert.ok(b.buses[0].material.color.equals(shade))
 assert.equal(b.skirts.material.opacity,opacity)
 assert.equal(b.group.rotation.z,rotation)
})
