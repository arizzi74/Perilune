import {District, at, radial, seeded, stencil, type Point} from './moonbase-model'

export const alloy = 0x686b66
export const silver = 0x969a92
export const ceramic = 0xb9b8a8
export const graphite = 0x2d3030
export const weathered = 0x52534e
export const ochre = 0xc29849
export const apron = 0x404341
const darker = 0x202426
const facade = 0x777971
const glazing = 0x273c44

export function utilityPole(d: District, x: number, z: number, h: number, yaw = 0, red = false) {
 const local = at(x, z, yaw)
 d.box('shell', weathered, x, .2, z, .92, .4, .92, yaw)
 d.cylinder('metal', alloy, x, z, .3, h, .16, .08, 7)
 d.box('metal', graphite, x, h * .74, z, .3, .11, .33, yaw)
 d.box('metal', graphite, x, h, z, 1.53, .24, .38, yaw)
 for (const i of [-1, 1]) {
  const [a, b, c] = local(i * .49, h - .18, 0)
  d.box(red ? 'red' : 'white', ceramic, a, b, c, .52, .12, .29, yaw)
 }
 d.lamp('red', x, h + .14, z, .59, yaw)
}

export function cylinderTank(d: District, x: number, z: number, radius: number, height: number, yaw = 0) {
 d.cylinder('shell', weathered, x, z, 0, .48, radius + .46, radius + .3, 16, yaw)
 d.revolve('shell', ceramic, x, z, [[radius * .82, .42], [radius, 1.05], [radius, height - 1.18],
  [radius * .9, height - .36], [radius * .61, height - .03], [0, height + .07]], 18, yaw)
 for (const y of [1.24, height - 1.42])
  d.ring('metal', alloy, x, z, radius + .12, radius - .11, y, 0, Math.PI * 2, .15)
 for (let i = 0; i < 10; i++) {
  const angle = yaw + i * Math.PI / 5
  d.rod('metal', silver, radial(x, z, radius + .01, 1.2, angle), radial(x, z, radius + .01, height - 1.18, angle), .083)
 }
 d.cylinder('metal', graphite, x, z, height, height + .54, radius * .27, radius * .22, 8, yaw)
 d.cylinder('metal', alloy, x, z, height + .5, height + .72, radius * .30, radius * .28, 8, yaw)
 const local = at(x, z, yaw)
 for (const off of [-.26, .26]) {
  const u = radius + .16
  d.rod('metal', graphite, local(u, .52, off), local(u, height - .54, off), .065)
 }
 for (let y = .62; y < height - .59; y += .33)
  d.rod('metal', graphite, local(radius + .16, y, -.28), local(radius + .16, y, .28), .065)
}

export function freight(d: District, x: number, y: number, z: number, yaw: number, tint: number,
 width = 2.45, length = 6.1, height = 2.55) {
 const local = at(x, z, yaw)
 const box = (u: number, v: number, w: number, a: number, b: number, c: number, color: number) => {
  const [px, py, pz] = local(u, y + v, w)
  d.box('metal', color, px, py, pz, a, b, c, yaw)
 }
 box(0, height / 2, 0, length, height, width, tint)
 for (const p of [-1, 1]) {
  box(0, .13, p * width * .5, length, .22, .13, graphite)
  box(0, height - .13, p * width * .5, length, .2, .13, silver)
  for (let i = -length / 2 + .31; i < length / 2 - .25; i += .44) {
   box(i, height * .53, p * width * .51, .09, height - .51, .08, weathered)
  }
  for (const q of [-1, 1]) box(q * (length / 2 - .14), height / 2, p * (width / 2 - .03), .23, height, .23, alloy)
 }
 for (const n of [-.52, .52]) {
  box(length / 2, height * .5, n, .11, height * .78, .075, graphite)
  box(length / 2 + .075, height * .52, n - .16, .11, .09, .3, silver)
 }
}

