// Composite a guided walkthrough from the measured planner states. This
// is a film overlay. There are no extra controls in the actual game.
import {chromium} from 'playwright'
import {readFileSync,writeFileSync,mkdirSync,existsSync} from 'node:fs'
import {encodeCapture} from './encode-capture.mjs'
const work='checks/burn/movie'
const folder=work+'/panel'
const demo=process.argv.includes('--preview'),titles=process.argv.includes('--titles')
const exec=process.env.CHROMIUM||[chromium.executablePath(),process.env.HOME+'/.cache/ms-playwright/chromium-1243/chrome-linux-arm64/chrome'].find(s=>existsSync(s))
const browser=await chromium.launch({executablePath:exec,headless:true,args:['--disable-gpu','--no-sandbox']})
const w=1280,h=720,total=336
const bytes=name=>readFileSync(name).toString('base64')
const font=(name,file,weight)=>'@font-face{font-family:'+name+';font-weight:'+weight+';src:url("data:font/woff2;base64,'+bytes('node_modules/'+file+'.woff2')+'") format("woff2")}'
const css=font('Space','@fontsource-variable/space-grotesk/files/space-grotesk-latin-wght-normal','300 700')+
 font('Inter','@fontsource-variable/inter/files/inter-latin-wght-normal','100 900')+
 font('Plex','@fontsource/ibm-plex-mono/files/ibm-plex-mono-latin-500-normal','500')
