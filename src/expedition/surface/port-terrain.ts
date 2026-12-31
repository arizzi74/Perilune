import type {PortFlight} from '../../imperium/approach'
import {groundHeight} from '../../imperium/terrain'
import type {PortTerrain} from '../../view/imperium/terrain-grid'

// The renderer samples the analytical relief on a non-uniform grid. Beyond
// the apron a crest can be tens of metres above or below the actual triangle.
// Borrow the position buffers already in use for this particular landing.
// No second copy of the chart, terrain generation or Three.js dependency.
type Tiles=PortTerrain['tiles']
type Patch={x0:number,x1:number,z0:number,z1:number,width:number,height:number,p:Float32Array}
type Chart={tiles:Tiles,patches?:Patch[],last?:Patch}
const charts=new WeakMap<PortFlight,Chart>()

export function registerPortSurface(port:PortFlight,terrain:PortTerrain){
 if(charts.get(port)?.tiles!==terrain.tiles)charts.set(port,{tiles:terrain.tiles})
}

function patches(tiles:Tiles){
 return tiles.map(({geometry:g})=>{
  const p=g.getAttribute('position').array as Float32Array
  // Each tile's first triangle is [0, row stride, 1].
  const width=g.getIndex()!.getX(1),height=p.length/(3*width)
  return {x0:p[0],x1:p[p.length-3],z0:p[2],z1:p[p.length-1],width,height,p}
 })
}
function inside(tile:Patch,x:number,z:number){
 return tile.x0<=x&&x<=tile.x1&&tile.z0<=z&&z<=tile.z1
}
function lower(p:Float32Array,start:number,stride:number,n:number,x:number){
 let i=0,k=n-1
 while(i+1<k){
  const mid=(i+k)>>1
  if(p[start+mid*stride]<=x)i=mid
  else k=mid
 }
 return i
}

// Input and output use the primary port's coordinates and altitude datum,
// exactly like groundHeight. Ship, rover and suit apply curvature once.
export function portSurface(port:PortFlight,x:number,z:number){
 const chart=charts.get(port)
 if(chart?.tiles.length){
  let tile=chart.last
  if(!tile||!inside(tile,x,z)){
   chart.patches??=patches(chart.tiles)
   tile=chart.last=chart.patches.find(t=>inside(t,x,z))
  }
  if(tile){
   const {p,width,height}=tile,stride=3*width
   const i=lower(p,0,3,width,x),j=lower(p,2,stride,height,z)
   const k=i*3+j*stride
   const u=(x-p[k])/(p[k+3]-p[k]),w=(z-p[k+2])/(p[k+stride+2]-p[k+2])
   const b=p[k+stride+1],d=p[k+4]
   const y=u+w<=1?(1-u-w)*p[k+1]+w*b+u*d:
    (1-u)*b+(u+w-1)*p[k+stride+4]+(1-w)*d
   return y+(x*x+z*z)/(2*port.r)
  }
 }
 return groundHeight(x,z,port.world)
}
