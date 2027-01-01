import * as T from 'three'
import {District, createMaterials, radial, at, seeded, stencil} from './moonbase-model'
import {alloy, silver, ceramic, graphite, weathered, ochre, apron, utilityPole, cylinderTank, building,
 arrivalsAirbridge,dockingTerminal,freight,runwayGantry,runwayGantryFeet,solarField,boardingStage,telescopingDock,truss} from './moonbase-architecture'
import {addGroundTraffic, updateGroundTraffic} from './moonbase-traffic'

export const MOONBASE_SITE = {
 radius: 450, padRadius: 58, padDeckY: .28, hub: {x: 200, z: 15}, padHeading: 0,
} as const

const tau = 2 * Math.PI
const {x: hubX, z: hubZ} = MOONBASE_SITE.hub
const wedgeSize = tau / 9
const wedgeBase = -.155
const utilityWedges = [0, 3, 5, 6, 8]
const arrayWedges = [1, 2, 7]
const accessible = (rad: number, angle: number) => rad < 128 || Math.abs(angle - Math.PI) > .43
const dockingSleeves = new WeakMap<T.Group,T.Group[]>()

function districtCenter(index: number, radius: number) {
 const angle = wedgeBase + (index + .5) * wedgeSize
 return {angle, x: hubX + Math.cos(angle) * radius, z: hubZ + Math.sin(angle) * radius}
}

// The outer concourse follows the inside wall of the excavation. Leave
// the western sector open for 10B, its approach lights and freight apron.
const concourseBays=Array.from({length:36},(_,i)=>i).filter(i=>i<15||i>20)
function outerConcourse(){
 const d=new District('Selene · pressurized outer concourse')
 const rng=seeded(245)
 for(const i of concourseBays){
  const angle=i*tau/36,yaw=angle+Math.PI/2
  const [x,,z]=radial(hubX,hubZ,259,0,angle)
  const local=at(x,z,yaw),h=10.4+(i%4===0?4.1:0)
  d.box('shell',graphite,x,h*.5-.55,z,42,h+1.1,39,yaw)
  d.box('metal',silver,x,h+.17,z,42.4,.46,39.6,yaw)
  for(const side of [-1,1]){
   const [u,,v]=local(0,0,side*19.56)
   d.box('glazing',0x1b262a,u,h-2,v,41,2.4,.24,yaw)
   d.box('shell',ceramic,u,h-3.36,v,42,.41,.81,yaw)
   for(let j=-5;j<=5;j++){
    const [a,,b]=local(j*3.65,0,side*19.74)
    d.box(rng()<.45?'window':'glazing',0x324142,a,h-2,b,2.78,.74,.18,yaw)
   }
  }
  // Alternate broad rows of solar collectors with ribbed pressure roofs.
  for(let j=-3;j<=3;j++){
   const [u,,v]=local(j*5.77,0,0)
   d.box('metal',ceramic,u,h+.55,v,5.49,.33,37.6,yaw)
   if(i%3!==0){
    for(const side of [-1,1]){
     const [a,,b]=local(j*5.77,0,side*9.3)
     d.box('photovoltaic',0x33424b,a,h+.77,b,5.08,.16,17.92,yaw)
    }
   }else{
    d.box('shell',silver,u,h+1.09,v,3.54,.9,25,yaw)
   }
  }
  for(const side of [-1,1]){
   const [a,,b]=local(side*19,0,18.3)
   d.lamp(i%4===0?'red':'white',a,h+.89,b,2.2,yaw)
  }
  if(i%4===0){
   const [a,,b]=local(-15,0,-12)
   d.cylinder('metal',alloy,a,b,h+.5,h+12,.55,.18,8)
   d.lamp('red',a,h+12,b,2)
  }
 }
 return d
}

