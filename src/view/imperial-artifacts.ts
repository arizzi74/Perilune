import {
 ACESFilmicToneMapping,AmbientLight,Box3,BufferGeometry,Color,CylinderGeometry,DataTexture,DoubleSide,PlaneGeometry,
 DirectionalLight,DodecahedronGeometry,EquirectangularReflectionMapping,ExtrudeGeometry,Group,
 LatheGeometry,MathUtils,Mesh,MeshStandardMaterial,PerspectiveCamera,RepeatWrapping,
 Scene,Shape,SphereGeometry,SRGBColorSpace,TorusGeometry,Vector2,Vector3,WebGLRenderer
} from 'three'
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js'
import type {ImperiumWorld} from '../imperium/worlds'

const turn=2*Math.PI
type Finish=MeshStandardMaterial

function serial(id:string){
 let number=0
 for(const c of id)number=(Math.imul(number,31)+c.charCodeAt(0))>>>0
 return number
}

// A brushed surface in the roughness channel breaks up the reflected strip
// lights. This small, shared map is generated once per object.
function grain(seed:number){
 const n=128,bytes=new Uint8Array(4*n*n)
 const noise=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)>>>24)/255
 for(let y=0;y<n;y++){
  const streak=48*noise()
  for(let x=0;x<n;x++){
   const off=4*(n*y+x)
   bytes[off+1]=130+streak+75*noise()
   bytes[off+3]=255
  }
 }
 const map=new DataTexture(bytes,n,n)
 map.wrapS=map.wrapT=RepeatWrapping
 map.repeat.set(2,2)
 map.needsUpdate=true
 return map
}

