import assert from 'node:assert/strict'
import {test} from 'node:test'
import * as T from 'three'
import {HeighlinerModel} from '../src/view/heighliner-model'

const model=new HeighlinerModel()
const hull=model.group.children[0] as T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>
const geometry=hull.geometry
const position=geometry.getAttribute('position')
const index=geometry.getIndex()!

test('the hull preserves an open pilot corridor from either mouth',()=>{
 const origin=new T.Vector3(),nearest=new T.Vector3(),triangle=new T.Triangle()
 let radius=Infinity,envelope=0,entry=Infinity,exit=-Infinity
 for(let i=0;i<position.count;i++){
  envelope=Math.max(envelope,Math.hypot(position.getX(i),position.getY(i)))
  entry=Math.min(entry,position.getZ(i));exit=Math.max(exit,position.getZ(i))
 }
 // Measure the nearest point of each projected triangle, including chords
 // and fittings that can cross the corridor with all vertices outside it.
 for(let i=0;i<index.count;i+=3){
  triangle.a.fromBufferAttribute(position,index.getX(i)).setZ(0)
  triangle.b.fromBufferAttribute(position,index.getX(i+1)).setZ(0)
  triangle.c.fromBufferAttribute(position,index.getX(i+2)).setZ(0)
  radius=Math.min(radius,triangle.closestPointToPoint(origin,nearest).length())
 }
 assert.ok(radius>=4300,`Clear radius is ${radius} m`)
 assert.ok(envelope<=6400,`Outer radius is ${envelope} m`)
 assert.equal(entry,-12000)
 assert.equal(exit,12000)
})

test('the two halves match through a half-turn across the passage',()=>{
 const normal=geometry.getAttribute('normal'),uv=geometry.getAttribute('uv'),color=geometry.getAttribute('color')
 const half=position.count/2,halfIndex=index.count/2
 let matches=true
 for(let i=0;i<half;i++){
  const j=i+half
  for(const vector of [position,normal]){
   matches&&=vector.getX(i)===-vector.getX(j)&&vector.getY(i)===vector.getY(j)&&vector.getZ(i)===-vector.getZ(j)
  }
  matches&&=uv.getX(i)===uv.getX(j)&&uv.getY(i)===uv.getY(j)
  matches&&=color.getX(i)===color.getX(j)&&color.getY(i)===color.getY(j)&&color.getZ(i)===color.getZ(j)
 }
 for(let i=0;i<halfIndex;i++)matches&&=index.getX(i)+half===index.getX(i+halfIndex)
 assert.ok(matches)
})
