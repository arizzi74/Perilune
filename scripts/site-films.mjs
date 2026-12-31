// Optional web encodes from the original in-game captures. No network
// requests. The prebuilt Perilune site already includes these movies.
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {mkdir,mkdtemp,readFile,rename,rm,stat} from 'node:fs/promises'
import path from 'node:path'

const films={
 'open-flight':{source:'open-film',dir:'frames',digits:3,master:'Open-Flight',frames:324,width:1152,maxRate:4800},
 wormsign:{source:'hunt-film',dir:'frames-24',digits:4,master:'Wormsign',frames:744,width:1280,maxRate:4500}
}
const names=process.argv.slice(2)
if(!names.length)names.push(...Object.keys(films))
assert.ok(names.every(name=>Object.hasOwn(films,name)),'Choose open-flight, wormsign or both.')
const run=(command,args)=>execFileSync(command,args,{encoding:'utf8',maxBuffer:2**20})
const output='site/films'
await mkdir(output,{recursive:true})
await mkdir('checks',{recursive:true})
for(const name of names){
 const {source,dir,digits,master,frames,width,maxRate}=films[name]
 const input=path.join('checks/regatta',source)
 const sound=path.join(input,'Perilune-'+master+'.mp4')
 const seconds=frames/24
 const captions=await readFile(path.join(output,name+'.en.vtt'),'utf8')
 assert.ok(captions.startsWith('WEBVTT'))
 const cues=[...captions.matchAll(/(\d{2}):(\d{2}):(\d{2}\.\d{3}) --> (\d{2}):(\d{2}):(\d{2}\.\d{3})/g)]
 assert.ok(cues.length)
 let last=0
 for(const [,h1,m1,s1,h2,m2,s2] of cues){
  const begin=3600*Number(h1)+60*Number(m1)+Number(s1),end=3600*Number(h2)+60*Number(m2)+Number(s2)
  assert.ok(begin>=last&&end>begin&&end<=seconds,'Overlapping or out-of-range captions')
  last=end
 }
 const tmp=await mkdtemp('checks/site-film-')
 try{
  const file=path.join(tmp,name+'.mp4')
  // Reuse the final stereo mix and encode the original native frames once.
  await stat(sound)
  const sequence=path.join(input,dir,'%0'+digits+'d.png')
  run('ffmpeg',['-hide_banner','-v','error','-y','-threads','2','-framerate','24','-i',sequence,'-i',sound,
    '-map','0:v:0','-map','1:a:0','-map_metadata','-1','-filter_threads','1',
    '-vf','scale=out_color_matrix=bt709:out_range=tv,format=yuv420p',
    '-color_primaries','bt709','-colorspace','bt709','-color_trc','bt709',
    '-c:v','libx264','-preset','medium','-threads','2','-g','48','-crf','18','-maxrate',maxRate+'k','-bufsize','6300k',
    '-c:a','copy','-movflags','+faststart','-t',String(seconds),file])
  const {streams}=JSON.parse(run('ffprobe',['-v','error','-of','json','-show_streams',file]))
  const [v,a]=streams
  assert.ok(streams.length===2&&v.codec_name==='h264'&&v.pix_fmt==='yuv420p'&&v.width===width&&v.height===width*9/16)
  assert.ok(+v.nb_frames===frames&&v.avg_frame_rate==='24/1'&&+v.duration===seconds)
  assert.ok(a.codec_name==='aac'&&a.channels===2&&+a.sample_rate===48000&&Math.abs(+a.duration-seconds)<.03)
  const movie=await readFile(file)
  assert.ok(movie.indexOf('moov')>0&&movie.indexOf('moov')<movie.indexOf('mdat'))
  assert.ok(movie.length<seconds*690000+1000000,'Over web film budget')
  await rename(file,path.join(output,name+'.mp4'))
  console.log(name,v.width+'×'+v.height,frames+' frames',cues.length+' captions',movie.length+' bytes')
 }finally{await rm(tmp,{recursive:true,force:true})}
}
