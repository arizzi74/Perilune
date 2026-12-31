import * as T from 'three'
import {Forms,tau} from '../../view/imperium/forms'
import {padRadius} from '../../imperium/terrain'
import type {PortSurvey} from './port-survey'
import {actuator} from './thumper'

const steel=0x81796a,iron=0x343536,gold=0xd3a05e,ivory=0xffdb8a,blue=0x95d7ed

// Vernii's analogue lift indicator. The sixteen divisions of the brass
// drum each mark another 60 metres of travel. Both exhibits share the
// existing survey batch and need no extra materials or animation.
function verniiInstruments(metal:Forms,lights:Forms,pad:PortSurvey){
 const bronze=0xac7341,patina=0x506660
 const {x,z}=pad.lamp
 metal.turn(iron,x,0,z,[[0,.82],[.096,.8],[.16,.54],[.98,.37],[1.13,.64],[1.21,.64],[1.21,0]],48)
 metal.turn(bronze,x,0,z,[[.13,.68],[.17,.65],[.17,.55],[.22,.55],[.25,.53]],48)
 metal.turn(bronze,x,0,z,[[1.04,.496],[1.14,.67],[1.25,.67],[1.28,.6],[1.28,.55],[1.21,.53]],48)
 metal.turn(patina,x,0,z,[[1.211,.426],[1.224,.412],[1.224,.154]],48)
 for(let i=0;i<16;i++){
  const a=tau*i/16
  const u=x+.54*Math.sin(a),w=z+.54*Math.cos(a)
  metal.rod(bronze,[u,.2,w],[x+.375*Math.sin(a),.97,z+.375*Math.cos(a)],.05,.038,6)
  lights.turn(i%4?ivory:blue,x,0,z,[[1.229,.51],[1.229,i%4?.428:.362]],3,1,false,a-.023,.046)
  metal.turn(gold,x,0,z,[[1.228,.33],[1.228,.235]],3,1,false,a+.044,.174)
 }
 lights.turn(ivory,x,0,z,[[1.126,.651],[1.145,.676]],48)
 metal.turn(gold,x,0,z,[[1.21,.154],[1.35,.122],[1.36,0]],24)
 metal.rod(iron,[x,1.30,z],[x,1.30,z+.5],.034,.026)
 lights.turn(blue,x,0,z,[[1.36,.087],[1.363,0]],20)
 // Binocular eyepieces and a brass objective hood on the -Z tripod.
 const {x:u,z:w}=pad.lookout
 metal.turn(bronze,u,1.56,w,[[-.642,.248],[-.642,.272],[-.555,.267],[-.458,.222]],36,1,true)
 lights.turn(blue,u,1.56,w,[[-.543,.19],[-.542,.088]],28,1,true)
 for(const side of [-1,1]){
  const a=u+side*.094
  metal.rod(gold,[u,1.56,w+.222],[a,1.56,w+.35],.056,.058)
  metal.turn(iron,a,1.56,w,[[.333,.074],[.421,.089],[.421,.06]],20,1,true)
  lights.turn(ivory,a,1.56,w,[[.412,.06],[.413,0]],20,1,true)
 }
}

// The cabinet uses the same object as the collection viewer. Bake local
// transforms and material swatches into one draw for the outdoor display.
function sample(root:T.Group,counterweight?:boolean){
 const model=new T.BufferGeometry()
 const positions:number[]=[],normals:number[]=[],colors:number[]=[],indices:number[]=[]
 const p=new T.Vector3(),n=new T.Matrix3()
 root.updateMatrixWorld(true)
 root.traverse(o=>{
  if(!(o instanceof T.Mesh))return
  // The head and all of its fasteners are above the steel shoulder.
  if(counterweight!==undefined&&counterweight!==(o.position.y>.76))return
  const mesh=o as T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>
  const g=mesh.geometry,offset=positions.length/3
  n.getNormalMatrix(o.matrixWorld)
  const color=mesh.material.color.clone().add(mesh.material.emissive)
  for(let i=0;i<g.attributes.position.count;i++){
   p.fromBufferAttribute(g.attributes.position,i).applyMatrix4(o.matrixWorld)
   positions.push(p.x,p.y,p.z)
   p.fromBufferAttribute(g.attributes.normal,i).applyNormalMatrix(n)
   normals.push(p.x,p.y,p.z)
   colors.push(color.r,color.g,color.b)
   if(!g.index)indices.push(offset+i)
  }
  if(g.index)for(const i of g.index.array)indices.push(offset+i)
 })
 model.setAttribute('position',new T.Float32BufferAttribute(positions,3))
 model.setAttribute('normal',new T.Float32BufferAttribute(normals,3))
 model.setAttribute('color',new T.Float32BufferAttribute(colors,3))
 model.setIndex(indices)
 const mesh=new T.Mesh(model,new T.MeshStandardMaterial({vertexColors:true,metalness:.42,
  roughness:.37,side:T.DoubleSide,emissive:0x211c13}))
 mesh.name=root.name
 mesh.scale.setScalar(.54)
 return mesh
}