// All dimensions are local to the display case. Parts are placed in XYZ,
// with Y up and +Z facing the observer before the initial turn.
export function artifactModel(world:ImperiumWorld){
 const seed=serial(world.id),variant=seed%5
 const roughnessMap=grain(seed)
 const finish=(color:number|string|Color,metalness=.7,roughness=.51)=>new MeshStandardMaterial({
  color,metalness,roughness,roughnessMap
 })
 const gold=finish(0xd49b53,.87,.42),edge=finish(0xffda94,.81,.32)
 const steel=finish(0xa6a7a4,.83,.4),iron=finish(0x48494c,.83),dark=finish(0x1e2228,.65,.66)
 const leather=finish(0x603422,.12,.88),paper=finish(0xd1bb93,.06,.93)
 const tint=new Color(world.color)
 const enamel=finish(tint.clone().multiplyScalar(.52),.4,.28)
 const accent=finish(tint.clone().lerp(new Color(0xffe6c6),.15),.46,.29)
 const oxide=finish(0x99462a,.6,.62)
 const amber=finish(0xffaa44,.28,.3)
 amber.emissive.set(0xfb7d22).multiplyScalar(.7)
 const body=new Group()
 function part(shape:BufferGeometry,mat:Finish,x:number,y:number,z:number){
  const mesh=new Mesh(shape,mat)
  mesh.position.set(x,y,z)
  body.add(mesh)
  return mesh
 }
 function box(w:number,h:number,d:number,x:number,y:number,z:number,m:Finish,r=.025){
  return part(new RoundedBoxGeometry(w,h,d,1,r),m,x,y,z)
 }
 function shaft(r:number,h:number,y:number,m:Finish,r2=r,sides=48,x=0,z=0){
  return part(new CylinderGeometry(r,r2,h,sides),m,x,y,z)
 }
 function disc(r:number,d:number,x:number,y:number,z:number,m:Finish,n=56){
  const p=part(new CylinderGeometry(r,r,d,n),m,x,y,z)
  p.rotation.x=Math.PI/2
  return p
 }
 function ring(r:number,t:number,x:number,y:number,z:number,m:Finish,flat=false){
  const p=part(new TorusGeometry(r,t,10,64),m,x,y,z)
  if(flat)p.rotation.x=Math.PI/2
  return p
 }
 function oval(x:number,y:number,z:number,a:number,b:number,c:number,m:Finish){
  const p=part(new SphereGeometry(1,24,16),m,x,y,z)
  p.scale.set(a,b,c)
  return p
 }
 function around(n:number,place:(angle:number,i:number)=>void){
  for(let i=0;i<n;i++)place(turn*i/n,i)
 }
 function profile(points:number[][],m:Finish,n=48){
  return part(new LatheGeometry(points.map(([x,y])=>new Vector2(x,y)),n),m,0,0,0)
 }
 function ticks(r:number,n:number,z:number,m:Finish){
  around(n,(a,i)=>{
   box(.015,i%4?.05:.11,.023,-r*Math.sin(a),r*Math.cos(a),z,m,.003).rotation.z=a
  })
 }
 function screws(r:number,n:number,z:number){
  around(n,a=>{
   const x=r*Math.cos(a),y=r*Math.sin(a)
   disc(.046,.032,x,y,z,steel,8)
   box(.056,.009,.01,x,y,z+.017,dark,.002).rotation.z=a+seed
  })
 }
 function medallion(){
  const corners=world.id==='kaitain'?64:6+variant
  disc(.93,.18,0,0,0,iron,corners)
  for(const z of [-.09,.09])disc(.9,.05,0,0,z,gold,corners)
  disc(.745,.06,0,0,.115,dark)
  ring(.76,.029,0,0,.143,edge)
  ring(.55,.02,0,0,.15,gold)
  disc(.53,.04,0,0,.15,enamel)
  ticks(.65,48,.15,edge)
  const rays=4+seed%6
  around(rays,a=>{
   box(.102,.38,.09,-.308*Math.sin(a),.308*Math.cos(a),.194,gold).rotation.z=a+.28
  })
  disc(.215,.12,0,0,.21,edge,8)
  const gem=part(new DodecahedronGeometry(.17),accent,0,0,.28)
  gem.material.flatShading=true
  ring(.6,.026,0,0,-.116,iron)
  disc(.32,.08,0,0,-.12,steel,6)
  ring(.112,.04,0,.93,0,gold)
 }
 function thumper(){
  // Long anchor, exposed spring, knurled grip and counterweighted head.
  shaft(.145,.75,-1.23,iron,.012,8)
  shaft(.225,.135,-.835,gold,.152)
  shaft(.138,1.05,-.27,steel)
  for(let i=0;i<8;i++)ring(.147,.034,0,-.73+.067*i,0,iron,true)
  shaft(.2,.07,-.20,edge)
  shaft(.23,.78,.22,dark,.23,12)
  around(12,a=>{
   const x=Math.cos(a)*.223,z=Math.sin(a)*.223
   box(.045,.65,.077,x,.22,z,iron,.012).rotation.y=-a
  })
  for(const y of [-.12,.54,.595])ring(.243,.027,0,y,0,gold,true)
  shaft(.31,.1,.69,steel,.235,12)
  shaft(.324,.19,.828,iron,.324,16)
  shaft(.34,.055,.95,gold)
  shaft(.30,.135,1.03,dark)
  shaft(.37,.13,1.145,iron,.39,16)
  shaft(.34,.069,1.239,gold,.37,16)
  shaft(.28,.067,1.30,steel,.315)
  shaft(.205,.065,1.36,dark,.225)
  shaft(.105,.18,1.47,gold,.122)
  shaft(.154,.062,1.585,edge,.15,12)
  around(12,a=>{
   box(.052,.085,.045,.322*Math.cos(a),.83,.322*Math.sin(a),steel,.008).rotation.y=-a
  })
  for(const sign of [-1,1]){
   const x=sign*.28
   box(.23,.64,.14,x,-.50,0,iron,.045).rotation.z=-sign*.19
   box(.07,.46,.018,x,-.49,.07,gold).rotation.z=-sign*.19
   disc(.056,.04,x,-.67,.074,steel,6)
   box(.065,.30,.15,sign*.339,1.063,0,dark)
  }
  box(.115,.54,.04,0,.23,.26,dark)
  for(let i=0;i<5;i++)box(.068,.042,.024,0,.05+.08*i,.28,i===4?amber:gold,.004)
  body.rotation.z=-.42
 }
 function micrometer(){
  const shape=new Shape()
  shape.absarc(0,0,.937,Math.PI*.42,Math.PI*1.58,false)
  shape.absarc(0,0,.665,Math.PI*1.58,Math.PI*.42,true)
  shape.closePath()
  part(new ExtrudeGeometry(shape,{depth:.20,bevelThickness:.03,bevelSize:.034,bevelSegments:3,curveSegments:36}),iron,0,0,-.1)
  for(const z of [-.13,.13]){
   const inlay=part(new TorusGeometry(.80,.021,8,64,1.12*Math.PI),gold,0,0,z)
   inlay.rotation.z=.44*Math.PI
  }
  for(const s of [-1,1]){
   box(.35,.34,.34,.26,s*.78,0,iron,.051)
   disc(.101,.044,.26,s*.78,.17,steel,8)
   disc(.044,.045,.26,s*.78,.195,dark,6)
  }
  const spindle=(r:number,h:number,y:number,m:Finish)=>shaft(r,h,y,m,r,32,.26)
  spindle(.094,.39,.62,steel)
  spindle(.14,.08,.438,gold)
  spindle(.085,.91,-.61,steel)
  spindle(.14,.08,-.14,gold)
  for(let i=0;i<9;i++)ring(.095,.014,.26,-.53+i*.036,0,iron,true)
  spindle(.19,.41,-1.077,gold)
  spindle(.205,.15,-1.25,steel)
  spindle(.096,.12,-1.376,iron)
  around(18,a=>{
   box(.034,.12,.031,.26+.21*Math.cos(a),-1.25,.21*Math.sin(a),iron,.005).rotation.y=-a
  })
  disc(.31,.38,-.79,0,0,iron)
  disc(.268,.04,-.79,0,.19,gold)
  disc(.226,.04,-.79,0,.211,dark)
  around(20,a=>{box(.012,.036,.009,-.79-.19*Math.sin(a),.19*Math.cos(a),.239,edge).rotation.z=a})
  box(.019,.28,.02,-.79,0,.24,amber).rotation.z=-.75
  disc(.037,.045,-.79,0,.25,steel)
  body.rotation.z=-.28
 }
 function seeds(){
  // Ceramic field capsule with a removable brass grid and individual seeds.
  for(const [w,h,d,z,m] of [
   [1.32,1.92,.345,0,iron],[1.30,1.90,.21,.115,gold],[1.19,1.8,.185,.16,enamel],
   [1.08,1.67,.085,.238,dark]
  ] as const)box(w,h,d,0,0,z,m,.13)
  for(let row=0;row<3;row++)for(const s of [-1,1]){
   const x=.25*s,y=.51*(row-1)
   disc(.217,.034,x,y,.285,steel)
   disc(.198,.04,x,y,.291,leather)
   ring(.2,.02,x,y,.306,edge)
   for(let j=0;j<3;j++){
    const a=turn*j/3+row*.43
    oval(x+.093*Math.cos(a),y+.093*Math.sin(a),.33,.047,.093,.041,j===row?edge:paper).rotation.z=a+.2
   }
  }
  for(const side of [-1,1]){
   for(const y of [-.57,.57])shaft(.066,.37,y,steel,.066,16,side*.67)
   box(.29,.089,.2,0,side*.96,.082,gold)
  }
  body.rotation.z=-.18
 }
 function stamp(){
  box(1.48,.29,1,0,-.77,0,iron,.075)
  box(1.42,.09,.928,0,-.925,0,steel)
  box(1.29,.08,.87,0,-.6,0,oxide)
  shaft(.355,.37,-.395,dark,.587,8)
  shaft(.43,.06,-.2,steel,.4,8)
  shaft(.414,.11,-.11,oxide,.414,8)
  shaft(.61,.89,.377,dark,.42,8)
  shaft(.617,.111,.855,iron,.617,8)
  shaft(.588,.05,.93,steel,.606,8)
  shaft(.46,.036,.968,dark,.48,8)
  around(8,a=>{box(.043,.77,.08,.49*Math.cos(a),.403,.49*Math.sin(a),iron).rotation.set(0,-a,-.207,'YXZ')})
  for(let i=-2;i<=2;i++){
   box(.087,.057,.78-.08*Math.abs(i),i*.238,-.981,0,iron).rotation.y=.17
   box(.062,.102,.016,i*.098,-.772,.5,steel).rotation.z=-.45
  }
  body.rotation.z=.25
 }
 function record(){
  const map=/chart|map|plan|sketch|tracing|landscape/i.test(world.artifact)
  const cover=variant%2?leather:dark
  box(1.46,1.93,.19,0,0,0,cover,.06)
  box(1.36,1.8,.12,0,0,.116,gold,.035)
  box(1.285,1.72,.085,0,0,.153,map?dark:paper,.03)
  for(const s of [-1,1]){
   shaft(.083,1.95,0,steel,.083,24,s*.703)
   for(const y of [-.87,.87])shaft(.097,.109,y,edge,.097,24,s*.703)
  }
  if(map){
   for(let i=0;i<4;i++)ring(.12+i*.101,.008,0,.09,.2,i%2?enamel:edge)
   disc(.065,.014,0,.09,.201,gold)
   for(let i=0;i<7;i++){
    const a=seed*.03+i*1.42
    disc(.023,.016,(.12+(i%4)*.101)*Math.cos(a),.09+(.12+(i%4)*.101)*Math.sin(a),.21,accent)
   }
  }else{
   for(let i=0;i<12;i++){
    const y=.58-i*.097
    const width=.33+.18*Math.cos(seed+i)
    box(width,.015,.006,-.495+width/2,y,.198,iron)
    box(.228,.015,.006,.317,y,.198,i%4?leather:oxide)
   }
  }
  box(.86,.049,.015,0,.712,.201,map?gold:oxide)
  box(.89,.016,.015,0,-.696,.201,map?gold:oxide)
  disc(.185,.078,.426,-.54,.22,oxide,12)
  ring(.122,.013,.426,-.54,.26,gold)
  disc(.064,.036,.426,-.54,.26,gold,6)
  if(world.id==='tleilax'){
   for(const s of [-1,1]){
    box(.138,1.764,.176,s*.719,0,.118,iron)
    for(let i=-3;i<=3;i++)disc(.042,.039,s*.718,i*.224,.21,edge,6)
   }
   box(.542,.144,.146,0,.878,.14,enamel)
  }
  body.scale.set(variant===1?1.2:1,variant===3?.85:1,1)
  body.rotation.z=-.08
 }
 function specimen(){
  const gem=/pearl|soostone|bead|carapace|jewel/i.test(world.artifact)
  const plant=/leaf|curl|frond|bud|root|seed|husk|graft|stalk|cutting|lichen|wood|rind/i.test(world.artifact)
  const frost=world.biome==='ice'
  const mineral=finish(frost?0x89cee8:world.id==='hagal'?0x5dc19b:tint,.39,.27)
  mineral.flatShading=!gem
  shaft(.64,.12,-.84,iron,.72,12)
  shaft(.66,.043,-.773,edge,.66,12)
  shaft(.565,.071,-.72,dark,.52)
  if(gem){
   const pearl=finish(world.id==='buzzell'?0xb3dedb:tint,.52,.193)
   oval(0,-.02,0,.656,.693,.627,pearl).rotation.z=.34
   around(5,a=>{
    const support=box(.068,.37,.09,.477*Math.cos(a),-.56,.477*Math.sin(a),gold)
    support.rotation.set(0,-a,-.62,'YXZ')
   })
   ring(.669,.026,0,-.076,0,gold,true).rotation.z=.3
  }else if(plant){
   shaft(.03,1.55,.085,gold,.052)
   const leaf=finish(world.id==='rossak'?0xb4a7d6:tint.clone().lerp(new Color(0xb5c274),.42),.34,.42)
   for(let i=0;i<6;i++)for(const s of [-1,1]){
    const len=.36-.043*i,y=i*.20-.39
    oval(len*s*.91,y,.014*i,.103,len,.044,i%3===0?accent:leaf).rotation.z=-s*.9
    box(.016,len*1.7,.015,len*s*.95,y,.046+.014*i,gold).rotation.z=-s*.9
   }
   oval(0,.84,0,.104,.217,.067,leaf)
  }else{
   for(let i=-1;i<=1;i++){
    const r=i===0?.34:.24
    const height=i===0?1.325:.50+variant*.08
    const a=-i*.22
    const base=shaft(r,height,-.7+height*.48,mineral,r*.88,6+variant,i*.37,i*.16)
    base.rotation.z=a
    const cap=shaft(.008,.37,base.position.y+(height/2+.18)*Math.cos(a),mineral,r,6+variant,
     base.position.x-(height/2+.18)*Math.sin(a),base.position.z)
    cap.rotation.z=a
   }
   for(let i=0;i<8;i++){
    const a=turn*i/8
    part(new DodecahedronGeometry(.132+.03*Math.sin(i)),iron,.41*Math.cos(a),-.6,.41*Math.sin(a))
   }
  }
 }
 function dial(){
  const lens=/lens|filter|photometer|loupe|sight|projector|lamp|reflector/i.test(world.artifact)
  disc(.82,.39,0,0,0,iron,12)
  disc(.787,.14,0,0,.165,gold)
  disc(.713,.071,0,0,.226,dark)
  disc(.64,.035,0,0,.255,enamel)
  ring(.719,.024,0,0,.265,edge)
  ticks(.551,48,.286,edge)
  screws(.755,6,.24)
  if(lens){
   disc(.457,.057,0,0,.279,dark)
   ring(.404,.031,0,0,.32,steel)
   oval(0,0,.306,.38,.38,.118,accent)
  }else{
   for(const s of [-1,1]){
    const a=s*(.43+.139*variant)
    box(.032,.59,.044,-.19*Math.sin(a),.19*Math.cos(a),.31+.024*s,s<0?amber:steel).rotation.z=a
   }
   disc(.095,.108,0,0,.335,edge)
   disc(.042,.036,0,0,.398,iron)
  }
  shaft(.157,.245,.88,steel,.157,12)
  shaft(.205,.114,.996,gold,.205,16)
  if(world.id==='richese'){
   for(const s of [-1,1]){
    disc(.171,.056,s*.258,-.207,.299,iron)
    ring(.161,.014,s*.258,-.207,.326,steel)
    box(.017,.115,.019,s*.258,-.207,.342,edge).rotation.z=s*.74
   }
  }
  disc(.434,.126,0,0,-.205,iron,10)
  ring(.325,.029,0,0,-.267,steel)
  body.rotation.z=-.35
 }
 function clamp(){
  const knife=/blade|knife|chisel|plane iron|tooth/i.test(world.artifact)
  const hook=/hook|clamp|crampon|latch|tongs|hinge/i.test(world.artifact)
  shaft(.164,1.028,-.424,leather,.164,12)
  for(let i=0;i<10;i++)ring(.167,.02,0,-.832+i*.09,0,i%3?iron:gold,true)
  shaft(.196,.118,-.973,steel,.178,10)
  shaft(.217,.139,.104,gold,.221,8)
  shaft(.122,.427,.343,iron,.162,8)
  if(knife){
   box(.86,.099,.149,0,.366,0,gold)
   shaft(.014,.79,.819,steel,.205,4)
  }else if(hook){
   part(new TorusGeometry(.36,.091,10,38,1.53*Math.PI),steel,0,.843,0)
   shaft(.155,.132,.493,gold,.141,8)
  }else{
   box(.86,.382,.285,0,.659,0,iron)
   for(const s of [-1,1])box(.148,.437,.29,s*.422,.659,0,steel)
   disc(.116,.033,0,.659,.148,gold,6)
   disc(.069,.033,0,.659,.166,dark,6)
  }
  body.rotation.z=-.41
 }
 function wheel(){
  const teeth=12+variant*3
  disc(.73,.375,0,0,0,iron)
  around(teeth,a=>{
   box(.117,.18,.375,-.76*Math.sin(a),.76*Math.cos(a),0,steel).rotation.z=a
  })
  disc(.59,.388,0,0,0,gold)
  disc(.51,.424,0,0,0,dark)
  ring(.41,.026,0,0,.211,edge)
  screws(.45,6,.219)
  disc(.271,.57,0,0,0,steel,8)
  disc(.19,.581,0,0,0,iron)
  disc(.139,.608,0,0,0,dark,6)
 }
 function bowl(){
  profile([[0,-.65],[.38,-.65],[.38,-.58],[.25,-.53],[.26,-.451],[.56,-.31],[.73,-.03],[.805,.417],
   [.843,.455],[.82,.515],[.76,.52],[.731,.412],[.67,.01],[.55,-.198],[.208,-.381],[0,-.381]],variant%2?gold:enamel)
  for(const r of [.796,.778])ring(r,.019,0,r===.796?.37:.29,0,edge,true)
  ring(.354,.032,0,-.59,0,iron,true)
  body.rotation.x=.22
 }
 function clasp(){
  box(1.25,1.47,.24,0,.07,0,dark,.125)
  box(1.184,1.419,.149,0,.081,.094,steel,.069)
  box(1.063,1.298,.122,0,.082,.133,iron,.069)
  for(let row=0;row<3;row++){
   for(const side of [-1,1]){
    box(.483,.126,.074,side*.196,.39-row*.293,.207,row===1?enamel:steel).rotation.z=side*.51
   }
  }
  for(const x of [-.33,.33]){
   ring(.173,.046,x,-.725,0,steel)
   box(.157,.29,.097,x,-.536,.186,gold)
   disc(.046,.039,x,-.545,.24,iron,6)
   ring(.135,.039,x,.824,0,iron)
  }
 }
 function boot(){
  const short=world.id==='jervish'
  const hide=short?enamel:leather
  box(1.79,.154,.716,0,-.58,0,dark,.082)
  box(1.7,.109,.714,0,-.48,0,hide,.05)
  for(let i=0;i<8;i++)box(.123,.057,.574,-.7+i*.2,-.68,0,iron)
  oval(-.37,-.34,0,.532,.253,.367,hide)
  oval(.27,-.245,0,.596,.334,.36,hide)
  if(!short){
   shaft(.399,.975,.24,hide,.36,32,.42)
   shaft(.425,.129,.728,dark,.428,36,.42)
   shaft(.406,.071,.822,hide,.413,36,.42)
   shaft(.327,.077,.823,dark,.328,36,.42)
   for(let i=0;i<5;i++){
    const y=.054+i*.127
    ring(.393,.023,.42,y,0,i===2?gold:iron,true)
    disc(.032,.026,.172,y,.309,edge)
   }
  }else{
   ring(.226,.046,.366,.083,0,gold,true).scale.set(1.56,1,1)
  }
  for(let i=0;i<4;i++)box(.072,.048,.566,-.293+i*.103,-.126+i*.047,0,paper,.022).rotation.z=.22
  body.rotation.y=.27
 }
 function pennant(){
  const cloth=new PlaneGeometry(1.25,1.022,20,12)
  const pos=cloth.attributes.position
  for(let i=0;i<pos.count;i++){
   const x=pos.getX(i),y=pos.getY(i),f=(x+.625)/1.25
   pos.setXYZ(i,x,y*(1-f*.80)-.075*Math.sin(f*5),.209*f*Math.sin(7*f+variant))
  }
  cloth.computeVertexNormals()
  enamel.side=DoubleSide
  part(cloth,enamel,.134,.394,0)
  shaft(.046,2.025,0,iron,.033,20,-.525)
  for(const y of [-.11,.391,.914])shaft(.075,.12,y,gold,.075,24,-.525)
  oval(-.525,1.056,0,.089,.147,.089,edge)
  body.rotation.z=-.135
 }
 function vane(){
  shaft(.071,1.87,0,steel,.086)
  for(const y of [-.88,-.792,.11,.44,.786])shaft(.125,.053,y,gold)
  const rotor=world.id==='ven'
  if(rotor){
   for(const a of [-.22,1.8,3.8]){
    const x=Math.cos(a),z=Math.sin(a)
    box(.73,.043,.058,x*.364,.122,z*.364,steel).rotation.y=-a
    oval(x*.72,.122,z*.72,.167,.172,.23,enamel)
   }
  }
  box(1.69,.048,.062,0,.62,0,gold)
  box(.36,.34,.026,.61,.62,0,enamel).rotation.z=.23
  for(const s of [-1,1])box(.361,.039,.037,-.72,.62+s*.095,0,edge).rotation.z=.54*s
  shaft(.17,.395,-.48,iron,.189,10)
  body.rotation.z=.19
 }
 function visor(){
  const frame=(r:number,h:number,y:number,m:Finish)=>{
   m.side=DoubleSide
   part(new CylinderGeometry(r,r-.023,h,30,1,true,-1.46,2.92),m,0,y,0)
  }
  frame(.91,.17,.285,iron)
  frame(.89,.377,.027,enamel)
  frame(.907,.062,-.14,gold)
  frame(.897,.018,.201,edge)
  for(const s of [-1,1]){
   box(.126,.66,.184,s*.89,.027,.085,steel)
   disc(.063,.032,s*.89,.207,.185,gold,6)
  }
  box(.119,.36,.15,0,-.057,.875,iron)
  body.rotation.x=.21
 }
 function plaque(){
  const number=/number/i.test(name)
  const label=number?1.77:1.41
  box(label,1.19,.114,0,0,0,iron,.055)
  box(label-.055,1.12,.071,0,0,.051,gold,.029)
  box(label-.133,1.039,.078,0,0,.069,enamel,.029)
  for(const x of [-1,1])for(const y of [-1,1]){
   disc(.041,.032,x*(label/2-.15),y*.427,.11,steel,6)
  }
  if(number){
   const strokes=[63,6,91,79,102,109,125,7,127,111]
   for(let col=0;col<3;col++){
    const mask=strokes[Math.floor(seed/(10**col))%10]
    const x=.433*(col-1)
    for(let i=0;i<7;i++){
     if(!(mask&(1<<i)))continue
     const vertical=i%3!==0
     const dx=i===1||i===2?.145:i===4||i===5?-.145:0
     const y=[.322,.158,-.158,-.322,-.158,.158,0][i]
     box(vertical?.046:.27,vertical?.281:.046,.039,x+dx,y,.122,edge)
    }
   }
  }else{
   for(let i=0;i<4+variant;i++){
    const x=i*.101-.35
    box(.065,.485+.145*Math.sin(i+variant),.049,x,0,.125,i%2?edge:steel).rotation.z=-.22
   }
  }
  body.rotation.z=-.112
 }
 function spool(){
  const roller=/roller|drum|bellows|spool/i.test(name)
  const wire=/spool|bellows|spring/i.test(name)
  const r=roller?.52:.18
  shaft(r,1.338,0,wire?iron:enamel)
  for(const sign of [-1,1]){
   shaft(r+.097,.085,sign*.666,steel)
   shaft(.117,.246,sign*.788,iron,.119,8)
   shaft(.129,.084,sign*.916,gold)
  }
  if(wire){
   for(let j=0;j<20;j++)ring(r,.033,0,.603-j*.063,0,j%6?steel:gold,true)
  }else{
   for(let j=0;j<14;j++){
    const w=j%4?.25:.14
    box(w,.022,.021,w*.5-.074,.588-j*.09,r,edge,.003)
   }
  }
  body.rotation.z=-.54
 }
 function collar(){
  const n=variant+3
  ring(.65,.12,0,0,0,world.id==='dur'?iron:gold)
  ring(.65,.026,0,0,.119,edge)
  around(n,a=>{
   disc(.138,.285,-.64*Math.sin(a),.64*Math.cos(a),0,iron,8)
   disc(.095,.315,-.64*Math.sin(a),.64*Math.cos(a),0,accent,6)
  })
 }
 function key(){
  ring(.352,.066,0,.535,0,gold)
  shaft(.071,1.15,-.389,iron,.096,9)
  for(const y of [.179,.066,-.561])shaft(.124,.062,y,gold)
  for(let i=0;i<3;i++)box(.195+(i===2?.12:0),.09,.106,.112,-.677-.122*i,0,steel)
  body.rotation.z=.384
 }
 function comb(){
  box(1.638,.228,.255,0,.054,0,iron)
  for(let i=-5;i<=5;i++){
   shaft(.034,.49,-.277,i%3?steel:edge,.013,8,i*.142)
  }
  box(1.23,.145,.153,0,.23,0,leather)
  for(const x of [-.66,.66])disc(.071,.064,x,.055,.135,gold,6)
  body.rotation.z=.24
 }
 function sampleBlock(){
  const core=/core|growth rings|disk|wafer/i.test(name)
  if(core){
   for(let i=0;i<12;i++){
    const m=i%3?accent:i%2?paper:enamel
    shaft(.43,.147,i*.147-.81,m,.43,32)
   }
   for(const y of [-.825,.825])shaft(.455,.092,y,iron)
   body.rotation.z=.331
  }else{
   const rock=new DodecahedronGeometry(.841,1)
   const pos=rock.attributes.position
   for(let i=0;i<pos.count;i++){
    const x=pos.getX(i),y=pos.getY(i),z=pos.getZ(i)
    const s=1+Math.sin(x*11+y*17+z*13+seed)*.067
    pos.setXYZ(i,x*s,y*s*.748,z*s)
   }
   rock.computeVertexNormals()
   const stone=finish(tint.clone().multiplyScalar(.674),.21,.88)
   stone.flatShading=true
   part(rock,stone,0,.103,0)
   shaft(.45,.17,-.457,iron,.56,10)
   shaft(.567,.055,-.56,gold,.582,10)
   around(5,a=>{
    const support=box(.041,.352,.048,.49*Math.cos(a),-.336,.49*Math.sin(a),edge)
    support.rotation.set(0,-a,-.62,'YXZ')
   })
  }
 }
 const name=world.artifact
 switch(world.id){
  case 'arrakis':thumper();break
  case 'ix':micrometer();break
  case 'caladan':case 'chapterhouse':seeds();break
  case 'giedi':stamp();break
  case 'salusa':clasp();break
  default:
   if(/desert boot|slipper/i.test(name))boot()
   else if(/pennant|wind sock/i.test(name))pennant()
   else if(/wind rose|vane|gust recorder/i.test(name))vane()
   else if(/helmet visor|half mask/i.test(name))visor()
   else if(/number\b|tile|plate|foot pad|alloy|steel offcut|painted copper|detector fragment/i.test(name))plaque()
   else if(/roller|drum|bellows|spool|grip spring|spindle|tally stick|depth|corer|antenna|finial|siren reed|plumb bob|bore plug|tuning peg|type setter|paddle|clapper/i.test(name))spool()
   else if(/ring$|collar|spacer|coupling/i.test(name))collar()
   else if(/gate key/i.test(name))key()
   else if(/comb|baffle|sieve|screen|rake/i.test(name))comb()
   else if(/core|growth rings|wafer|lichen disk|chip|stone$|breccia|condensate|black glass|ice$|pumice|nugget|plaster|stave/i.test(name)&&world.id!=='buzzell')sampleBlock()
   else if(world.artifactKind==='sample')specimen()
   else if(world.artifactKind==='record')record()
   else if(world.artifactKind==='instrument')dial()
   else if(/cup|bowl|dipper|flask|bell$/i.test(name))bowl()
   else if(/wheel|pinion|sprocket|hinge/i.test(name))wheel()
   else if(world.artifactKind==='tool')clamp()
   else if(/crest|buckle/i.test(name))clasp()
   else medallion()
 }
 const bounds=new Box3().setFromObject(body,true)
 body.position.sub(bounds.getCenter(new Vector3()))
 // Use the origin's palette in the exposed metal, even on standardized fittings.
 iron.color.lerp(tint,.083)
 gold.color.lerp(tint,.13)
 steel.color.lerp(tint,.091)
 const root=new Group()
 root.add(body)
 // Normalize by the actual furthest vertex, keeping the complete artifact
 // in the frame even after a full trackball turn.
 body.updateMatrixWorld()
 const v=new Vector3()
 let radiusSq=0
 for(const object of body.children){
  const attr=(object as Mesh).geometry.getAttribute('position')
  for(let i=0;i<attr.count;i++){
   v.fromBufferAttribute(attr,i).applyMatrix4(object.matrixWorld)
   radiusSq=Math.max(radiusSq,v.lengthSq())
  }
 }
 root.scale.setScalar(1/Math.sqrt(radiusSq))
 root.name=world.artifact
 return root
}

