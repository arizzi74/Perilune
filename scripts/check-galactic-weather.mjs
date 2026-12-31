// Run with Vite on port 5178. Sample the live atmosphere shader at the
// same viewing coordinates before and after a long simulated journey.
// Using opacity removes the influence of day/night and surface albedo.
import {chromium} from 'playwright'
import {existsSync} from 'node:fs'
import {homedir} from 'node:os'
import {strict as assert} from 'node:assert'
const local=homedir()+'/.cache/ms-playwright/chromium_headless_shell-1243/chrome-headless-shell-linux-arm64/chrome-headless-shell'
const executablePath=[process.env.CHROMIUM,chromium.executablePath(),local].find(p=>p&&existsSync(p))
const browser=await chromium.launch({executablePath,args:['--enable-unsafe-swiftshader','--disable-dev-shm-usage']})
try{
 const page=await browser.newPage({viewport:{width:320,height:192}})
 const faults=[]
 page.on('console',m=>{if(m.type()==='error')faults.push(m.text().slice(-1600))})
 page.on('pageerror',m=>faults.push(String(m.stack)))
 const url='http://127.0.0.1:5178/space/cloud-test.html'
 await page.route(url,r=>r.fulfill({contentType:'text/html',body:'<!doctype html><meta charset="utf-8"><canvas></canvas>'}))
 await page.goto(url)
 const rows=await page.evaluate(async()=>{
  const [T,{Flight},{WeatherClock},{B},{geology},{noiseMap},{default:planet},{default:worlds}]=await Promise.all([
   import('./node_modules/three/build/three.module.js'),import('./src/sim/flight.ts'),import('./src/view/weather-clock.ts'),
   import('./src/sim/world.ts'),import('./src/view/planetoid.ts'),import('./src/view/assets.ts'),
   import('./src/view/planet.frag?raw'),import('./src/view/worlds.frag?raw')
  ])
  const renderer=new T.WebGLRenderer({canvas:document.querySelector('canvas'),antialias:false})
  const gl=renderer.getContext(),w=320,h=192
  renderer.setSize(w,h)
  const scene=new T.Scene(),camera=new T.Camera()
  const id='mw58333647884w3',f=new Flight(id),clock=new WeatherClock()
  const {cls,params,coast}=geology(id),r=B[id].r
  if(cls!==7||!B[id].atmos)throw new Error('Missing generated ice atmosphere')
  const vertexShader=`
   varying vec2 vScreen;
   varying vec3 vRay;
   void main(){
    vScreen=position.xy;vRay=position;
    gl_Position=vec4(position.xy,0.,1.);
   }`
  const fragmentShader=planet.split('// WEATHER_FIELD')[0]+worlds.split('void main()')[0]+`
   void main(){
    vec3 n=normalize(vec3(vScreen.x*.64,vScreen.y*.384,1.));
    float opacity=clouds(n,.5,1.,1.).a;
    gl_FragColor=vec4(vec3(opacity),1.);
   }`
  const u=value=>({value})
  const uniforms={randomMap:u(noiseMap()),radius:u(r),detail:u(true),climate:u(cls),geology:u(params),coastParams:u(coast),weatherTime:u(0)}
  const material=new T.ShaderMaterial({defines:{WORLD:4,ROCK_MESH:0,VOLUME:0},vertexShader,fragmentShader,uniforms})
  const plane=new T.Mesh(new T.PlaneGeometry(2,2),material)
  plane.frustumCulled=false;scene.add(plane)
  const rows=[]
  let last
  const read=(name,seconds)=>{
   // A normal accelerated mission advances simulation and pilot clocks
   // independently. Use the same unmodified clock as the live view.
   clock.update({time:seconds,clock:seconds/1000,startCount:f.startCount},600)
   if(Math.abs(clock.value-seconds)>.01)throw new Error('Cloud time diverged')
   uniforms.weatherTime.value=clock.value
   renderer.render(scene,camera)
   const image=new Uint8Array(w*h*4)
   gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,image)
   let dx=0,dy=0,change=0,sum=0,square=0
   for(let y=1;y<h;y++)for(let x=1;x<w;x++){
    const i=4*(x+y*w),q=image[i]/255
    dx+=Math.abs(q-image[i-4]/255);dy+=Math.abs(q-image[i-w*4]/255)
    if(last)change+=Math.abs(q-last[i]/255)
    sum+=q;square+=q*q
   }
   const area=(h-1)*(w-1),mean=sum/area
   rows.push({name,seconds,mean,contrast:Math.sqrt(square/area-mean*mean),dx:dx/area,dy:dy/area,change:change/area})
   last=image
  }
  read('epoch',0)
  read('cirrus-before',r/92-1)
  read('cirrus-after',r/92+1)
  read('lower-before',r/44-1)
  read('lower-after',r/44+1)
  read('696 days',696*86400)
  read('five years',5*365.25*86400)
  read('five-year pause',5*365.25*86400)
  read('ten years',10*365.25*86400)
  return rows
 })
 assert.deepEqual(faults,[])
 console.table(rows.map(row=>Object.fromEntries(Object.entries(row).map(([k,v])=>[k,typeof v==='number'?+v.toFixed(5):v]))))
 for(const row of rows){
  assert.ok(row.mean>.025&&row.mean<.92&&row.contrast>.12,row.name+' cloud field lost')
  // Pixel-to-pixel changes in latitude approach white noise once a
  // cloud texture has wound around the planet hundreds of times.
  assert.ok(row.dy<.20&&row.dy<row.dx*2.35,row.name+' zonal streaks')
  if(row.name.endsWith('after'))assert.ok(row.change<.01,row.name+' discontinuous wind')
  if(row.name.endsWith('days')||row.name.endsWith('years'))assert.ok(row.change>.1,row.name+' stopped wind')
  if(row.name==='five-year pause')assert.equal(row.change,0)
 }
}finally{await browser.close()}
