// Run with node --import tsx scripts/imperium-atlas.mjs [world IDs].
// Re-render every map portrait with the same relief, atmosphere and
// illumination shader as orbital flight. No stills are used as textures.
import {pilot} from './browser.mjs'
import {readFile,mkdir,writeFile} from 'node:fs/promises'
import sharp from 'sharp'
import {noiseAtlas} from '../src/sim/climates.ts'
import {imperiumWorlds} from '../src/imperium/worlds.ts'
import {climateFor} from '../src/view/imperial-light.ts'
const request=process.argv.slice(2)
const {p,browser,errors}=await pilot({width:576,height:576,local:true})
try{
 const frag=await readFile('src/view/imperium.frag','utf8')
 for(const d of ['globes','thumbs'])await mkdir('public/'+d,{recursive:true})
 await p.evaluate(({frag,data})=>{
  const canvas=document.createElement('canvas'),N=576
  canvas.width=canvas.height=N
  const gl=canvas.getContext('webgl2',{alpha:true,antialias:false,premultipliedAlpha:false,preserveDrawingBuffer:true})
  const program=gl.createProgram()
  function shader(type,source){
   const shader=gl.createShader(type)
   gl.shaderSource(shader,source);gl.compileShader(shader)
   if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(shader))
   gl.attachShader(program,shader)
  }
  shader(gl.VERTEX_SHADER,`#version 300 es
   precision highp float;
   out vec3 vRay;out vec2 vScreen;
   void main(){
    vScreen=gl_VertexID==0?vec2(-1.,-1.):gl_VertexID==1?vec2(3.,-1.):vec2(-1.,3.);
    vRay=vec3(.29*vScreen,-1.);
    gl_Position=vec4(vScreen,0.,1.);
   }`)
  shader(gl.FRAGMENT_SHADER,'#version 300 es\nprecision highp float;\n#define varying in\nout vec4 outputRGB;\n#define gl_FragColor outputRGB\n'+frag)
  gl.linkProgram(program)
  if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program))
  gl.useProgram(program)
  const texture=gl.createTexture()
  gl.bindTexture(gl.TEXTURE_2D,texture)
  const bytes=Uint8Array.from(atob(data),c=>c.charCodeAt(0))
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,256,256,0,gl.RGBA,gl.UNSIGNED_BYTE,bytes)
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR)
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR)
  const set=name=>gl.getUniformLocation(program,name)
  gl.uniform1i(set('detail'),1);gl.uniform1i(set('randomMap'),0)
  gl.uniform3f(set('eye'),0,0,3.8);gl.uniform1f(set('c'),3.8*3.8-1)
  gl.uniform1f(set('exposure'),1.147)
  gl.uniformMatrix3fv(set('moment'),false,[0,3.8*.29,0,-3.8*.29,0,0,0,0,0])
  gl.uniform3f(set('axisX'),1,0,0);gl.uniform3f(set('axisY'),0,1,0);gl.uniform3f(set('axisZ'),0,0,1)
  const vec=[-.69,.44,.588],norm=Math.hypot(...vec)
  gl.uniform3fv(set('light'),vec.map(k=>k/norm))
  window.render=({radius,air,settings})=>{
   for(const [key,value] of Object.entries(settings))gl[value.length===4?'uniform4fv':'uniform3fv'](set(key),value)
   gl.uniform1f(set('airTop'),air?157000:0);gl.uniform1f(set('radius'),radius);gl.uniform1f(set('altitude'),2.8*radius)
   gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT)
   gl.drawArrays(gl.TRIANGLES,0,3)
   const result=canvas.toDataURL()
   if(gl.getError()!==gl.NO_ERROR)throw Error('Globe rendering error')
   return result.split(',')[1]
  }
 },{frag,data:Buffer.from(noiseAtlas()).toString('base64')})
 let count=0
 for(const world of imperiumWorlds){
  const {id,radiusKm,pressure}=world
  if(request.length&&!request.includes(id))continue
  const settings=Object.fromEntries(Object.entries(climateFor(world).orbital).map(([k,v])=>[k,v.value.toArray()]))
  const png=await p.evaluate(opts=>window.render(opts),{settings,radius:radiusKm*1e3,air:pressure>0})
  const image=sharp(Buffer.from(png,'base64'))
  const {channels}=await image.stats()
  if(channels[3]?.max!==255||channels[3]?.min!==0||channels[1].max<48)throw Error('Invalid globe for '+id)
  const full=await image.clone().webp({quality:89,alphaQuality:85}).toBuffer()
  const thumb=await image.clone().resize(144,144).webp({quality:90}).toBuffer()
  await writeFile('public/globes/'+id+'.webp',full);await writeFile('public/thumbs/'+id+'.webp',thumb)
  if(++count%10===0||count<=8)console.log(count,id,full.length,thumb.length)
 }
 if(errors.length)throw Error(errors.join('\n'))
 console.log('Rendered',count,'planet portraits')
}finally{await browser.close()}