export function disposeArtifact(model:Group){
 const materials=new Set<Finish>()
 model.traverse(object=>{
  if(object instanceof Mesh){
   object.geometry.dispose()
   materials.add(object.material)
  }
 })
 const maps=new Set([...materials].map(material=>material.roughnessMap))
 for(const m of materials)m.dispose()
 for(const map of maps)map?.dispose()
 model.clear()
}

// A small studio panorama in sRGB. Broad ceiling panels create
// soft metal gradients while the narrow strips pick out polished edges.
function studio(){
 const w=256,h=128,bytes=new Uint8Array(w*h*4)
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const u=x/w,v=y/h,i=4*(y*w+x)
  const strip=(a:number,b:number)=>Math.exp(-((u-a)**2)/(b*b))
  const ceiling=Math.exp(-((v-.78)**2)/.022)
  const cool=strip(.61,.022)+strip(.08,.063)+strip(.72,.006)
  const warm=strip(.22,.024)+strip(.89,.035)
  const light=13+149*ceiling+19*v
  bytes[i]=Math.min(255,light+204*warm+139*cool)
  bytes[i+1]=Math.min(255,light+171*warm+180*cool)
  bytes[i+2]=Math.min(255,light+126*warm+226*cool)
  bytes[i+3]=255
 }
 const panorama=new DataTexture(bytes,w,h)
 panorama.mapping=EquirectangularReflectionMapping
 panorama.colorSpace=SRGBColorSpace
 panorama.needsUpdate=true
 return panorama
}