export const moonbaseObstacles: readonly {x: number; z: number; radius: number; height: number}[] = [
 ...concourseBays.map(i=>{
  const [x,,z]=radial(hubX,hubZ,259,0,i*tau/36)
  return {x,z,radius:22,height:15}
 }),
 {x: hubX, z: hubZ, radius: 39, height: 23},
 {x:89,z:-57,radius:14,height:12},
 {x: 90, z: 36, radius: 16, height: 11}, {x: 105, z: 53, radius: 8, height: 7},
 {x: 51.5, z: 25.3, radius: 2.4, height: 8.5}, {x: 66.6, z: 25.3, radius: 2.4, height: 8.5},
 ...runwayGantryFeet,
 ...utilityWedges.flatMap(i => [136, 183].map(r => {
  const {x, z} = districtCenter(i, r)
  return {x, z, radius: r === 136 ? 12 : 14, height: r === 136 ? 7 : 12}
 })),
 ...arrayWedges.map(i => {
  const {x, z} = districtCenter(i, 163)
  return {x, z, radius: 23, height: 3}
 }),
 ...[0, 1, 2, 3, 5, 6, 7, 8].map(i => {
  const {x, z} = districtCenter(i, 92)
  return {x, z, radius: 13, height: 8}
 }),
]

function landingApron() {
 const d = new District('Touchdown apron 10B')
 const deck = MOONBASE_SITE.padDeckY
 const radius = MOONBASE_SITE.padRadius
 d.cylinder('deck', graphite, 0, 0, -1.6, .07, radius + 1.25, radius + .45, 80)
 d.cylinder('deck', apron, 0, 0, .04, deck, radius + .46, radius, 80)
 d.ring('deck', 0x4c4d48, 0, 0, 53.9, 43.1, deck + .012)
 d.ring('deck', 0x393c39, 0, 0, 27.1, 26.65, deck + .019)
 for (const [outer, inner, color] of [[56.6, 56.15, ochre], [40.7, 40.37, 0xbebbac], [23.8, 23.41, ochre]])
  d.ring('paint', color, 0, 0, outer, inner, deck + .025)
 const rng = seeded(772893)
 for (let i = 0; i < 44; i++) {
  const angle = (i / 44) * tau
  const a = radial(0, 0, 41.5, deck + .018, angle), b = radial(0, 0, 54.8, deck + .018, angle)
  d.rod('deck', graphite, a, b, .053, .012)
  if (i % 3 === 0) {
   const [x, y, z] = radial(0, 0, 53.4, deck + .028, angle)
   d.slab('paint', 0xa39e86, x, y, z, 2, .14, angle)
  }
  if (i % 2 === 0) {
   const [x, y, z] = radial(0, 0, 56.1, deck + .12, angle)
   d.lamp('amber', x, y, z, 1.34, angle + Math.PI / 2)
  }
  const r = 9 + rng() * 29
  const [x, y, z] = radial(0, 0, r, deck + .015, angle)
  d.slab('deck', i % 2 ? 0x393c39 : 0x3d403d, x, y, z, 1 + rng() * 2.5, .15 + rng() * .29, angle)
 }
 const inner = 11.6
 const edge = 14.8
 for (let i = 0; i < 4; i++) {
  const angle = i * Math.PI / 2 + Math.PI / 4
  const v = radial(0, 0, inner, deck + .027, angle)
  for (const sign of [-1, 1]) {
   const target = radial(0, 0, edge, deck + .027, angle + sign * .224)
   d.rod('paint', 0xc3b99d, v, target, .48, .016)
  }
 }
 d.slab('paint', 0xa8a591, 0, deck + .029, 0, 7.6, .35)
 d.slab('paint', 0xa8a591, 0, deck + .031, 0, .35, 7.6)
 stencil(d, '10B', 0, deck + .033, 31.7, 5.2, 0)
 stencil(d, '10B', 0, deck + .033, -31.7, 5.2, Math.PI)
 for (const [start, end] of [[.85, 2.57], [3.62, 4.68], [4.93, 5.61]]) {
  d.ring('shell', graphite, 0, 0, 61.2, 59.65, 1.64, start, end, 2.9)
  d.ring('metal', alloy, 0, 0, 61.01, 59.53, 1.72, start, end, .19)
  for (let a = start + .035; a < end - .05; a += .085) {
   const [x, y, z] = radial(0, 0, 59.53, .59, a)
   d.box('metal', silver, x, y, z, .24, .45, .55, a)
   d.box('white', ceramic, x, y + .02, z, .27, .19, .33, a)
  }
 }
 d.box('deck', apron, 0, -.38, -111.6, 28.5, 1.02, 115.1)
 d.box('deck', 0x55554a, 0, -.23, -111.3, 30, .32, 113.8)
 d.box('deck', apron, 0, -.17, -111.3, 27.9, .63, 113.5)
 for (let z = -162; z < -61; z += 8) {
  d.slab('paint', ochre, 0, .153, z, .35, 4.8)
  for (const sign of [-1, 1]) {
   d.lamp(z < -149 ? 'red' : 'amber', sign * 13.35, .29, z, .82)
   d.slab('paint', 0x8c8a77, sign * 12.22, .155, z, .18, 7.89)
  }
 }
 for (let i = -4; i <= 4; i++) d.slab('paint', 0xb4b3a5, i * 2.1, .155, -159.8, .72, 4.6)
 stencil(d, '10', 0, .159, -150, 4.7, 0)
 for (let i = 0; i < 6; i++) {
  const x = 56 + i * 1.2
  d.slab('paint', ochre, x, .172, -17.5, .38, 6.3, -.48)
 }
 return d
}

