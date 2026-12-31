// Film instrumentation is drawn from the data saved with each simulated frame.
// No movement is synthesized here. All camera and vehicle motion comes from
// LaunchScene. The closing card overlays the last exposed image.
import {chromium} from 'playwright'
import {readFileSync,writeFileSync,mkdirSync,existsSync} from 'node:fs'
import {fps,total,endCard,takes} from './liftoff-timeline.mjs'
import sharp from 'sharp'

const root='checks/liftoff/',preview=process.argv.includes('--preview')
const folder=root+(preview?'proof':'labels')+'/'
const limit=preview?total:Math.min(total,Number(process.env.UNTIL||total))
const start=preview?0:Math.max(0,Number(process.env.FROM||0))
if(!Number.isInteger(start)||!Number.isInteger(limit)||start>=limit)throw Error('Set FROM and UNTIL to a nonempty frame interval.')
const frames=Array.from({length:limit},(_,i)=>i)
const source=i=>root+(preview?'stills/':'frames/')+String(i).padStart(4,'0')
const records=frames.filter(i=>i<endCard&&existsSync(source(i)+'.json')).map(i=>JSON.parse(readFileSync(source(i)+'.json')))
if(!preview&&records.length!==Math.min(limit,endCard))throw Error('Missing frames. First missing '+frames.find(i=>!existsSync(source(i)+'.json')))
const path=i=>folder+String(i).padStart(4,'0')+'.png'
mkdirSync(folder,{recursive:true})
const font=(name,file,weight)=>'@font-face{font-family:'+name+';font-weight:'+weight+';src:url(data:font/woff2;base64,'+readFileSync('node_modules/'+file+'.woff2').toString('base64')+')}'
const css=font('Space','@fontsource-variable/space-grotesk/files/space-grotesk-latin-wght-normal','300 700')+
 font('Inter','@fontsource-variable/inter/files/inter-latin-wght-normal','100 900')+
 font('Plex','@fontsource/ibm-plex-mono/files/ibm-plex-mono-latin-500-normal','500')
