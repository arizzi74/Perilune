import {V,cross} from './math'
import {B} from './world'

// Mean radii in km from Saturn's centre. The B ring's variable outer
// edge is represented by its nominal boundary with the Cassini Division.
// https://pds-rings.seti.org/saturn/saturn_rings_table.html
export const saturnBands=[
 {name:'C',inner:74491,outer:91975},
 {name:'B',inner:91975,outer:117500},
 {name:'A',inner:122050,outer:136770}
] as const
const gaps=[[77748,77926],[87343,87610],[88686,88723],[90200,90221],[133423,133745],[136487,136522]]
const ringlets=[[77867,77890],[87480,87539],[88702,88719]]

export function saturnBandAt(r:number){
 const band=saturnBands.find(b=>r>=b.inner&&r<b.outer)
 const covers=([a,b]:number[])=>a<=r&&r<b
 if(!band||gaps.some(covers)&&!ringlets.some(covers))return
 return band
}
// The jump preview is circular, so both crossings of the equator have
// the same radius. A coplanar orbit stays in the band. This is a geometric
// advisory only, with no particle collisions or prediction of safe gaps.
// https://science.nasa.gov/mission/cassini/grand-finale/grand-finale-orbit-guide/
export function saturnRingRisk(p:V,u:V){
 const band=saturnBandAt(p.length()/1000)
 if(!band)return
 const axis=cross(p,u).normalize()
 const node=cross(axis,B.saturn.pole)
 return {band:band.name,node:node.lengthSq()<1e-14?undefined:node.setLength(p.length())}
}