export function surveyKit(pad:PortSurvey,reach:number){
 const group=new T.Group()
 group.name='Landing survey'
 const metal=new Forms(),lights=new Forms()
 if(!pad.platform){
  // The other pads are reachable by rover. Use the same tapered
  // foundation at each tangent as the collision surface.
  const plates=new Forms()
  plates.turn(iron,0,0,0,[[-1.31,reach,.56],[.014,padRadius],[.02,padRadius-.36]],192)
  for(let i=0;i<96;i++){
   const a=tau*i/96
   plates.turn(steel,0,0,0,[[-1.265,reach],[.032,padRadius]],1,1,false,a,.003)
   if(i%3===0)plates.turn(ivory,0,0,0,[[-1.04,reach-1.08],[-.98,reach-1.37]],3,1,false,a+.013,.018)
  }
  const geo=plates.geometry(1),mat=new T.MeshStandardMaterial({vertexColors:true,metalness:.45,roughness:.48,side:T.DoubleSide})
  for(const x of [0,...pad.crossings.map(p=>p.x).filter(x=>x!==0)]){
   const deck=new T.Mesh(geo,mat)
   deck.position.set(x,-x*x/(2*pad.port.r),0)
   deck.rotation.z=-x/pad.port.r
   group.add(deck)
  }
 }
 if(pad.offPad)return {group,ready:Promise.resolve(),update(){},dispose(){disposeKit(group)}}
 const {specimen,lookout,port}=pad
 const {x,z}=specimen
 // Suspensor cradle, protective arches and recessed warm lighting.
 metal.turn(iron,x,0,z,[[0,.71],[.14,.66],[.21,.43],[.94,.37],[1,.59],[1.08,.61],[1.1,0]],48)
 metal.turn(gold,x,0,z,[[.15,.66],[.18,.63],[.18,.46]],48)
 lights.turn(ivory,x,0,z,[[1.045,.616],[1.081,.616]],48)
 lights.turn(blue,x,1.103,z,[[0,.44],[0,.39]],48)
 for(let i=0;i<8;i++){
  const a=i*tau/8,u=x+Math.sin(a)*.41,w=z+Math.cos(a)*.41
  metal.rod(steel,[u,.14,w],[u,.995,w],.048,.025)
  metal.rod(gold,[u,.66,w],[u,.74,w],.052,.052)
 }
 for(const sign of [-1,1]){
  const u=x+sign*.61
  metal.rod(steel,[u,1,z],[u,2.29,z],.05,.03)
  lights.rod(ivory,[u,2.29,z],[u,2.43,z],.035,.035)
  metal.rod(gold,[u,2.43,z],[x+.42*sign,2.55,z],.036,.025)
 }
 // An optical rangefinder stands on the forward rim, sighted at the city.
 for(let i=0;i<3;i++){
  const a=tau*i/3,u=lookout.x+.69*Math.sin(a),w=lookout.z+.69*Math.cos(a)
  metal.rod(steel,[u,.08,w],[lookout.x,1.43,lookout.z],.053,.066)
  metal.turn(iron,u,0,w,[[0,.162],[.08,.114],[.08,0]],12)
 }
 const u=lookout.x,w=lookout.z
 metal.turn(gold,u,1.39,w,[[-.16,.19],[0,.27],[.052,.24],[.052,0]],28)
 metal.turn(iron,u,1.56,w,[[-.46,.21],[-.36,.2],[.21,.156],[.28,.116],[.31,.119],[.31,0]],36,1,true)
 metal.turn(gold,u,1.56,w,[[-.471,.22],[-.37,.219]],36,1,true)
 lights.turn(blue,u,1.56,w,[[.315,.096],[.315,0]],22,1,true)
 metal.rod(steel,[u-.28,1.33,w],[u-.28,2.29,w],.019,.015)
 lights.rod(blue,[u-.28,2.29,w],[u-.28,2.64,w],.023,.022)
 if(pad.underground)verniiInstruments(metal,lights,pad)
 const equipment=new T.Mesh(metal.geometry(1),new T.MeshStandardMaterial({
  vertexColors:true,metalness:.45,roughness:.48,side:T.DoubleSide}))
 const lamps=new T.Mesh(lights.geometry(1),new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide}))
 group.add(equipment,lamps)
 let disposed=false
 let animate:ReturnType<typeof actuator>|undefined
 const ready=import('../../view/imperial-artifacts').then(({artifactModel,disposeArtifact})=>{
  if(disposed)return
  const original=artifactModel(port.world)
  try{
   const thumper=port.id==='arrakis'
   const mesh=sample(original,thumper?false:undefined)
   mesh.position.set(x,1.78,z)
   mesh.rotation.y=.27
   group.add(mesh)
   if(thumper)animate=actuator(group,mesh,sample(original,true),original.children[0])
  }finally{disposeArtifact(original)}
 }).catch(error=>console.warn('Specimen unavailable',error))
 return {group,ready,update(eye:T.Vector3,reduced:boolean){
  animate?.(port.thumperSite===port.district.id?port.thumperAge:-1,eye,reduced)
 },dispose(){
  disposed=true
  animate=undefined
  disposeKit(group)
 }}
}

function disposeKit(group:T.Group){
 group.removeFromParent()
 const resources=new Set<{dispose():void}>()
 group.traverse(o=>{
  if(o instanceof T.InstancedMesh)resources.add(o)
  if(o instanceof T.Mesh){resources.add(o.geometry);resources.add(o.material)}
 })
 for(const r of resources)r.dispose()
 group.clear()
}
