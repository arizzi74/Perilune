import {cross,seeded,TAU,v} from '../sim/math'

// The opening colony doubles seven times. Entire streams follow it, so
// switching to the shorter mobile draw never leaves a half-built formation.
export const COLONY=128, STREAM=160
export const SWARM_LOW=COLONY+16*STREAM, SWARM_FULL=COLONY+48*STREAM
export const FIRST_STREAM=.127
const goldenAngle=TAU*(3-Math.sqrt(5))*.5

/** Body-fixed initial conditions. Reconstruction is a function of time alone,
 * so coasting, time acceleration and replay all produce the same formation. */
export function swarmSeeds(){
 const rand=seeded(0x122601),source=new Float32Array(SWARM_FULL*4),
       course=new Float32Array(SWARM_FULL*4),life=new Float32Array(SWARM_FULL*4)
 for(let i=0;i<COLONY;i++){
  const k=Math.ceil(Math.log2(i+1)),parent=4*(i-(1<<Math.max(0,k-1)))
  const theta=i*goldenAngle,r=i ? .154+Math.sqrt(i)*.054 : 0
  // Each daughter starts at the location of its parent. The negative fourth
  // coordinate identifies these seeds for the close fly-by in the vertex pass.
  source.set([r*Math.cos(theta),r*Math.sin(theta),i?source[parent]:0,-1],i*4)
  course.set([i?source[parent+1]:0,k,0,0],i*4)
  life.set([k*.027,.32+.082*rand(),.318*Math.pow(.768,k),rand()],i*4)
 }
 const origin=v(-.943,.315,-.108).normalize(),east=cross(origin,v(0,1)).normalize(),north=cross(east,origin)
 const site=v(),tangent=v()
 for(let i=COLONY;i<SWARM_FULL;i+=STREAM){
  const lane=(i-COLONY)/STREAM
  const crossing=lane%4===0||lane%9===3
  const originAngle=crossing?(lane%8===0?-1.18:-2.72):lane%3===2?Math.PI:0
  const incline=lane*goldenAngle+.33,start=originAngle+(rand()-.5)*(crossing ? .73 : 1.6)
  const heading=east.clone().multiplyScalar(Math.cos(incline)).addScaledVector(north,Math.sin(incline))
  // Offset each plane's node. Without this tilt all inclinations would
  // converge on a single point directly underneath the opening orbit.
  const tilt=crossing?(.075+rand()*.205)*(lane%8===0?-1:1):.33+1.01*rand()
  const node=origin.clone().applyAxisAngle(heading,tilt)
  const pole=cross(node,heading)
  const delay=FIRST_STREAM+rand()*.243,alt=.15+.47*rand(),size=.024+rand()*.036
  const sweep=3.45+rand()*2.75,finish=Math.max(delay+.33,.551+rand()*.191)
  for(let j=0;j<STREAM;j++){
   const k=(i+j)*4,t=(j+rand())/STREAM,spread=.003+.056*t*t
   const phase=start+(rand()-.5)*spread+.003*Math.sin(t*23+lane)
   site.copy(node).applyAxisAngle(pole,phase).addScaledVector(pole,(rand()-.5)*spread).normalize()
   tangent.crossVectors(pole,site).normalize()
   source.set([site.x,site.y,site.z,sweep+.073*(rand()-.5)],k)
   course.set([tangent.x,tangent.y,tangent.z,alt+(rand()-.5)*spread],k)
   const scale=rand(),height=size*(.24+.78*scale**3)+(crossing ? .106*scale**52 : 0)
   life.set([delay+.173*t,finish+.176*t,height,rand()],k)
  }
 }
 return {source,course,life}
}
