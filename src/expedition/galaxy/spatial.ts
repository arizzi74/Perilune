import {LIGHT,cross,pole,v,type V} from '../../sim/math'

// A synthetic disk, in light years. X points toward Sol, Z toward galactic
// longitude 90°, Y toward the north galactic pole. The surface density is
// illustrative. Arm membership and locations are not Gaia measurements.
export const SUN=v(26500,57,0),GALAXY_RADIUS=51200,SYSTEM_COUNT=100_000_000_000
export const lightYear=LIGHT*31557600
const Y=pole(192.85948,27.12825),Z=cross(Y,pole(266.4051,-28.936175)).normalize(),X=cross(Y,Z)
// Direction cosines only. A distant observer's sight lines use the same
// axes as chart positions, without the translation to the Sun.
export const chartDirection=(ray:V)=>v(ray.dot(X),ray.dot(Y),ray.dot(Z))
export const inertialDirection=(ray:V)=>X.clone().multiplyScalar(ray.x).addScaledVector(Y,ray.y).addScaledVector(Z,ray.z)
export const toInertial=(p:V)=>X.clone().multiplyScalar(p.x-SUN.x).addScaledVector(Y,p.y-SUN.y).addScaledVector(Z,p.z).multiplyScalar(lightYear)
export const fromInertial=(p:V)=>v(p.dot(X),p.dot(Y),p.dot(Z)).divideScalar(lightYear).add(SUN)

// The original 32-bit stream defines the spatial index and architecture.
// Keep it stable so existing addresses and body IDs always resolve.
export function hash(address:number,salt=0){
 let n=(address|0)^Math.imul(Math.floor(address/4294967296),0x9e3779b9)^Math.imul(salt,0x68e31da4)
 n=Math.imul(n^(n>>>16),0x7feb352d)
 n=Math.imul(n^(n>>>15),0x846ca68b)
 return (n^(n>>>16))>>>0
}
export const unit=(id:number,salt:number)=>(hash(id,salt)+.5)/4294967296
export const validAddress=(n:number)=>Number.isSafeInteger(n)&&n>=1&&n<=SYSTEM_COUNT
export function stream(id:number,salt:number){
 let state=hash(id,salt)
 return ()=>{
  state=(state+0x6d2b79f5)|0
  let t=Math.imul(state^(state>>>15),1|state)
  t^=t+Math.imul(t^(t>>>7),61|t)
  return ((t^(t>>>14))>>>0)/4294967296
 }
}

// Use a pair of independently advanced generators to retain all 37
// address bits. Folding high and low words into a single 32-bit seed
// would repeat the exact physical realization in distant cells.
export function detailStream(id:number,salt:number){
 const lo=stream(id>>>0,salt)
 const hi=stream(Math.floor(id/4294967296),salt+139)
 return ()=>{
  const u=lo()+hi()
  return u>=1?u-1:u
 }
}

const size=512,width=GALAXY_RADIUS*2/size,tiles=16,step=width/tiles,plane=tiles*tiles
let ends:Float64Array,heights:Float32Array
const sq=(x:number)=>x*x
const angle=.46,ca=Math.cos(angle),sa=Math.sin(angle)
export function armAngle(r:number){
 return angle+3.68*Math.log(Math.max(.45,r/9200))+.09*Math.sin(r*.00039)
}
export function density(x:number,z:number){
 const r=Math.hypot(x,z)
 if(r>GALAXY_RADIUS)return 0
 const phase=Math.atan2(z,x)-armAngle(r)
 const u=x*ca+z*sa,w=z*ca-x*sa
 const bar=4.4*Math.exp(-sq(u/7900)-sq(w/2350))+9*Math.exp(-sq(r/2650))
 const strength=Math.min(1,Math.max(0,(r-6500)/5000))
 const arms=(.72+.28*Math.cos(phase*2))*Math.exp(-sq(Math.sin(2*phase)*3.25))
 const spur=Math.exp(-sq((x-26000-.16*z)/1300)-sq(z/6800))
 return bar+Math.exp(-r/9900)*(.74+3.9*strength*arms+2*spur)
}

// Prefix counts give each 200 ly cell its share of the population. Only
// these counts are stored, never an array of individual stars.
function index(){
 if(ends)return
 ends=new Float64Array(size*size+1)
 heights=new Float32Array(size*size)
 let sum=0
 for(let j=0,k=0;j<size;j++)for(let i=0;i<size;i++,k++){
  const x=(i+.5-size/2)*width,z=(j+.5-size/2)*width
  const d=density(x,z),r=Math.hypot(x,z)
  sum+=Math.round(d*1e6)
  ends[k+1]=sum
  heights[k]=159+620*Math.exp(-sq(r/6400))+70*sq(r/GALAXY_RADIUS)
 }
 for(let k=1;k<ends.length;k++)ends[k]=Math.round(ends[k]/sum*SYSTEM_COUNT)
}
function cell(n:number){
 let i=0,j=size*size
 while(j-i>1){
  const k=(i+j)>>>1
  if(n<ends[k])j=k
  else i=k
 }
 return i
}
function locate(n:number,k:number,out:V){
 const i=n-ends[k],tile=i%plane,rank=Math.floor(i/plane)
 const count=Math.ceil((ends[k+1]-ends[k]-tile)/plane)
 const q=(rank+unit(n,3))/count
 return out.set(
  (k%size-size/2)*width+(tile%tiles+unit(n,1))*step,
  heights[k]*Math.log(q/(1-q)),
  (Math.floor(k/size)-size/2)*width+(Math.floor(tile/tiles)+unit(n,2))*step)
}
export function position(address:number,out=v()){
 if(!validAddress(address))throw new RangeError('Choose a system address between 1 and '+SYSTEM_COUNT+'.')
 index()
 const n=address-1
 return locate(n,cell(n),out)
}

