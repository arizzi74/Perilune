import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {registerTankFrost} from '../src/webgpu/ascent-binding'
import {CloudLight,cloudRadiance} from '../src/expedition/optics/cloud-light'
import {Flight} from '../src/sim/flight'
import {DRAW_UNIFORM_SIZE,SCENE_UNIFORM_SIZE,materialMaps,packDrawUniforms,packSceneUniforms,sceneLightLayout} from '../src/webgpu/materials'

const near=(actual:number,expected:number)=>assert.ok(Math.abs(actual-expected)<1e-5,`${actual} ≈ ${expected}`)

test('Light guide gain only affects native linear color, leaving alpha and the fallback material intact',()=>{
 const guide=new T.MeshBasicMaterial({opacity:.75})
 guide.color.setRGB(.25,.5,1)
 const mesh=new T.Mesh(new T.PlaneGeometry(),guide)
 const draw=new Float32Array(DRAW_UNIFORM_SIZE/4)
 guide.userData.hdrGain=2.64
 packDrawUniforms(draw,mesh,guide)
 near(draw[32],.66);near(draw[33],1.32);near(draw[34],2.64);near(draw[35],.75)
 assert.deepEqual(guide.color.toArray(),[.25,.5,1])
 packDrawUniforms(draw,mesh,new T.MeshBasicMaterial())
 assert.deepEqual([...draw.slice(32,36)],[1,1,1,1])
})

test('Native foreground projects the camera and directional shadow into WebGPU clip depth',()=>{
 const scene=new T.Scene()
 const camera=new T.PerspectiveCamera(60,1,.25,40)
 const key=new T.DirectionalLight(0xffe6c6,3)
 key.position.set(0,0,9);key.castShadow=true
 key.shadow.bias=-.0002;key.shadow.normalBias=.08;key.shadow.radius=1.6
 scene.add(key,key.target)
 scene.updateMatrixWorld()
 key.shadow.updateMatrices(key)
 const uniforms=packSceneUniforms(new Float32Array(SCENE_UNIFORM_SIZE/4),scene,camera,{shadow:key})
 const projection=new T.Matrix4().fromArray(uniforms)
 near(new T.Vector3(0,0,-camera.near).applyMatrix4(projection).z,0)
 near(new T.Vector3(0,0,-camera.far).applyMatrix4(projection).z,1)
 const shadowProjection=new T.Matrix4().fromArray(uniforms,16)
 const nearPoint=new T.Vector3(0,0,-key.shadow.camera.near).applyMatrix4(key.shadow.camera.matrixWorld)
 near(nearPoint.applyMatrix4(shadowProjection).z,0)
 near(uniforms[44],key.shadow.bias)
 near(uniforms[45],key.shadow.normalBias)
 near(uniforms[46],key.shadow.radius)
 assert.equal(uniforms[47],1)
 assert.equal(uniforms[79],1)
 assert.equal(uniforms[228],1)
})

test('Native foreground clears inactive lights and presents all light types in their own slots',()=>{
 const scene=new T.Scene(),camera=new T.PerspectiveCamera()
 const hemisphere=new T.HemisphereLight(0xffffff,0x444444,2)
 const point=new T.PointLight(0xff0500,5,12,1.5)
 const spot=new T.SpotLight(0x0000ff,8,90,Math.PI/4,.5)
 spot.position.set(1,2,3)
 scene.add(hemisphere,point,spot,spot.target)
 scene.updateMatrixWorld()
 const lighting=new Float32Array(SCENE_UNIFORM_SIZE/4)
 packSceneUniforms(lighting,scene,camera)
 assert.deepEqual([...lighting.slice(228,232)],[0,1,2,0])
 near(lighting[109],1)
 near(lighting[112],2)
 near(lighting[135],12)
 near(lighting[139],1.5)
 near(lighting[143],-2)
 near(lighting[149],2)
 near(lighting[159],Math.cos(spot.angle))
 near(lighting[160],Math.cos(spot.angle*(1-spot.penumbra)))
 scene.remove(spot,spot.target,point,hemisphere)
 packSceneUniforms(lighting,scene,camera)
 assert.ok(lighting.subarray(76,232).every(value=>value===0))
})

