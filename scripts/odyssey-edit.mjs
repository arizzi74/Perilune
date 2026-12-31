// Edit the real-time snapshots, original score and in-game sound effects.
// --proof makes an inexpensive storyboard and a timed sound mix before
// the full render completes. The proof never enters the distribution.
import {chromium} from 'playwright'
import {existsSync} from 'node:fs'
import {mkdir,readFile,writeFile,rename,stat,copyFile} from 'node:fs/promises'
import {resolve} from 'node:path'
import {execFileSync} from 'node:child_process'
import assert from 'node:assert/strict'
import sharp from 'sharp'

const option=k=>process.argv.includes('--'+k),rate=24,fullFrames=96*rate
const width=+(process.env.WIDTH||1920),height=width*9/16,proof=option('proof')
const dir='checks/odyssey/film-'+width
const edit='checks/odyssey/'+(proof?'proof':'release')
const ff=(args)=>execFileSync('ffmpeg',['-hide_banner','-v','error','-y','-threads','3','-filter_complex_threads','2',...args],{stdio:['ignore','inherit','inherit']})
const black='#02050b'
const frame=i=>dir+'/'+String(i).padStart(4,'0')+'.png'

async function title(){
 const executablePath=process.env.CHROMIUM||[chromium.executablePath(),process.env.HOME+'/.cache/ms-playwright/chromium-1243/chrome-linux-arm64/chrome'].find(path=>existsSync(path))
 const browser=await chromium.launch({executablePath,args:['--disable-gpu','--disable-dev-shm-usage']})
 try{
  const page=await browser.newPage({viewport:{width,height},deviceScaleFactor:1})
  const font=await readFile('site/fonts/space.woff2','base64'),mark=await readFile('public/mark.svg','base64')
  await page.setContent(`<!doctype html><meta charset="utf-8"><style>
   @font-face{font-family:Space;src:url(data:font/woff2;base64,${font});font-weight:300 700}
   *{margin:0}body{display:grid;place-items:center;height:100vh;color:#eaf3fb;font-family:Space,sans-serif}
   main{display:grid;justify-items:center;gap:1.55vw;filter:drop-shadow(0 0 1.24vw #06132593)}
   div{display:flex;align-items:center;gap:1vw;font-size:1.54vw;font-weight:650;letter-spacing:.57vw;color:#b9daef}
   img{width:2.55vw}h1{text-indent:1.2vw;font-size:5.82vw;line-height:1;font-weight:350;letter-spacing:1.2vw}
   h1{background:linear-gradient(112deg,#9ac3df,#fff 40%,#fff5dc 70%,#f2b87b);color:transparent;background-clip:text}
  </style><main><div><img src="data:image/svg+xml;base64,${mark}">PERILUNE</div><h1>A SECOND SUN</h1></main>`)
  await page.evaluate(async()=>{await document.fonts.ready;await document.images[0].decode()})
  await page.screenshot({path:edit+'/title.png',omitBackground:true})
  await page.evaluate(color=>document.body.style.background=color,black)
  await page.screenshot({path:edit+'/title-preview.png'})
 }finally{await browser.close()}
}

// Frame numbers of the theatrical cut. Keep the two occultations on the
// same optical axis across the cut, and let the nova unfold at 1x.
const teaser=[
 [0,42],[48,160],[84,312],[108,336,2],[162,591],[204,772],[234,1080],[252,1398],
 [480,2030],[576,0]
]
function viewAt(i,short){
 if(!short)return i
 const [from,id,stride=1]=teaser.findLast(([n])=>i>=n)
 return id+(i-from)*stride
}
const keys=[
 [0,'lunar'],[3.5,'pulse'],[5.85,'pulse'],[8.5,'pulse'],[14,'first-contact'],[16,'replication'],
 [21,'orbit'],[23.5,'bridge'],[29.5,'swarm'],[39.5,'eclipse'],[47.5,'totality'],[57.5,'fire'],
 [59.3,'ignition'],[60.7,'nova'],[65.5,'shock'],[69,'new-sun'],[82,'ice'],[88,'dawn']
]
async function sourceList(short){
 const count=(short?24:96)*rate
 const list=['ffconcat version 1.0']
 const cheap='checks/odyssey/stills-1920/'
 if(proof)for(const clip of new Set(keys.map(([,id])=>id)))
  await sharp(cheap+clip+'.png').resize(640,360).png().toFile(edit+'/'+clip+'.png')
 for(let i=0;i<count;i++){
  const n=viewAt(i,short)
  assert.ok(n>=0&&n<fullFrames)
  const name=proof?edit+'/'+keys.findLast(([t])=>n>=t*rate)[1]+'.png':frame(n)
  if(!proof){
   const meta=JSON.parse(await readFile(name+'.json','utf8'))
   assert.ok(meta.width===width&&meta.height===height&&meta.native&&meta.clean&&Math.abs(meta.t-n/rate)<.00001)
   assert.ok((await stat(name)).size>10000)
  }
  const absolute=resolve(name).replaceAll("'","'\\''")
  list.push("file '"+absolute+"'","duration 0.041666667")
 }
 const path=edit+'/'+(short?'teaser':'feature')+'.txt'
 await writeFile(path,list.join('\n')+'\n')
 return path
}

