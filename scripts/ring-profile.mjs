// Rebuild the one-dimensional radial profiles. Radii are in kilometres
// from the centre of each planet. Sources for the observed boundaries:
// https://pds-rings.seti.org/saturn/saturn_rings_table.html
// https://pds-rings.seti.org/uranus/uranus_rings_table.html
// https://pds-rings.seti.org/neptune/neptune_rings_table.html
// https://pds-rings.seti.org/jupiter/jupiter_rings_table.html
// Saturn's fine structure uses the Solar System Scope 8k Saturn ring
// alpha map, CC BY 4.0, https://www.solarsystemscope.com/textures/ .
import sharp from 'sharp'
import bounds from '../src/view/ring-bounds.json' with {type:'json'}
const source=await sharp('checks/raw/8k_saturn_ring_alpha.png').extract({left:0,top:250,width:8192,height:1}).raw().toBuffer()
const sat=x=>Math.max(0,Math.min(1,x))
const bell=(r,center,w)=>Math.exp(-.5*((r-center)/w)**2)
const band=(r,inner,outer,fade=1)=>sat((r-inner)/fade)*sat((outer-r)/fade)
const landmarks=[[66900,0],[74491,605],[91975,2560],[117500,5489],[122050,6000],[133590,7340],[136770,7713],[140220,8117],[142000,8191]]
function saturn(r){
 let k=1
 while(landmarks[k][0]<r)k++
 const [a,i]=landmarks[k-1],[b,j]=landmarks[k]
 const index=4*Math.max(0,Math.round(i+(r-a)*(j-i)/(b-a)))
 const density=source[index+3]/255
 const value=(source[index]*.34+source[index+1]*.54+source[index+2]*.12)/151
 let tau=.006*band(r,66900,74491,1900)
 if(r>=74491&&r<91975)tau=.025+.55*density**2.5
 if(r>=91975&&r<117500)tau=.24+3.1*density**6
 if(r>=117500&&r<122050)tau=.008+.48*density**3.8
 if(r>=122050&&r<136770)tau=.16+1.18*density**3
 for(const [a,b] of [[77748,77926],[87343,87610],[133420,133745],[136505,136547]])tau*=1-.985*band(r,a,b,8)
 tau+=.75*band(r,87480,87539)+.32*bell(r,140220,45)+.016*bell(r,140160,210)
 return [tau,.20+.82*value,sat(.42+(source[index]-source[index+2])*.021)]
}
// Retain the locations and ordering of the narrow rings. The display
// widens the faintest strands and enhances dust for visibility at map scale.
const narrow={
 uranus:[[41837,22,.20],[42234,22,.24],[42571,22,.23],[44718,46,.42],[45661,45,.29],
  [47176,31,.27],[47627,43,.42],[48300,44,.48],[50024,19,.17],[51149,78,.95]],
 neptune:[[53200,90,.18],[57200,165,.029],[61953,36,.045],[62933,78,.29]]
}
function sample(id,r){
 if(id==='saturn')return saturn(r)
 if(id==='jupiter'){
  const tau=.003*band(r,100000,122400,8000)+.012*band(r,122400,129100,480)+.002*band(r,129100,181350,20000)
  return [tau,.49,.89]
 }
 let tau=id==='uranus'?.011*bell(r,39600,890)+.005*band(r,38000,51100,540):
   .012*bell(r,42000,650)+.014*band(r,53200,57200,230)
 for(const [at,w,t] of narrow[id])tau+=t*bell(r,at,w)
 return [tau,.64,.08]
}
for(const [id,[inner,outer]] of Object.entries(bounds)){
 const width=id==='saturn'?4096:2048,data=Buffer.alloc(3*width)
 for(let i=0;i<width;i++){
  const [tau,light,tint]=sample(id,inner+(outer-inner)*(i+.5)/width)
  // Three independent data channels avoid premultiplied-alpha artefacts.
  data[3*i]=Math.round(255*(1-Math.exp(-tau)))
  data[3*i+1]=Math.round(255*sat(light))
  data[3*i+2]=Math.round(255*sat(tint))
 }
 await sharp(data,{raw:{width,height:1,channels:3}}).png().toFile('public/maps/'+id+'-rings.png')
}