// Each 12.5 ly column is sorted by height, stratified across a logistic
// vertical profile. Inverting it avoids searching a whole galactic sector.
function column(tx:number,tz:number,y:number,visit:(n:number,rank:number,count:number,k:number)=>void){
 if(tx<0||tz<0||tx>=tiles*size||tz>=tiles*size)return
 const k=Math.floor(tx/tiles)+Math.floor(tz/tiles)*size
 const n=ends[k]+tx%tiles+(tz%tiles)*tiles,count=Math.ceil((ends[k+1]-n)/plane)
 if(count<=0)return
 const rank=Math.min(count-1,Math.floor(count/(1+Math.exp(-y/heights[k]))))
 visit(n,rank,count,k)
}
export function nearAddress(p:V,maxDistance=Infinity){
 if(!Number.isFinite(p.x+p.y+p.z)||Math.hypot(p.x,p.z)>GALAXY_RADIUS+width||Math.abs(p.y)>40000)return
 index()
 const tx=Math.floor((p.x+GALAXY_RADIUS)/step),tz=Math.floor((p.z+GALAXY_RADIUS)/step)
 const point=v()
 let closest:number|undefined,best=sq(maxDistance)
 function scan(n:number,rank:number,count:number,k:number){
  for(const sign of [-1,1]){
   for(let i=sign<0?rank-1:rank;i>=0&&i<count;i+=sign){
    const j=n+i*plane
    locate(j,k,point)
    if(sq(point.y-p.y)>best)break
    const d=p.distanceToSquared(point)
    if(d<best){best=d;closest=j+1}
   }
  }
 }
 for(let r=0;r<=24&&sq(Math.max(0,r-1)*step)<=best;r++){
  for(let i=-r;i<=r;i++){
   column(tx+i,tz-r,p.y,scan)
   if(r)column(tx+i,tz+r,p.y,scan)
   if(i>-r&&i<r){column(tx-r,tz+i,p.y,scan);column(tx+r,tz+i,p.y,scan)}
  }
 }
 return closest
}

// A bounded sample for a 3D neighborhood. The innermost chart resolves
// individual stars. A wider chart draws a deterministic subset.
export function neighborhood(p:V,radius:number,limit:number,seed=0){
 index()
 const streamAt=stream(seed,35)
 const point=v(),result:number[]=[]
 const dx=2*radius/step,columns=Math.ceil(dx)**2
 const visit=(n:number,_rank:number,count:number,k:number)=>{
  const fraction=(y:number)=>count/(1+Math.exp(-y/heights[k]))
  const first=Math.floor(fraction(p.y-radius)),last=Math.min(count,Math.ceil(fraction(p.y+radius)))
  const total=last-first
  if(total<=0)return
  const stride=Math.max(1,total*columns/limit)
  for(let i=first;i<last;i+=stride){
   const j=n+Math.floor(i+streamAt()*Math.min(stride,last-i))*plane
   if(locate(j,k,point).distanceToSquared(p)<=radius*radius)result.push(j+1)
  }
 }
 const baseX=(p.x+GALAXY_RADIUS-radius)/step,baseZ=(p.z+GALAXY_RADIUS-radius)/step
 if(columns<=limit){
  for(let x=Math.floor(baseX);x<=baseX+dx;x++)for(let z=Math.floor(baseZ);z<=baseZ+dx;z++)column(x,z,p.y,visit)
 }else{
  // Resolve broad views directly by cumulative cell count, avoiding a
  // quadratic scan of the millions of columns under the whole disk.
  const lo=Math.max(0,Math.floor(baseX/tiles)),hi=Math.min(size-1,Math.floor((baseX+dx)/tiles))
  const from=Math.max(0,Math.floor(baseZ/tiles)),to=Math.min(size-1,Math.floor((baseZ+dx)/tiles))
  let total=0
  for(let z=from;z<=to;z++)total+=ends[z*size+hi+1]-ends[z*size+lo]
  const stride=Math.max(1,total/limit)
  for(let z=from;z<=to;z++){
   const stop=ends[z*size+hi+1]
   for(let i=ends[z*size+lo];i<stop;i+=stride){
    const n=Math.floor(i+streamAt()*Math.min(stride,stop-i))
    if(locate(n,cell(n),point).distanceToSquared(p)<=radius*radius)result.push(n+1)
   }
  }
 }
 return result
}
export const addressLabel=(n:number)=>'MW-'+String(n).padStart(11,'0').replace(/\B(?=(\d{3})+(?!\d))/g,'-')
export function parseAddress(value:string){
 if(/^\d+\s+\d+\s+\d+$/.test(value.trim()))return
 const clean=value.trim()
 const raw=clean.replace(/^mw[ -]?/i,'')
 // A comma-separated triplet without the MW prefix is a coordinate.
 const grouped=/^\d{1,3}(?:,\d{3})+$/.test(raw)&&(raw!==clean||raw.split(',').length!==3)
 const digits=grouped?raw.replaceAll(',',''):raw.replace(/(?<=\d)[ -](?=\d)/g,'')
 const id=Number(digits)
 return /^\d+$/.test(digits)&&validAddress(id)?id:undefined
}
export const coordinates=(p:V)=>[p.x,p.z,p.y].map(n=>Number(n.toFixed(2))).join(', ')
// Display conventional X, Y, Z in the chart. The engine is Y-up.
export function parseCoordinates(value:string){
 const parts=value.trim().split(/(?:\s*,\s*|\s*\/\s*|\s+)/)
 if(parts.length!==3||!parts.every(s=>/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(s)))return
 const [x,z,y]=parts.map(Number)
 return nearAddress(v(x,y,z))
}