function concentricRoads() {
 const d = new District('Concentric roads and radial bridges')
 const radii = [71, 114, 156, 204, 229]
 for (const [index, r] of radii.entries()) {
  const gap = r > 128 ? .41 : r > 100 ? .23 : 0
  const outer = r + (r === 229 ? 2 : 5.4), inner = r - (r === 229 ? 3.5 : 6.8)
  const y = r === 229 ? 4.05 : .37 + index * .29
  for (const [start, end] of gap ? [[0, Math.PI - gap], [Math.PI + gap, tau]] : [[0, tau]]) {
   d.ring('deck', graphite, hubX, hubZ, outer + .4, inner - .4, y - .11, start, end, y + 1.9)
   d.ring('deck', r === 229 ? 0x595c57 : 0x383c3b, hubX, hubZ, outer, inner, y, start, end)
   d.ring('shell', r === 229 ? ceramic : silver, hubX, hubZ, outer + .71, outer - .3, y + (r === 229 ? .84 : .47), start, end, r === 229 ? 1.29 : .58)
   d.ring('shell', r === 229 ? silver : alloy, hubX, hubZ, inner + .37, inner - .47, y + (r === 229 ? .56 : .33), start, end, .49)
   for (let a = start + .03; a < end - .02; a += 8 / r) {
    const [x, h, z] = radial(hubX, hubZ, r + .31, y + .022, a)
    d.slab('paint', 0x8e876c, x, h, z, .11, 2.65, a)
    const [bx, by, bz] = radial(hubX, hubZ, outer - .81, y + .09, a)
    d.lamp(r === 229 ? 'white' : 'amber', bx, by, bz, r === 229 ? 1.09 : .72, a + Math.PI / 2)
   }
  }
 }
 for (let i = 0; i < 9; i++) {
  const angle = wedgeBase + i * wedgeSize
  const gate = Math.abs(angle - Math.PI) < .44
  const length = gate ? 71 : 183
  const [x, , z] = radial(hubX, hubZ, 48 + length / 2, 0, angle)
  d.box('deck', graphite, x, -.28, z, length, 1.68, 11.4, angle)
  d.box('deck', 0x555951, x, .51, z, length - .1, .45, 10.1, angle)
  const local = at(x, z, angle)
  for (const s of [-1, 1]) {
   const [a, b, c] = local(0, .71, 5.4 * s)
   d.box('shell', ceramic, a, b, c, length, .66, 1.32, angle)
  }
  for (let u = -length / 2 + 5.5; u < length / 2 - 3.5; u += 6.5) {
   const [a, b, c] = local(u, .743, .1)
   d.slab('paint', ochre, a, b, c, 2.25, .23, angle)
   for (const sign of [-1,1]) {
    const [px,py,pz] = local(u,.921,4.92*sign)
    d.box('window',ceramic,px,py,pz,1.14,.067,.11,angle)
   }
  }
  if(!gate){
   const [sx,,sz]=radial(hubX,hubZ,134,0,angle)
   d.box('shell',0x93978f,sx,9.3,sz,174,2.95,6.6,angle)
   d.box('metal',silver,sx,10.92,sz,174,.34,7.3,angle)
   const span=at(sx,sz,angle)
   for(let j=-5;j<=5;j++){
    const [a,,b]=span(16*j,0,0)
    d.box('metal',alloy,a,9.52,b,1.15,3.98,7.5,angle)
    if(j%2===0)d.box('shell',silver,a,4.46,b,2.3,8.6,5.2,angle)
    for(const sign of [-1,1]){
     const [u,,w]=span(16*j,0,sign*3.37)
     d.box('window',ceramic,u,9.55,w,10,.37,.21,angle)
    }
   }
  }
  if (i % 2 === 1 && !gate) {
   const [a, , b] = radial(hubX, hubZ, 131, 0, angle)
   truss(d, a, b, angle, 48, 4.9, 5.9, i % 4 === 1)
   for (const r of [109, 153]) {
    const [px, , pz] = radial(hubX, hubZ, r, 0, angle)
    d.box('shell', alloy, px, 2.8, pz, 1.24, 5.9, 5.15, angle)
   }
  }
 }
 return d
}