const put=(key,b)=>writeFileSync(key,Buffer.from(b,'base64'))
mkdirSync(folder,{recursive:true})
try{
 const p=await browser.newPage({viewport:{width:w,height:h}})
 await p.setContent('<style>'+css+'</style><canvas width="1280" height="720"></canvas>')
 const ui=['plan','entry','guide','commit'].map(n=>'data:image/png;base64,'+bytes(work+'/'+n+'.png'))
 const targets=JSON.parse(readFileSync(work+'/targets.json','utf8'))
 await p.evaluate(async([targets,urls])=>{
  await Promise.all(['600 40px Space','500 20px Plex','500 32px Inter'].map(s=>document.fonts.load(s)))
  const shots=await Promise.all(urls.map(async u=>{const im=new Image();im.src=u;await im.decode();return im}))
  const canvas=document.querySelector('canvas'),c=canvas.getContext('2d')
  const white='#f3f9ff',safe='#87eefc',gold='#ffcb84',muted='#b9ccdf'
  const save=()=>canvas.toDataURL('image/png').split(',')[1]
  function fill(color,x,y,w,h){c.fillStyle=color;c.fillRect(x,y,w,h)}
  function write(txt,x,y,f,color=white,space=0){
   c.fillStyle=color;c.font=f;c.letterSpacing=space+'px';c.fillText(txt,x,y)
   if(c.measureText(txt).width+x>1250)throw Error('Label overflow '+txt)
  }
  function shade(x,y,extent,axis,opacity=.93){
   const g=c.createLinearGradient(x,y,x+(axis==='x'?extent:0),y+(axis==='y'?extent:0))
   g.addColorStop(0,'rgba(2,7,15,'+opacity+')')
   g.addColorStop(.4,'rgba(2,7,15,'+opacity*.72+')')
   g.addColorStop(1,'rgba(2,7,15,0)')
   fill(g,0,0,1280,720)
  }
  function ring(x,y,r,width,color){
   c.lineWidth=width;c.strokeStyle=color;c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.stroke()
  }
  function outline(target,color){
   const {x,y,width,height}=target
   c.strokeStyle=color;c.lineWidth=2.2
   c.shadowColor='#030914';c.shadowBlur=3
   c.beginPath();c.roundRect(x-7,y-6,width+14,height+12,9);c.stroke()
   c.shadowBlur=0
  }
  const mix=(a,b,t)=>a+(b-a)*t
  const soft=x=>{x=Math.max(0,Math.min(1,x));return x*x*(3-2*x)}
  const clip=(x,l,r)=>Math.max(l,Math.min(x,r))
  const height=538
  const zooms=[
   [0,.748,640,360],[11,.748,640,360],
   [45,1.76,992,255],[73,1.76,992,255],
   [92,1.39,1048,301],[104,1.39,1048,301],
   [135,.951,598,358],[158,.951,598,358],
   [191,1.82,364,569],[234,1.82,364,569],
   [250,1.10,580,511],[271,1.72,956,597],
   [327,1.72,956,597],[336,1.54,916,572]
  ]
  function lens(f){
   let i=1
   while(zooms[i][0]<f)i++
   const a=zooms[i-1],b=zooms[i],t=soft((f-a[0])/(b[0]-a[0]))
   const [,s,x,y]=a.map((v,j)=>mix(v,b[j],t))
   const dx=s>=1?clip(640-x*s,1280*(1-s),0):640-640*s
   const dy=clip(height*.5-y*s,height-720*s,0)
   return [dx,dy,s]
  }
  const helpers=[
   ['Open Map → Burn. Choose Entry.','On a keyboard, press 9 to open the planner.'],
   ['Slow down by 135 m/s.','The orange path meets the atmosphere at the red dot.'],
   ['Check Guide entry after cutoff.','The computer will deploy the shield and parachutes.'],
   ['Select Review risk, then Confirm burn.','The ship will turn and fire its engine after one minute.']
  ]
  window.panel=f=>{
   c.clearRect(0,0,1280,720);fill('#030913',0,0,1280,720)
   const phase=Math.floor(f/84)
   const tap=f<75?0:f<231?1:f<285?2:3
   const [dx,dy,s]=lens(f)
   c.save()
   c.beginPath();c.rect(0,0,1280,height);c.clip()
   c.translate(dx,dy);c.scale(s,s)
   c.imageSmoothingQuality='high'
   c.drawImage(shots[tap],0,0,1280,720)
   if(f>=30&&f<=82)outline(targets.entry,safe)
   if(f>=87&&f<113)outline(targets.along,gold)
   if(f>=186&&f<245)outline(targets.guide,safe)
   if(f>=270)outline(f<285?targets.submit:targets.commit,gold)
   for(const [tick,key] of [[75,'entry'],[231,'box'],[285,'submit'],[326,'commit']]){
    const age=f-tick
    if(age< -16||age>=10)continue
    const a=targets[f>=285&&key==='submit'?'commit':key],px=a.x+a.width/2,py=a.y+a.height/2
    c.save()
    c.globalAlpha=soft((age+16)/7)*(1-soft(age/10))
    const r=age<0?mix(17,7,soft(1+age/12)):mix(7,25,soft(age/13))
    ring(px,py,r,3.8,'#0c294299');ring(px,py,r,1.7,'#fff')
    c.fillStyle=age<0?'#ffffffb3':'#ffffff'
    c.beginPath();c.arc(px,py,2.4,0,Math.PI*2);c.fill()
    c.restore()
   }
   c.restore()
   fill('#0a1422',0,height,1280,720-height)
   fill('#283d50',0,height,1280,2);fill('#7deafb',0,height,1280*(f+1)/336,3)
   write('0'+(phase+1),52,642,'600 65px Space',safe,-2)
   write('/ 04',56,676,'500 20px Plex',muted,2)
   fill('#345468',161,582,1,100)
   const t=f%84
   c.save()
   c.globalAlpha=.68+.32*soft(t/5)
   write(helpers[phase][0],200,615+(1-c.globalAlpha)*9,'600 44px Space',white,-1.2)
   write(helpers[phase][1],201,666,'450 28px Inter',muted,-.2)
   c.restore()
   return save()
  }
  window.title=(key,tag,lead,desc)=>{
   c.clearRect(0,0,1280,720)
   if(key==='intro'){
    shade(0,720,-400,'y',.93)
    write(tag,61,493,'500 23px Plex',safe,3)
    write(lead,55,588,'600 96px Space',white,-4)
    write(desc,62,647,'450 30px Inter',muted,-.25)
   }else if(key==='end'){
    fill('#030a13',0,0,1280,720)
    const center=(txt,y,font,color,ls)=>{
     c.font=font;c.letterSpacing=ls+'px'
     write(txt,(1280-c.measureText(txt).width)/2,y,font,color,ls)
    }
    center(tag,276,'500 24px Plex',safe,4)
    center(lead,366,'600 72px Space',white,-2)
    center(desc,432,'450 33px Inter',muted,-.3)
   }else{
    shade(0,720,-254,'y',key==='engine'?1:.86)
    shade(0,0,670,'x',.51)
    const accent=key==='heat'||key==='engine'?gold:safe
    write(tag,57,589,'500 22px Plex',accent,2)
    write(lead,54,650,'600 52px Space',white,-1.4)
   }
   return save()
  }
 },[targets,ui])
 const cards=[
  ['intro','PERILUNE    /    FLIGHT SCHOOL','Coming home','Return to Earth from 420 km up'],
  ['engine','T + 01:00    /    −135 m/s','Retrograde burn'],
  ['coast','T + 08:11    /    COAST','Shield deployed'],
  ['air','T + 30:00    /    94 km','Into the atmosphere'],
  ['heat','T + 33:01    /    57 km','Peak heat flux   455 kW/m²'],
  ['chute','T + 38:19    /    3 km','Main parachutes'],
  ['water','T + 42:19    /    0.83 m/s','Pacific splashdown'],
  ['end','PERILUNE    /    FLIGHT SCHOOL','Map  →  Burn  →  Entry','arizzi74.github.io/perilune/play/']
 ]
 for(const card of cards)put(work+'/'+card[0]+'-label.png',await p.evaluate(a=>window.title(...a),card))
 for(let i=0;!titles&&i<total;i++){
  if(demo&&![0,20,58,75,95,118,144,177,200,232,248,283,310,329].includes(i))continue
  const file=folder+'/'+String(i).padStart(4,'0')+'.png'
  put(file,await p.evaluate(f=>window.panel(f),i))
  if(i%84===0)console.log('Frame',i,'of',total)
 }
}finally{await browser.close()}
if(!demo&&!titles)await encodeCapture({width:w,height:h,folder,total,fps:24,video:work+'/panel.mp4'})
