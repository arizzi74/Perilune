import assert from 'node:assert/strict'
import {test} from 'node:test'
import * as T from 'three'
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import {MeshBVH} from 'three-mesh-bvh'
import {ChoirFleet} from '../src/expedition/deep/contact-fleet'
import {buildChoirRing} from '../src/expedition/deep/contact-ring'
import {responseLength} from '../src/expedition/deep/model'

function mergePositions(meshes: T.Mesh[]) {
 return mergeGeometries(meshes.map(mesh => {
  const triangles = new T.BufferGeometry()
  triangles.setAttribute('position', mesh.geometry.getAttribute('position'))
  return triangles
 }))!
}

function hullInstances(fleet: ChoirFleet) {
 const formations = new Map<string, T.InstancedMesh<T.BufferGeometry, T.Material>[]>()
 for (const mesh of fleet.group.children) {
  if (!(mesh instanceof T.InstancedMesh) || Array.isArray(mesh.material)) continue
  // Exhaust has additive blending. The membrane sails are part of the hull.
  if (mesh.material.blending === T.AdditiveBlending) continue
  const meshes = formations.get(mesh.name) ?? []
  meshes.push(mesh)
  formations.set(mesh.name, meshes)
 }
 return [...formations.values()].flatMap(meshes => {
  const geometry = mergePositions(meshes)
  const tree = new MeshBVH(geometry)
  geometry.boundsTree = tree
  geometry.computeBoundingBox()
  geometry.computeBoundingSphere()
  const mesh = meshes[0]
  return Array.from({length: mesh.count}, (_, index) => ({
   mesh, index, geometry, tree, name: mesh.name.split(' ')[0] + ' ' + index,
   matrix: new T.Matrix4(), inverse: new T.Matrix4(), box: new T.Box3(), sphere: new T.Sphere(),
  }))
 })
}

test('Choir hulls clear other ships and the station throughout the approach', () => {
 const fleet = new ChoirFleet()
 const ships = hullInstances(fleet)
 const ring = buildChoirRing().group.children.filter((mesh): mesh is T.Mesh =>
  mesh instanceof T.Mesh && mesh.material instanceof T.MeshStandardMaterial)
 const shell = new MeshBVH(mergePositions(ring))
 const relative = new T.Matrix4(), ringInverse = new T.Matrix4()
 assert.equal(ships.length, 23)

 function check(time: number, phase: number) {
  const ringAngle = .121 + time * .0049
  fleet.update(time, phase, 0, false, ringAngle)
  fleet.group.updateMatrixWorld(true)
  ringInverse.makeRotationZ(-ringAngle)
  for (const ship of ships) {
   ship.mesh.getMatrixAt(ship.index, ship.matrix)
   ship.matrix.premultiply(ship.mesh.matrixWorld)
   ship.inverse.copy(ship.matrix).invert()
   ship.box.copy(ship.geometry.boundingBox!).applyMatrix4(ship.matrix)
   ship.sphere.copy(ship.geometry.boundingSphere!).applyMatrix4(ship.matrix)
   // Threads can touch the ring's docking structures on final approach.
   if (phase < .8 || !ship.name.startsWith('Thread')) {
    relative.multiplyMatrices(ringInverse, ship.matrix)
    if (shell.intersectsGeometry(ship.geometry, relative)) {
     assert.fail(`${ship.name} intersects the ring at ${time}s and response phase ${phase}`)
    }
   }
  }
  for (let i = 0; i < ships.length; i++) {
   const a = ships[i]
   for (let j = i + 1; j < ships.length; j++) {
    const b = ships[j]
    if (!a.box.intersectsBox(b.box) || !a.sphere.intersectsSphere(b.sphere)) continue
    relative.multiplyMatrices(a.inverse, b.matrix)
    if (a.tree.intersectsGeometry(b.geometry, relative)) {
     assert.fail(`${a.name} intersects ${b.name} at ${time}s and response phase ${phase}`)
    }
   }
  }
 }

 check(14, .65)
 // Every relative motion frequency is a multiple of .0024 radians/second.
 const period = 2 * Math.PI / .0024
 for (let start = 0; start < period; start += 11.71) {
  for (let elapsed = 0; elapsed <= responseLength; elapsed += .5) {
   check(start + elapsed, T.MathUtils.smoothstep(elapsed, 0, responseLength))
  }
 }
})