function centralTerminal() {
 const d = new District('Operations tower and central arrivals')
 d.cylinder('deck', weathered, hubX, hubZ, -.75, .24, 50.8, 50.2, 72)
 d.cylinder('shell', graphite, hubX, hubZ, .21, 5.42, 42, 42, 48)
 d.ring('shell', ceramic, hubX, hubZ, 43, 40.6, 5.78, 0, tau, .74)
 d.ring('metal', silver, hubX, hubZ, 37, 35, 7.1, 0, tau, .42)
 d.cylinder('shell', 0x767a73, hubX, hubZ, 5.34, 7.25, 36, 34, 42)
 d.cylinder('shell', ceramic, hubX, hubZ, 7.1, 11.5, 23.4, 22.9, 35)
 d.cylinder('glazing', 0x324149, hubX, hubZ, 11.45, 14.1, 20.48, 20.22, 38)
 d.cylinder('shell', silver, hubX, hubZ, 14.04, 15.26, 22.78, 18.7, 38)
 d.cylinder('shell', weathered, hubX, hubZ, 15.17, 18.64, 13.2, 13.29, 22)
 d.cylinder('shell', ceramic, hubX, hubZ, 18.6, 20.98, 14.26, 10.63, 26)
 d.cylinder('metal', graphite, hubX, hubZ, 20.91, 23.4, 7.4, 7.4, 16)
 d.cylinder('metal', silver, hubX, hubZ, 23.4, 26.8, 7.35, 5.7, 25)
 d.cylinder('metal', alloy, hubX, hubZ, 26.55, 33.65, .71, .22, 7)

 for (let i = 0; i < 48; i++) {
  const angle = i * tau / 48
  const [x, y, z] = radial(hubX, hubZ, 41.87, 2.37, angle)
  d.box('shell', silver, x, y, z, 1.12, 4.39, .56, angle)
  const [llx, lly, llz] = radial(hubX, hubZ, 42.39, 3.2, angle)
  if (i % 2 === 0) d.box(i % 6 === 0 ? 'window' : 'amber', ceramic, llx, lly, llz, .21, .29, .72, angle)
  const [fx, fy, fz] = radial(hubX, hubZ, 20.65, 12.81, angle)
  d.box('metal', silver, fx, fy, fz, .68, 2.43, .32, angle)
  if (i % 5 === 0) {
   const [wx, wy, wz] = radial(hubX, hubZ, 20.48, 12.72, angle + .031)
   d.box('window', ceramic, wx, wy, wz, .43, .82, 1.04, angle + .031)
  }
  if (i % 4 === 0) {
   const [lx, ly, lz] = radial(hubX, hubZ, 36.3, 7.06, angle)
   d.lamp('white', lx, ly, lz, 1.04, angle)
   const [tx, , tz] = radial(hubX, hubZ, 29.09, 0, angle)
   d.cylinder('metal', alloy, tx, tz, 7.06, 10.07, 1.52, 1.49, 12)
   d.cylinder('shell', ceramic, tx, tz, 10.03, 10.82, 1.55, .81, 12)
  }
 }
 // Observation drum with a glazed control room above the transit spokes.
 d.cylinder('metal',graphite,hubX,hubZ,25.9,37.8,4.9,3.6,24)
 d.revolve('shell',silver,hubX,hubZ,[[3.6,36],[11.3,39.4],[11.3,39.94]],36)
 d.cylinder('glazing',0x1b2b35,hubX,hubZ,39.88,43.53,10.75,11.86,36)
 d.cylinder('shell',ceramic,hubX,hubZ,43.46,44.58,12.58,11.92,36)
 d.cylinder('metal',alloy,hubX,hubZ,44.5,46.6,6.45,5.1,24)
 for(let i=0;i<36;i++){
  const a=i*tau/36
  const [x,,z]=radial(hubX,hubZ,11.39,0,a)
  d.box('metal',silver,x,41.71,z,1.07,3.62,.21,a)
  if(i%3!==0){
   const [u,,w]=radial(hubX,hubZ,11.46,0,a+.087)
   d.box('window',ceramic,u,41.65,w,.26,1.02,1.6,a)
  }
 }
 for(const a of [0,2.1,4.2]){
  const [x,,z]=radial(hubX,hubZ,4,0,a)
  const tip=a===0?66:54
  d.cylinder('metal',ceramic,x,z,46.5,tip,.36,.15,8)
  d.lamp('red',x,tip,z,1.94)
 }
 for(let j=0;j<24;j++){
  const a=j*tau/24
  const [x,,z]=radial(hubX,hubZ,30,0,a)
  if(j%2){
   d.box('shell',ceramic,x,8.12,z,9,1.84,4.6,a)
   d.box('white',ceramic,x,9.1,z,6.7,.22,.71,a)
  }
  const [tx,,tz]=radial(hubX,hubZ,17.6,0,a)
  d.box('white',ceramic,tx,15.46,tz,2.8,.46,1.5,a)
 }
 for (const a of [-.51, 1.69, 3.78]) {
  const [x, , z] = radial(hubX, hubZ, 19.34, 0, a)
  d.cylinder('shell', ceramic, x, z, 14.7, 16.3, 1.94, 1.62, 12)
  utilityPole(d, x, z, 20.4, a, true)
 }
 return d
}