test('Native foreground preserves material properties, slot masks, and transformed texture coordinates',()=>{
 const map=new T.Texture(),normalMap=new T.Texture(),alphaMap=new T.Texture()
 map.channel=1;map.offset.set(.2,.3);map.repeat.set(2,3)
 map.rotation=.43;map.center.set(.5,.4)
 const material=new T.MeshStandardMaterial({color:0xb1a399,map,normalMap,alphaMap,
  roughness:.37,metalness:.61,transparent:true,opacity:.43,vertexColors:true,side:T.DoubleSide,premultipliedAlpha:true})
 material.name='Starship • rolled stainless steel'
 const mesh=new T.Mesh(new T.PlaneGeometry(),material)
 mesh.position.set(5,2,-1);mesh.scale.set(2,3,4);mesh.receiveShadow=true;mesh.updateMatrixWorld()
 const draw=packDrawUniforms(new Float32Array(DRAW_UNIFORM_SIZE/4),mesh,material)
 assert.deepEqual(materialMaps(material),[map,normalMap,null,null,null,null,alphaMap,null,null])
 assert.deepEqual([...draw.slice(12,16)],[5,2,-1,1])
 near(draw[16],.5);near(draw[21],1/3);near(draw[26],.25)
 near(draw[35],.43);near(draw[40],.37);near(draw[41],.61)
 assert.equal(draw[48],1+2+4+8+64+256)
 assert.equal(draw[49],1+2+64)
 assert.equal(draw[50],1)
 const uv=new T.Vector2(.29,.83)
 const transformed=uv.clone().applyMatrix3(map.matrix)
 near(draw[56]*uv.x+draw[57]*uv.y+draw[58],transformed.x)
 near(draw[60]*uv.x+draw[61]*uv.y+draw[62],transformed.y)
 assert.equal(draw[59],1)
 const sprite=new T.Sprite(new T.SpriteMaterial({rotation:.53,sizeAttenuation:false}))
 sprite.center.set(.25,.67)
 packDrawUniforms(draw,sprite,sprite.material)
 assert.equal(draw[48],256)
 assert.equal(draw[49],0)
 assert.equal(draw[50],0)
 near(draw[52],.25);near(draw[53],.67);near(draw[54],.53);near(draw[55],0)
})

test('Launch tank frost follows the active propellant state and binds the shared noise texture',()=>{
 const noise=new T.Texture(),amount={value:.94}
 const draw=new Float32Array(DRAW_UNIFORM_SIZE/4)
 const upper=new T.MeshStandardMaterial(),booster=upper.clone()
 const mesh=new T.Mesh(new T.PlaneGeometry(),upper)
 registerTankFrost(upper,noise,amount,true)
 registerTankFrost(booster,noise,amount,false)
 packDrawUniforms(draw,mesh,upper)
 assert.equal(materialMaps(upper).at(-1),noise)
 assert.equal(draw[120],1)
 near(draw[121],.94)
 amount.value=.17
 packDrawUniforms(draw,mesh,booster)
 assert.equal(draw[120],2)
 near(draw[121],.17)
 packDrawUniforms(draw,mesh,new T.MeshStandardMaterial())
 assert.equal(draw[120],0)
 assert.equal(draw[121],0)
})