export class ArtifactExhibit {
 private readonly renderer=new WebGLRenderer({alpha:true,antialias:true,powerPreference:'low-power'})
 private readonly scene=new Scene()
 private readonly camera=new PerspectiveCamera(31,1,.1,18)
 private readonly observer:ResizeObserver
 private readonly pointers=new Map<number,Vector2>()
 private readonly panorama=studio()
 private model?:Group
 private request=0
 private then=0
 private spinning=!window.matchMedia('(prefers-reduced-motion: reduce)').matches
 private width=1
 private height=1
 private distance=1
 private zoom=1

 constructor(private host:HTMLElement,private state:(spinning:boolean)=>void){
  const canvas=this.renderer.domElement
  canvas.setAttribute('aria-label','Artifact model. Arrow keys rotate, plus and minus zoom, Home resets, Space toggles rotation.')
  canvas.tabIndex=0
  host.replaceChildren(canvas)
  this.renderer.toneMapping=ACESFilmicToneMapping
  this.renderer.toneMappingExposure=1.05
  this.scene.environment=this.panorama
  this.scene.environmentIntensity=.87
  this.scene.add(new AmbientLight(0xfff1de,.28))
  const light=(color:number,intensity:number,x:number,y:number,z:number)=>{
   const lamp=new DirectionalLight(color,intensity)
   lamp.position.set(x,y,z)
   this.scene.add(lamp)
  }
  light(0xffdda6,3.8,-3,4,3.8)
  light(0xa6d7ff,3.6,4,2,-1.7)
  light(0xff985b,2.4,-3,-1,-3)
  light(0xffe6d8,.68,2,-1,3)
  canvas.onpointerdown=e=>{
   if(e.button!==0)return
   this.pause()
   canvas.setPointerCapture(e.pointerId)
   this.pointers.set(e.pointerId,new Vector2(e.clientX,e.clientY))
   if(this.pointers.size===2)this.distance=this.separation()
  }
  canvas.onpointermove=e=>{
   const start=this.pointers.get(e.pointerId)
   if(!start||!this.model)return
   const dx=e.clientX-start.x,dy=e.clientY-start.y
   start.set(e.clientX,e.clientY)
   if(this.pointers.size===2){
    const distance=this.separation()
    this.magnify(distance/this.distance)
    this.distance=distance
   }else if(this.pointers.size===1){
    const scale=4.6/Math.min(this.width,this.height)
    this.turn(dx*scale,dy*scale)
   }
  }
  canvas.onlostpointercapture=canvas.onpointerup=canvas.onpointercancel=e=>{this.pointers.delete(e.pointerId)}
  canvas.onwheel=e=>{
   e.preventDefault()
   this.magnify(Math.exp(-MathUtils.clamp(e.deltaY*(e.deltaMode===0?1:24),-200,200)*.0018))
  }
  canvas.ondblclick=()=>this.reset()
  canvas.onkeydown=e=>{
   switch(e.key){
    case 'ArrowLeft':this.turn(-.16,0);break
    case 'ArrowRight':this.turn(.16,0);break
    case 'ArrowUp':this.turn(0,-.16);break
    case 'ArrowDown':this.turn(0,.16);break
    case '+':case '=':this.magnify(1.2);break
    case '-':this.magnify(1/1.2);break
    case 'Home':this.reset();break
    case ' ':this.toggle();break
    default:return
   }
   e.preventDefault()
  }
  this.observer=new ResizeObserver(()=>this.resize())
  this.observer.observe(host)
  this.resize()
  this.state(this.spinning)
 }
 private resize(){
  this.width=Math.max(1,this.host.clientWidth)
  this.height=Math.max(1,this.host.clientHeight)
  this.renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,2))
  this.renderer.setSize(this.width,this.height,false)
  this.camera.aspect=this.width/this.height
  this.camera.position.set(0,-.052,4.92)
  this.updateZoom()
 }
 private updateZoom(){
  this.camera.zoom=this.zoom*Math.min(1,this.camera.aspect)
  this.camera.updateProjectionMatrix()
  this.draw()
 }
 private separation(){
  const [a,b]=this.pointers.values()
  return Math.max(12,a.distanceTo(b))
 }
 private turn(dx:number,dy:number){
  this.pause()
  if(!this.model)return
  this.model.rotateOnWorldAxis(new Vector3(0,1,0),dx)
  this.model.rotateOnWorldAxis(new Vector3(1,0,0),dy)
  this.draw()
 }
 private pose(){
  this.zoom=1
  this.model?.rotation.set(.21,-.37,0,'YXZ')
  this.updateZoom()
 }
 private pause(){
  if(!this.spinning)return
  this.spinning=false
  this.state(false)
 }
 toggle(){
  this.spinning=!this.spinning
  this.then=0
  this.state(this.spinning)
  this.draw()
 }
 reset(){
  this.pause()
  this.pose()
 }
 magnify(v:number){
  this.zoom=MathUtils.clamp(this.zoom*v,.66,2.4)
  this.updateZoom()
 }
 private draw(){
  if(this.request||!this.model)return
  this.request=requestAnimationFrame(time=>{
   this.request=0
   if(!this.model)return
   if(this.spinning){
    const dt=this.then?Math.min(time-this.then,60):0
    this.model.rotateOnWorldAxis(new Vector3(0,1,0),dt*.00032)
    this.then=time
   }
   this.renderer.render(this.scene,this.camera)
   if(this.spinning)this.draw()
  })
 }
 show(world:ImperiumWorld){
  if(this.model){
   this.scene.remove(this.model)
   disposeArtifact(this.model)
  }
  this.model=artifactModel(world)
  this.scene.add(this.model)
  this.then=0
  this.pose()
 }
 dispose(){
  cancelAnimationFrame(this.request)
  this.observer.disconnect()
  this.pointers.clear()
  if(this.model)disposeArtifact(this.model)
  this.model=undefined
  this.scene.clear()
  this.panorama.dispose()
  this.renderer.dispose()
  this.renderer.forceContextLoss()
  this.renderer.domElement.remove()
 }
}