export function building(d: District, x: number, z: number, yaw: number, width: number, depth: number, height: number,
 floors: number, tag = '', level = 0) {
 const local = at(x, z, yaw)
 const box = (finish: 'shell' | 'metal' | 'glazing' | 'window' | 'amber', color: number,
  u: number, y: number, v: number, w: number, h: number, l: number) => {
  const [a, b, c] = local(u, y + level, v)
  d.box(finish, color, a, b, c, w, h, l, yaw)
 }
 box('shell', graphite, 0, .61, 0, width + .64, 1.7, depth + .64)
 box('shell', facade, 0, height * .5, 0, width, height - .15, depth)
 box('shell', ceramic, 0, height + .03, 0, width + .78, .6, depth + .79)
 box('shell', 0x70716a, 0, height + .36, 0, width - .42, .08, depth - .42)
 for (const side of [-1, 1]) {
  box('metal', silver, 0, height + .53, side * depth * .49, width, .65, .25)
  box('metal', silver, side * width * .49, height + .53, 0, .25, .65, depth)
  for (let u=-width/2+1.3;u<width/2-1.1;u+=Math.max(3.3,width/8)) {
   box('metal',alloy,u,height+.89,side*depth*.49,.88,.15,.37)
   box('window',ceramic,u,height+.98,side*depth*.49,.68,.052,.25)
  }
  const v = side * (depth / 2 + .075)
  for (let k = 0; k < floors; k++) {
   const y = height - 1.72 - k * 2.68
   if (y < 1.4) continue
   box('glazing', glazing, 0, y, v, width - 2, .95, .18)
   box('metal', alloy, 0, y - .56, v + side * .14, width - 1.65, .16, .31)
   for (let u = -width / 2 + 1.3, n = 0; u < width / 2 - 1; u += 1.37, n++) {
    box('metal', alloy, u, y + .02, v + side * .08, .11, 1.23, .21)
    if ((n + k + side) % 9 === 0) box('window', ceramic, u + .55, y, v + side * .11, .71, .67, .18)
   }
  }
  const columns = Math.max(2, Math.floor(width / 5.2))
  for (let i = 0; i <= columns; i++) {
   const u = (i / columns - .5) * (width - .72)
   box('shell', silver, u, height / 2, v, .44, height, .63)
  }
  for (let i = 0; i < 3; i++) {
   const f = (i - 1) * width * .22
   box('metal', graphite, side * (width / 2 + .17), 1.55, f * .62, .32, 2.57, 2.08)
   for (let h = .48; h < 2.63; h += .26)
    box('metal', alloy, side * (width / 2 + .36), h, f * .62, .18, .082, 1.91)
  }
 }
 for (let i = 0; i < Math.max(2, Math.floor(width / 7)); i++) {
  const u = (i % 5 - 2) * Math.min(4, width * .13), v = (i % 2 - .5) * depth * .48
  box('metal', graphite, u, height + 1.02, v, 2.21, 1.22, 2.94)
  box('shell', silver, u, height + 1.69, v, 2.38, .19, 3.13)
  for (let grille = -1; grille < 1.1; grille += .27)
   box('metal', silver, u + grille, height + 1.14, v + 1.5, .067, .62, .07)
 }
 const [rx, ry, rz] = local(width * .32, height + level + .53, -.27 * depth)
 utilityPole(d, rx, rz, ry + 2.16, yaw, true)
 if (tag) {
  const [tx, ty, tz] = local(0, level + height - .35, depth / 2 + .225)
  stencil(d, tag, tx, ty, tz, Math.min(1.03, width / (tag.length * 1.03)), yaw, 0xddd8bb, true)
 }
}