function industrialDistrict(i: number) {
 const d = new District(`Industrial sector ${i + 1}`)
 const {angle, x, z} = districtCenter(i, 183)
 const yaw = angle + Math.PI / 2
 const local = at(x, z, yaw)
 const rng = seeded(91 + i * 6301)
 const end = wedgeBase + (i + 1) * wedgeSize
 const start = end - wedgeSize
 const fillStart = start + .045, fillEnd = end - .045
 for (const [r1, r2, color] of [[77.6, 106.3, 0x484742], [120.3, 148.2, 0x444742], [162.2, 196.2, 0x4d504a], [211.1, 225.4, 0x404341]]) {
  if (i !== 4 && accessible(r2, angle)) d.ring('deck', color, hubX, hubZ, r2, r1, .16 + r1 * .002, fillStart, fillEnd, 1.85)
 }
 if (i === 4) return d
 const inner = districtCenter(i, 92)
 const concourse = at(inner.x, inner.z, yaw)
 building(d, inner.x, inner.z, yaw, 26 + 2.4 * (i % 3), 14.3, 5.7 + 1.7 * (i % 3), 2,
  i % 3 === 0 ? 'TRANSIT' : i % 2 === 0 ? 'SERVICE' : 'OPS', .35)
 const [sx, , sz] = concourse(-20.3, 0, -.4)
 building(d, sx, sz, yaw, 8.6, 11.7, 4.07, 1, '', .31)
 const [vx, , vz] = concourse(22.5, 0, 1.8)
 cylinderTank(d, vx, vz, 3.28, 4.42, yaw)
 for (let j = -2; j <= 2; j++) {
  const [a, , b] = concourse(19 + (j + 2) * 2.42, 0, -6.8)
  freight(d, a, .38, b, yaw + Math.PI / 2, j === -1 ? ochre : alloy, 1.73, 3.11, 1.86)
 }
 if (arrayWedges.includes(i)) {
  const bank = districtCenter(i, 180)
  const outerBank = at(bank.x, bank.z, yaw)
  const [ux, , uz] = outerBank(-15.7, 0, 0)
  solarField(d, ux, uz, yaw, 6, 15, .43)
  const [ax, , az] = outerBank(24.4, 0, .8)
  building(d, ax, az, yaw, 19.2, 12.4, 6.3, 2, 'POWER', .42)
  solarField(d, ax, az, yaw, 2, 5, 6.81)
  const innerBank = districtCenter(i, 134)
  solarField(d, innerBank.x, innerBank.z, yaw, 4, 10, .36)
 } else if (utilityWedges.includes(i)) {
  building(d, x, z, yaw, 33 + i % 3 * 3, 18.8, 9.1 + i % 3 * 1.1, 3, i % 2 ? 'FREIGHT' : 'HABITAT', .45)
  const [tx, , tz] = local(-29, 0, 2)
  building(d, tx, tz, yaw, 13.5, 12.6, 5.25, 1, '', .41)
  const inner = districtCenter(i, 136)
  const vat = at(inner.x, inner.z, yaw)
  for (let j = -1; j <= 1; j++) {
   const [a, , b] = vat(j * 12.5, 0, 0)
   cylinderTank(d, a, b, 4.18 + rng() * .82, 5.1 + rng() * 2.45, yaw)
  }
  const [ax, , az] = vat(24.2, 0, -2.91)
  building(d, ax, az, yaw, 11.6, 9.2, 4.78, 1, '', .27)
  const [cx, , cz] = vat(-26.1, 0, 1.2)
  building(d, cx, cz, yaw, 10.1, 10.7, 6.46, 2, 'AIR', .27)
  for (const side of [-1, 1]) {
   d.rod('metal', alloy, vat(-20, 1.16, 5.6 * side), vat(18.5, 1.16, 5.6 * side), .31)
   for (let n = -17; n < 17; n += 7.6) d.rod('metal', graphite, vat(n, .44, 5.6 * side), vat(n, 1.29, 5.6 * side), .19)
  }
  const side = i % 2 ? -1 : 1
  for (let f = 0; f < 14; f++) {
   const [a, , b] = local(side * (21 + (f % 4) * 3.2), 0, (Math.floor(f % 8 / 4) - .5) * 8.75)
   const tint = f % 6 === 0 ? 0x775548 : f % 3 === 0 ? 0x857a55 : silver
   freight(d, a, .51 + (f >= 8 ? 2.55 : 0), b, yaw + Math.PI / 2, tint)
  }
 }
 const outerUtility = districtCenter(i, 216.6)
 const belt = at(outerUtility.x, outerUtility.z, yaw)
 for (const sign of [-1, 1]) {
  const [a, , b] = belt(sign * 41.5, 0, 0)
  cylinderTank(d, a, b, 3.42, 6.02, yaw)
  const [px, , pz] = belt(sign * 30.1, 0, 0)
  building(d, px, pz, yaw, 12.3, 4.8, 3.67, 1, '', .41)
 }
 if (accessible(220, angle)) {
  const outer = districtCenter(i, 219)
  const edge = at(outer.x, outer.z, yaw)
  for (let j = -2; j <= 2; j++) {
   const [a, y, b] = edge(j * 12.8, .67, 0)
   d.box('shell', j % 3 ? alloy : ceramic, a, y + .88, b, 8.4, 2.1, 5.1, yaw)
   d.box('metal', silver, a, y + 2.11, b, 8.63, .37, 5.28, yaw)
   d.lamp(j === 0 ? 'red' : 'amber', a, y + 2.35, b, j === 0 ? 1.12 : .91, yaw)
  }
 }
 for (const a of [start + .095, end - .095]) {
  if (!accessible(159, a)) continue
  const [px, , pz] = radial(hubX, hubZ, 163.2, 0, a)
  utilityPole(d, px, pz, 9.9, yaw)
 }
 return d
}