const mark=await sharp('public/mark.svg',{density:280}).resize(135,135).png().toBuffer()
const exec=process.env.CHROMIUM||[chromium.executablePath(),process.env.HOME+'/.cache/ms-playwright/chromium-1243/chrome-linux-arm64/chrome'].find(x=>existsSync(x))
const browser=await chromium.launch({executablePath:exec,headless:true,args:['--disable-gpu','--no-sandbox']})
try{
 const p=await browser.newPage({viewport:{width:1280,height:720}})
 await p.setContent('<style>'+css+'</style><canvas width="1280" height="720"></canvas>')
 await p.evaluate(async ({mark,takes,fps,endCard,total})=>{
  const logo=new Image()
  logo.src=mark;await logo.decode()
  await Promise.all(['560 40px Space','500 25px Plex','500 34px Inter'].map(s=>document.fonts.load(s)))
  const canvas=document.querySelector('canvas'),c=canvas.getContext('2d')
  const white='#f5fbff',ice='#99effb'
  const clamp=x=>Math.min(1,Math.max(0,x))
  const smooth=x=>clamp(x)**2*(3-2*clamp(x))
  const grad=(x,y,x2,y2,alpha)=>{
   const m=c.createLinearGradient(x,y,x2,y2)
   m.addColorStop(0,'rgba(1,9,19,'+alpha+')');m.addColorStop(1,'rgba(2,9,18,0)')
   c.fillStyle=m;c.fillRect(0,0,1280,720)
  }
  const print=(s,x,y,style,color=white,space=0,align='left')=>{
   c.font=style;c.textAlign=align;c.letterSpacing=space+'px';c.fillStyle=color
   c.fillText(s,x,y)
  }
  const label=(s,x,y,align='left')=>print(s,x,y,'500 19px Plex',ice,2,align)
  const brand=(x,y)=>{
   c.drawImage(logo,x,y-37,48,48)
   print('PERILUNE',x+63,y,'630 28px Space',white,6)
  }
  const timer=t=>{
   const d=Math.round(10*Math.abs(t)),z=n=>String(Math.floor(n)).padStart(2,'0')
   return 'T'+(t<-.049?'−':'+')+z(d/600)+':'+z(d%600/10)+'.'+d%10
  }
  const speed=v=>v<1000?Math.round(v)+' m/s':(v/1000).toFixed(2)+' km/s'
  const height=h=>h<1e3?Math.round(h)+' m':(h/1e3).toFixed(1)+' km'
  window.overlay=({i,s})=>{
   c.clearRect(0,0,1280,720)
   c.globalAlpha=1
   const frame=i-endCard
   if(frame>=0){
    c.fillStyle='rgba(2,10,19,'+(.35+.61*smooth(frame/9))+')'
    c.fillRect(0,0,1280,720)
    c.globalAlpha=smooth((frame+2)/9)
    brand(510,360)
    print('Starship in Earth orbit',640,410,'470 26px Inter',ice,0,'center')
   }else if(s.id==='pad'){
    const a=1-smooth((i-80)/16)
    c.globalAlpha=a
    grad(0,300,670,310,.87)
    grad(0,720,0,475,.48)
    brand(66,94)
    c.globalAlpha=a*smooth((i+5)/20)
    const y=430+22*(1-smooth((i+6)/35))
    label('STARBASE   /   TEXAS',68,y-30)
    print('Liftoff',61,y+66,'550 108px Space',white,-5)
    print('Starship to Earth orbit',68,y+122,'470 31px Inter','#d5e4f2')
   }else{
    const j=takes.findIndex(q=>q.id===s.id),delta=i-takes[j].start
    const left=takes[j+1].start-i
    const opacity=smooth((delta+4)/11)*smooth(left/10)
    c.globalAlpha=s.id==='orbit'?smooth(left/8):1
    grad(0,0,0,185,.65)
    const dark=s.id==='separation'||s.id==='orbit'||s.id==='upper'
    if(!dark)grad(0,0,360,0,.33)
    print(timer(s.t),59,78,'500 30px Plex',white,.8)
    const right=1220
    if(s.id==='sound'){
     print('Mach '+s.mach.toFixed(2),right,78,'500 31px Plex',white,-1,'right')
    }else{
     print(height(s.alt),right,78,'500 31px Plex',white,-1,'right')
    }
    const load=(s.q/1e3).toFixed(1)+' kPa'
    const [where,title,detail]={
     ignition:['SUPER HEAVY','Ignition','33 engines'],
     tower:['PAD CAMERA','Liftoff','Climbing at '+speed(s.air)],
     sound:['LOWER ATMOSPHERE','Through Mach 1','Dynamic pressure   '+load],
     staging:['STARSHIP','Hot staging','Upper stage ignition'],
     separation:['BOOSTER CAMERA','Separation','Starship pulls clear'],
     upper:['UPPER STAGE','Ascent','Inertial speed   '+speed(s.speed)],
     orbit:['EARTH ORBIT','Insertion','Inertial speed   '+speed(s.speed)]
    }[s.id]
    c.globalAlpha=opacity
    grad(0,720,345,285,.96)
    grad(0,720,0,393,dark?.42:.55)
    const y=536+11*(1-smooth(delta/15))
    label(where,61,y-52)
    print(title,58,y+10,'560 54px Space',white,-2)
    print(detail,61,y+54,'485 26px Inter','#e6f4ff',-.4)
   }
   return canvas.toDataURL('image/png').split(',')[1]
  }
 },{mark:'data:image/png;base64,'+mark.toString('base64'),takes,fps,endCard,total})
 const seq=preview?[...records.map(s=>s.frame),844]:frames.slice(start)
 for(const i of seq){
  const s=i>=endCard?records.at(-1):preview?records.find(r=>r.frame===i):records[i]
  const bytes=Buffer.from(await p.evaluate(v=>window.overlay(v),{i,s}),'base64')
  if(preview)await sharp(source(s.frame)+'.png').resize(1280,720).composite([{input:bytes}]).png().toFile(path(i))
  else writeFileSync(path(i),bytes)
  if(i%96===0)console.log(path(i))
 }
 console.log('Wrote',seq.length,preview?'proofs':'graphics frames')
}finally{await browser.close()}