export function solarField(d: District, x: number, z: number, yaw: number, rows: number, columns: number, y = 0) {
 const local = at(x, z, yaw)
 const unitWidth = 3.1, unitDepth = 4.3, pitch = 5.9, rise = .87
 const tones = [0x27363f, 0x303d49, 0x354651, 0x253741, 0x31414c, 0x36434b]
 for (let row = 0; row < rows; row++) {
  const v = (row - (rows - 1) / 2) * pitch
  for (let col = 0; col < columns; col++) {
   const u = (col - (columns - 1) / 2) * unitWidth
   const point = (a: number, b: number, offset = 0): Point => local(u + a, y + 1.71 + b * rise / unitDepth + offset, v + b)
   const w = unitWidth / 2, l = unitDepth / 2
   const a = point(-w, -l), b = point(-w, l), c = point(w, l), e = point(w, -l)
   d.face('metal', silver, [a, b, c, e])
   d.face('metal', graphite, [point(-w, l, -.11), point(w, l, -.11), c, b])
   d.face('metal', alloy, [point(w, -l, -.11), point(-w, -l, -.11), a, e])
   const tint = tones[(row * 3 + col * 5 + Math.floor(col / 3)) % tones.length]
   const inset = (a: number, b: number) => point(a, b, .021)
   d.face('photovoltaic', tint, [inset(-w + .045, -l + .067), inset(-w + .045, l - .067),
    inset(w - .045, l - .067), inset(w - .045, -l + .067)])
   for (let line = 1; line < 6; line++) {
    const p = -l + line * unitDepth / 6
    d.face('paint', 0x65727b, [inset(-w, p - .019), inset(-w, p + .019), inset(w, p + .019), inset(w, p - .019)])
   }
   for (const p of [-w * .5, 0, w * .5]) {
    d.face('paint', 0x687d8b, [inset(p - .017, -l), inset(p - .017, l), inset(p + .017, l), inset(p + .017, -l)])
   }
   if (col % 2 === 0) {
    d.rod('metal', alloy, local(u, y, v), point(0, .25, -.04), .19)
    d.rod('metal', silver, local(u, y + .39, v), point(0, l - .2, -.09), .13)
   }
  }
  const [a, b, c] = local(-columns * unitWidth / 2 - 1.05, y + .48, v)
  d.box('metal', alloy, a, b, c, 1.31, .94, 1.45, yaw)
 }
}

export function truss(d: District, x: number, z: number, yaw: number, span: number, width: number, y: number, enclosed = false) {
 const local = at(x, z, yaw)
 const members = Math.max(1, Math.ceil(span / 4.8))
 const size = span / members
 const h = enclosed ? 2.7 : 3.15
 const [a, b, c] = local(0, y, 0)
 d.box('shell', graphite, a, b, c, span, .5, width, yaw)
 if (enclosed) {
  d.box('shell', silver, a, b + h / 2, c, span - .12, h, width - .19, yaw)
  d.box('shell', ceramic, a, b + h + .02, c, span + .32, .33, width + .29, yaw)
 }
 for (const side of [-1, 1]) {
  const v = side * width / 2
  d.rod('metal', silver, local(-span / 2, y + h, v), local(span / 2, y + h, v), .2)
  d.rod('metal', alloy, local(-span / 2, y + .12, v), local(span / 2, y + .12, v), .23)
  for (let i = 0; i < members; i++) {
   const u = -span / 2 + i * size
   d.rod('metal', silver, local(u, y + h, v), local(u, y + .08, v), .18)
   if (!enclosed) d.rod('metal', alloy, local(u, y + (i % 2 ? .18 : h), v), local(u + size, y + (i % 2 ? h : .18), v), .17)
   if (enclosed) {
    const [px, py, pz] = local(u + size / 2, y + 1.66, v + side * .02)
    d.box('glazing', glazing, px, py, pz, size * .5, .64, .12, yaw)
   }
   if (i % 3 === 0) {
    const [px, py, pz] = local(u + size * .4, y - .31, v * .95)
    d.box('amber', ceramic, px, py, pz, 1.12, .11, .18, yaw)
   }
  }
  d.rod('metal', silver, local(span / 2, y + h, v), local(span / 2, y, v), .21)
 }
}