test('Exponential fog uses the scene tint and density and respects the material toggle',()=>{
 const scene=new T.Scene(),camera=new T.PerspectiveCamera()
 const data=new Float32Array(SCENE_UNIFORM_SIZE/4)
 scene.fog=new T.FogExp2(new T.Color(.04,.11,.26),.018)
 packSceneUniforms(data,scene,camera)
 for(const [index,value] of [.04,.11,.26,.018].entries())near(data[sceneLightLayout.fog+index],value)
 scene.fog=null
 packSceneUniforms(data,scene,camera)
 assert.deepEqual([...data.slice(sceneLightLayout.fog,sceneLightLayout.cloud)],[0,0,0,0])
 const mat=new T.MeshBasicMaterial()
 const mesh=new T.Mesh(new T.PlaneGeometry(),mat)
 const draw=new Float32Array(DRAW_UNIFORM_SIZE/4)
 packDrawUniforms(draw,mesh,mat)
 assert.equal(draw[48]&256,256)
 mat.fog=false
 packDrawUniforms(draw,mesh,mat)
 assert.equal(draw[48]&256,0)
})

test('Gas-giant cloud radiance and hull tags are shared with the compatibility shader',()=>{
 const flight=new Flight('jupiter-storm')
 flight.d.air={...flight.d.air,pressure:420000,temperature:4210}
 flight.s.skin=1230
 const opaque=new T.MeshStandardMaterial(),transparent=new T.MeshStandardMaterial({transparent:true})
 const hull=new T.Group(),mesh=new T.Mesh(new T.PlaneGeometry(),opaque)
 hull.add(mesh,new T.Mesh(new T.PlaneGeometry(),transparent))
 const cloud=new CloudLight(hull)
 const camera=new T.PerspectiveCamera()
 camera.rotation.set(.65,-.45,.82);camera.updateMatrixWorld()
 const shader={uniforms:{} as Record<string,T.IUniform>,vertexShader:'',fragmentShader:'#include <opaque_fragment>'}
 opaque.onBeforeCompile(shader as Parameters<typeof opaque.onBeforeCompile>[0],null as never)
 const flash=.37
 cloud.update(flight,camera,flash)
 const scene=new T.Scene()
 const data=packSceneUniforms(new Float32Array(SCENE_UNIFORM_SIZE/4),scene,camera,{
  flight,sky:{sun:new T.Vector3(1,0,0),sunSize:.004,visibility:1,secondary:new T.Vector3(),second:0,storm:flash}
 })
 const offset=sceneLightLayout.cloud
 const surround=shader.uniforms.surround.value as T.Color
 near(data[offset],surround.r);near(data[offset+1],surround.g);near(data[offset+2],surround.b)
 near(data[offset+3],shader.uniforms.hullHot.value)
 const zenith=shader.uniforms.airZenith.value as T.Vector3
 assert.ok(zenith.distanceTo(flight.d.n.clone().transformDirection(camera.matrixWorldInverse))<1e-8)
 const draw=new Float32Array(DRAW_UNIFORM_SIZE/4)
 assert.ok(packDrawUniforms(draw,mesh,opaque)[48]&512)
 assert.equal(packDrawUniforms(draw,mesh,transparent)[48]&512,0)
 const calm=new T.Color(),lightning=new T.Color()
 cloudRadiance(flight,0,calm);cloudRadiance(flight,flash,lightning)
 near((lightning.b-calm.b)/(lightning.r-calm.r),1.34)
 flight.d.air.pressure=189
 assert.equal(cloudRadiance(flight,flash,lightning),0)
 assert.deepEqual(lightning.toArray(),[0,0,0])
})

test('Native EVA deck and walls select the cabin finish and retain their bump scale',()=>{
 const texture=new T.Texture(),geo=new T.PlaneGeometry()
 const draw=new Float32Array(DRAW_UNIFORM_SIZE/4)
 for(const [name,bumpScale] of [['EVA • deck panels',.048],['EVA • wall plates',.032]] as const){
  const mat=new T.MeshStandardMaterial({name,map:texture,bumpMap:texture,bumpScale})
  packDrawUniforms(draw,new T.Mesh(geo,mat),mat)
  assert.equal(draw[50],5)
  assert.equal(draw[49],1+128)
  assert.equal(materialMaps(mat)[7],texture)
  near(draw[122],bumpScale)
 }
})