function padTerminal() {
 const d = new District('Arrivals airbridge and cargo stand')
 // Numbered transfer roofs on either side of the arrivals apron.
 for(const side of [-1,1]){
  const yaw=side>0?0:-.16,z=side>0?36:-57
  const local=at(89,z,yaw)
  if(side<0)d.box('shell',weathered,89,6,z,34,12,13,yaw)
  d.box('metal',silver,89,12.21,z,35,.49,13.8,yaw)
  stencil(d,side>0?'10B':'10C',89,12.53,z,7,yaw)
  if(side>0){
   // Cantilevered illuminated arrivals sign facing the pad.
   d.box('metal',graphite,66.1,7.8,36,1.05,3.98,18.3)
   d.box('metal',silver,65.45,9.82,36,.48,.18,18.6)
   stencil(d,'SELENE',65.54,7.82,36,2.52,Math.PI/2,0xffb665,true,'amber')
   continue
  }
  const [a,,b]=local(0,0,-side*6.58)
  d.box('window',ceramic,a,8.2,b,30,1.07,.21,yaw)
  for(let i=-3;i<=3;i++){
   const [u,,w]=local(i*5,0,-side*6.68)
   d.box('metal',graphite,u,6,w,.49,12,.73,yaw)
  }
 }
 d.box('deck', apron, 90, -.61, 33, 72, 1.66, 54)
 d.box('shell', alloy, 89.2, .24, 60.2, 68.2, .54, .58)
 dockingTerminal(d)

 runwayGantry(d)
 for (let i = 0; i < 17; i++) {
  const x = 61.6 + i * 3.05
  d.slab('paint', ochre, x, .23, 58.2, 1.75, .29)
  if (i % 3 === 0) d.lamp('amber', x, .39, 59.61, .83)
 }
 for (let i = 0; i < 3; i++) {
  const z = -12.4 - i * 8.5
  d.box('shell', alloy, 76.8, .32, z, 19.3, .64, 5.73)
  freight(d, 73.7, .65, z, 0, i % 2 ? silver : 0x8c7655, 2.56, 5.2)
  freight(d, 80.4, .65, z, 0, silver, 2.56, 5.92)
  d.lamp('amber', 84.9, .91, z, .78)
 }
 return d
}