export function dockingTerminal(d: District) {
 building(d, 90, 36, 0, 47, 21, 10.1, 3, 'SELENE')
 building(d, 105, 53, 0, 21, 12, 6.4, 2, 'CARGO')
 const z = 25.3
 const corridorY = 8.32
 truss(d, 54.5, z, 0, 37, 5.3, corridorY, true)
 for (const x of [51.5, 66.6]) {
  d.box('shell', graphite, x, .43, z, 3.06, .87, 5.4)
  d.box('metal', alloy, x, 3.92, z, 1.39, 7.47, 3.88)
  d.box('shell', silver, x, 7.43, z, 3.43, .44, 5.67)
  for (const side of [-1, 1])
   d.rod('metal', silver, [x - 3.1, 7.18, z + side * 2.29], [x, 3.91, z + side * 1.81], .28)
 }
 d.box('shell', weathered, 36.5, corridorY + 1.54, z, 5.25, 4.05, 6.03)
 d.box('metal', alloy, 34.18, corridorY + 1.69, z, 1.23, 3.97, 6.04)
 d.box('metal', graphite, 33.25, corridorY + 1.56, z, .69, 3.51, 5.23)
 d.box('glazing', glazing, 32.87, corridorY + 1.85, z, .12, 2.43, 3.45)
 for (let i = 0; i < 13; i++) {
  const x = 35.1 + i * .38
  d.box('metal', i % 3 ? alloy : silver, x, corridorY + 2.07, z, .13, 3.33, 6.11)
  d.box('metal', graphite, x, corridorY + .15, z, .19, .29, 5.89)
 }
 d.box('shell', ceramic, 39.9, corridorY + 2.03, z, 1, 4.3, 6.52)
 d.box('metal', silver, 38.8, corridorY + 2.27, z + 3.13, 2.09, 2.73, .37)
 d.box('glazing', glazing, 38.76, corridorY + 2.44, z + 3.34, 1.35, 1.45, .11)
 d.box('metal', graphite, 38.82, corridorY + 1.08, z + 3.32, .98, .23, .22)
 for (const v of [-1, 1]) {
  d.box('white', ceramic, 33.02, corridorY + 2.83, z + v * 2.41, .15, .16, .42)
  d.box('amber', ceramic, 33.02, corridorY + .06, z + v * 2.41, .15, .16, .42)
 }
 const rng = seeded(19312)
 for (let i = 0; i < 12; i++) {
  const tint = i % 4 === 0 ? 0x8e7960 : i % 3 === 0 ? 0x82745b : silver
  freight(d, 64 + (i % 4) * 5.3, .21 + (i > 7 ? 2.55 : 0), 43 + Math.floor(i % 8 / 4) * 3.2,
   Math.PI / 2 + (rng() - .5) * .075, tint, 2.43, 4.2)
 }
 utilityPole(d, 58.2, 33.4, 8.19, .45)
 utilityPole(d, 57.4, -27.1, 7.4, -.35)
}

const safetyOrange = 0xc36a31
const rib = 0xa2a397

function boardingTube(d: District, from: Point, to: Point, width: number, ribPitch: number) {
 const [x,y,z] = from
 const length = Math.hypot(to[0] - x, to[2] - z)
 const yaw = Math.atan2(to[2] - z, to[0] - x)
 const local = at(x,z,yaw)
 const box = (u:number, h:number, v:number, w:number, t:number, l:number,
  finish:'shell'|'metal'|'glazing'|'window'|'white'|'amber', color:number) => {
  const [a,b,c] = local(u,y+h,v)
  d.box(finish,color,a,b,c,w,t,l,yaw)
 }
 const section = width / 2
 box(length / 2,.12,0,length,.51,width,'metal',graphite)
 box(length / 2,1.63,0,length - .09,2.95,width - .46,'shell',weathered)
 box(length / 2,3.2,0,length + .12,.29,width -.15,'shell',ceramic)
 for (const sign of [-1,1]) {
  const side = sign * section
  box(length / 2,.48,side,length,.27,.15,'metal',silver)
  box(length / 2,2.88,side,length,.23,.17,'metal',rib)
  box(length / 2,-.26,side * .67,length - .17,.21,.23,'metal',alloy)
  for (let u = .64; u < length - .41; u += ribPitch) {
   const viewSide = side - sign * .07
   box(u,.97,side,.24,1.15,.28,'metal',rib)
   box(u,2.4,side,.22,1.59,.22,'metal',rib)
   d.rod('metal',silver,local(u,y+2.88,side),local(u,y+3.46,side*.73),.16)
   if(sign===1)box(u,3.4,0,.24,.14,width * .73,'metal',silver)
   if (u + .64 > length - .32) continue
   box(u+.4,1.88,viewSide,.69,.79,.18,'glazing',glazing)
   box(u+.4,1.89,viewSide+sign*.106,.43,.48,.052,'window',ceramic)
   box(u+.4,.76,viewSide,.55,.16,.13,'metal',safetyOrange)
  }
  for (let u = 1.15; u < length - .27; u += 3.25) {
   box(u,-.28,side*.72,.87,.15,.25,'metal',graphite)
   box(u,-.372,side*.72,.66,.068,.17,'white',ceramic)
  }
 }
}