async function mix(short){
 const song=process.env.PENUMBRA||'public/score/penumbra.mp3'
 const out=edit+'/'+(short?'teaser':'feature')+'.wav'
 const lead=short?47.75:0,d=short?24:96
 const end=short?2.54:1.68
 const pulse=short?1250:3000,radio=short?4500:14000,impact=short?18530:66280
 const radioLen=short?5.8:39.7
 const graph=[
  `[0:a]atrim=start=${lead}:duration=${d},asetpts=PTS-STARTPTS,volume=1.09,afade=in:st=0:d=${short?.46:.27}[score]`,
  `[1:a]volume=.94,adelay=${pulse}|${pulse}[pulse]`,
  `[2:a]atrim=duration=${radioLen},asetpts=PTS-STARTPTS,volume=.72,afade=in:d=0.72,afade=out:st=${radioLen-(short?1:6)}:d=${short?1:6},adelay=${radio}|${radio}[radio]`,
  `[3:a]volume=.76,adelay=${impact}|${impact}[impact]`,
  `[score][pulse][radio][impact]amix=inputs=4:normalize=0:duration=first,alimiter=limit=.89:level=0:attack=4:release=100,afade=out:st=${d-end}:d=${end-.05}[mix]`
 ].join(';')
 ff(['-i',song,'-i','public/effects/pulse.mp3','-stream_loop','6','-i','public/effects/relay.mp3','-i','public/effects/impact.mp3',
  '-filter_complex',graph,'-map','[mix]','-c:a','pcm_s24le','-ar','48000','-ac','2','-t',String(d),out])
 return out
}

export async function finish(){
 await mkdir(edit,{recursive:true})
 await title()
 for(const short of option('teaser')?[true]:option('feature')?[false]:[true,false]){
  const audio=await mix(short),list=await sourceList(short)
  const label=short?'teaser':'feature'
  const out=edit+'/'+label+'.mp4',sec=short?24:96,edge=short?21.44:90.37
  const w=proof?640:short?1280:width,h=w*9/16
  const graph=[
   `[0:v]settb=1/24,setpts=N,scale=${w}:${h}:flags=lanczos,format=rgb24,fade=in:d=${short?.31:1.1},fade=out:st=${edge}:d=${short?.94:2.02}:color=${black}[scene]`,
   `[1:v]scale=${w}:${h}:flags=lanczos,format=rgba,fade=in:alpha=1:st=${edge+.12}:d=${short?.76:1.54},fade=out:alpha=1:st=${short?23.53:94.71}:d=${short?.43:1.16}[title]`,
   '[scene][title]overlay=shortest=1:format=rgb,scale=out_color_matrix=bt709:in_range=pc:out_range=tv,format=yuv420p[movie]'
  ].join(';')
  const common=['-r','24','-f','concat','-safe','0','-i',list,'-loop','1','-framerate',String(rate),'-i',edit+'/title.png','-i',audio,
   '-filter_complex',graph,'-map','[movie]','-map','2:a','-c:v','libx264','-threads:v','3','-preset',proof?'veryfast':short?'slow':'medium',
   '-colorspace','bt709','-color_primaries','bt709','-color_trc','bt709','-r',String(rate),'-g','72','-t',String(sec)]
  const twoPass=!proof&&short
  if(twoPass){
   common.push('-b:v','1770k','-passlogfile',edit+'/encoder')
   ff([...common,'-pass','1','-an','-f','null','/dev/null'])
  }
  const quality=twoPass?['-pass','2']:['-crf',proof?'24':'15']
  const encoded=edit+'/'+label+'.writing.mp4'
  ff([...common,...quality,'-c:a','aac','-b:a',short?'144k':'256k','-movflags','+faststart',
   '-metadata','title=Perilune · A second sun'+(short?' · Teaser':''),'-metadata','artist=Perilune',
   '-metadata','comment=Recorded in Perilune with WebGPU. Original score · Penumbra.',encoded])
  const stats=JSON.parse(execFileSync('ffprobe',['-v','error','-show_streams','-show_format','-of','json',encoded]))
  const v=stats.streams.find(s=>s.codec_type==='video'),a=stats.streams.find(s=>s.codec_type==='audio')
  assert.ok(v.codec_name==='h264'&&v.width===w&&v.height===h&&+v.nb_frames===sec*rate,JSON.stringify(v))
  assert.ok(a.channels===2&&a.codec_name==='aac'&&Math.abs(+a.duration-sec)<.06)
  assert.ok(Math.abs(+stats.format.duration-sec)<.06)
  await rename(encoded,out)
  console.log(out,w,h,v.nb_frames,'frames',a.duration,'seconds',stats.format.size,'bytes')
  if(short&&!proof){
   assert.ok(stats.format.size<6200000,'Adjust teaser bitrate for the Pages budget')
   await copyFile(out,'site/films/second-sun.mp4')
  }
 }
}
if(process.argv[1]&&import.meta.url===(await import('node:url')).pathToFileURL(process.argv[1]).href)await finish()