export function createMoonbase() {
 const group = new T.Group()
 group.name = 'Perilune crater spaceport'
 const materials = createMaterials()
 const districts = [landingApron(), concentricRoads(), centralTerminal(), padTerminal(), outerConcourse()]
 for (let i = 0; i < 9; i++) districts.push(industrialDistrict(i))
 for (const d of districts) d.appendTo(group, materials)
 const bridge=new T.Group()
 bridge.name='Retractable boarding arm'
 const arm=new District('Boarding arm')
 arrivalsAirbridge(arm)
 arm.appendTo(bridge,materials)
 group.add(bridge)
 const pivot=new T.Group()
 pivot.position.set(23.25,0,8.15)
 bridge.add(pivot)
 const stages=[0,1,2].map(i=>{
  const stage=new T.Group()
  boardingStage(i).appendTo(stage,materials)
  pivot.add(stage)
  return stage
 })
 const sleeve=new T.Group()
 sleeve.name='Telescoping docking collar'
 sleeve.position.set(-23.25+1.38,0,-8.15)
 telescopingDock().appendTo(sleeve,materials)
 pivot.add(sleeve)
 dockingSleeves.set(group,[...stages,sleeve])
 addGroundTraffic(group, materials)
 return group
}

export function updateMoonbase(group: T.Group, clock: number, landedFor: number, capsule?:{x:number,z:number},wide=false) {
 updateGroundTraffic(group, clock, landedFor,wide)
 const stages=dockingSleeves.get(group)
 if(!stages)return
 const [base,middle,tip,sleeve]=stages
 const pivot=base.parent!
 pivot.parent!.visible=!wide
 const dx=pivot.position.x-(capsule?.x??0),dz=pivot.position.z-(capsule?.z??0)
 const elapsed=capsule?landedFor:-1
 pivot.rotation.y=-Math.atan2(dz,dx)*T.MathUtils.smoothstep(elapsed,.55,2.4)
 // Aim first, then extend until the pressure seal seats against the hull.
 const reach=Math.hypot(dx,dz)-3.91
 const travel=(reach-4.64)*T.MathUtils.smoothstep(elapsed,1.9,8.1)
 middle.position.x=-travel/3
 tip.position.x=-travel*2/3
 sleeve.position.x=-23.25+1.38-travel
}