export function arrivalsAirbridge(d: District) {
 boardingTube(d,[36.9,8.48,24.6],[41.4,8.48,11.06],4.6,1.14)
 boardingTube(d,[42.09,8.39,11.39],[31.25,8.39,8.18],4.83,1.11)
 boardingTube(d,[31.55,8.34,8.15],[23.25,8.34,8.15],4.74,.94)
 for (const [x,z,y,yaw] of [[41.44,11.15,8.38,.26],[31.29,8.21,8.37,0]]) {
  d.cylinder('metal',graphite,x,z,y-.47,y+3.42,2.4,2.26,14)
  d.cylinder('shell',ceramic,x,z,y+3.14,y+3.61,2.51,2.24,14)
  d.cylinder('metal',alloy,x,z,y-.76,y-.31,1.75,2.21,12)
  d.cylinder('metal',silver,x,z,y+3.58,y+3.82,.81,.65,12)
  d.lamp('amber',x,y+3.92,z,.95,yaw)
 }
 // Deep A-frame, suspended vapour line and the swivelling utility feed.
 for (const z of [6.45,9.85]) {
  d.rod('metal',silver,[36.75,8.18,z],[30.86,5.97,z],.41,.57)
  d.rod('metal',alloy,[30.82,5.97,z],[25.21,8.19,z],.28,.45)
 }
 d.box('metal',graphite,30.9,6.12,8.15,1.69,.75,3.75)
 d.rod('metal',safetyOrange,[33.82,6.22,10.47],[27.83,5.78,12.38],.73,.86)
 d.rod('metal',alloy,[27.83,5.78,12.38],[23.81,6.59,14.58],.56,.68)
 d.rod('metal',silver,[27.77,6.08,12.48],[24.02,6.88,14.63],.21)
 d.cylinder('metal',graphite,27.85,12.38,5.52,6.17,.77,.71,12)
 d.box('metal',safetyOrange,23.61,6.65,14.71,1.28,.68,.94,-.43)
 d.box('amber',ceramic,23.37,6.26,14.83,.57,.134,.43,-.43)
}

// Nested square pressure tunnels. Each section retains an overlap with
// its parent even at maximum travel.
export function boardingStage(i:number){
 const d=new District('Pressure tunnel '+i)
 const w=4.64-i*.18,h=3.98-i*.19
 d.box('shell',weathered,-2.62,10.05,0,6.1,h,w)
 for(let j=0;j<6;j++){
  const x=-5.58+j*.91
  d.box('metal',j===0?safetyOrange:alloy,x,10.05,0,.112,h+.075,w+.075)
  for(const sign of [-1,1]){
   const z=sign*w*.5
   d.box('glazing',glazing,x+.45,10.25,z,.68,.86,.043)
   d.box('window',ceramic,x+.45,10.25,z+sign*.025,.49,.59,.022)
   d.box('metal',ochre,x+.45,9.12,z,.81,.15,.046)
  }
 }
 return d
}

export function telescopingDock() {
 const d = new District('Articulated arrivals docking sleeve')
 const z = 8.15
 boardingTube(d,[25.87,8.4,z],[19.85,8.4,z],4.14,.91)
 d.box('metal',graphite,19.1,10.05,z,2.34,3.67,4.01)
 d.box('metal',safetyOrange,18.05,10.08,z,1.18,3.93,4.53)
 d.box('metal',graphite,17.42,10.12,z,.23,3.23,3.56)
 d.box('glazing',0x1e3337,17.28,10.12,z,.095,2.7,2.88)
 // Flexible seal follows the cone, narrowing toward the upper cabin.
 for(let i=0;i<12;i++){
  const x=17.23-i*.075
  d.box('metal',i%2?graphite:alloy,x,10.08+i*.045,z,.078,2.88-i*.085,2.96-i*.084)
 }
 for (const sign of [-1,1]) {
  const v = z + sign * 2.26
  d.box('metal',ceramic,18.3,11.97,v,1.03,.22,.11)
  d.box('white',ceramic,17.35,11.58,z + sign*1.73,.12,.19,.28)
  d.box('amber',ceramic,17.34,8.68,z + sign*1.71,.13,.21,.31)
  for (let i=0;i<5;i++) {
   const u=18.43+(i%2)*.07
   d.rod('metal',graphite,[u,8.77+i*.3,v+sign*.016],[u+.36,8.96+i*.3,v+sign*.016],.073,.028)
  }
 }
 d.box('metal',alloy,19.2,12.1,z,3.55,.21,4.8)
 return d
}

export const runwayGantryFeet = [{x:-36.1,z:-73.2,radius:4.15,height:26.8},{x:41.8,z:-73.2,radius:3.85,height:29.9}] as const

export function runwayGantry(d: District) {
 const z = -73.2, y = 14.8
 const [west,east] = runwayGantryFeet
 for (const {x,height} of runwayGantryFeet) {
  const westTower = x < 0
  const base = westTower ? 0 : 11.59
  const w = westTower ? 3.7 : 3.1
  if (westTower) d.box('shell',weathered,x,.32,z,7.36,.74,8.8)
  else d.box('shell',alloy,x,base,z,7.1,.56,6.55)
  for (const side of [-1,1]) {
   for (const sign of [-1,1]) {
    const u = x + w * .5 * sign, v = z + w * .5 * side
    d.rod('metal',silver,[u,base+.24,v],[u,height-1.42,v],.27,.33)
   }
   for (let h=base+.48;h<height-2.9;h+=3.21) {
    const v = z + w * .5 * side
    d.rod('metal',alloy,[x-w*.5,h,v],[x+w*.5,h+2.98,v],.16,.22)
    d.rod('metal',rib,[x+w*.5,h,v],[x-w*.5,h+2.98,v],.16,.22)
    d.rod('metal',silver,[x-w*.5,h,v],[x+w*.5,h,v],.23,.20)
    d.rod('metal',rib,[x+w*.5*side,h,z-w*.5],[x+w*.5*side,h+2.98,z+w*.5],.17,.20)
   }
  }
  const ledge=height-1.25
  d.box('shell',ceramic,x,ledge,z,5.24,.46,5.1)
  d.box('metal',graphite,x,ledge+.62,z,3.47,1.08,3.63)
  d.box('window',ceramic,x,ledge+.62,z+1.84,2.02,.52,.11)
  d.lamp('red',x+.94,height,z,1.16)
  d.lamp('white',x-1.7,y-.43,z+2.5,1.24)
 }
 const span = east.x - west.x
 const centre = (east.x + west.x) * .5
 truss(d,centre,z,0,span,4.86,y,false)
 d.box('metal',alloy,centre,y +3.33,z,span-3.3,.28,4.5)
 for (const side of [-1,1]) {
  d.rod('metal',silver,[west.x,y+3.75,z+side*2.35],[east.x,y+3.75,z+side*2.35],.16)
  for (let x=west.x+1.9;x<east.x-1.2;x+=3.8) {
   d.box('metal',silver,x,y+3.64,z+side*2.35,.124,.68,.125)
   if (side>0) d.box('amber',ceramic,x,y+.52,z+2.46,1.21,.17,.13)
  }
 }
 for (const x of [-21.2,-4.4,11.78,28.27]) {
  d.box('metal',graphite,x,y-.63,z+1.39,2.54,.48,1.75)
  d.box('white',ceramic,x,y-.91,z+1.39,1.99,.138,1.13)
  d.box('metal',safetyOrange,x,y+1.28,z+2.57,1.92,.59,.22)
 }
 // The raised cable carriers leave the landing lane below clear.
 d.rod('metal',alloy,[west.x,24.1,z-1.1],[-13.7,y+3.33,z-1.1],.23)
 d.rod('metal',alloy,[east.x,27.3,z-1.1],[16.8,y+3.33,z-1.1],.23)
 d.rod('metal',silver,[west.x,23.4,z+1.5],[-13.7,y+3.4,z+1.5],.14)
 d.rod('metal',silver,[east.x,26.8,z+1.5],[16.8,y+3.4,z+1.5],.14)
 utilityPole(d,-31.9,-80.6,12.8,.18)
 utilityPole(d,28.9,-81.4,12.0,-.22)
}
