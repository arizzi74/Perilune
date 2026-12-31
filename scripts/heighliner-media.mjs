// Run node --import tsx scripts/heighliner-media.mjs after the capture.
// Encode each edition directly from the WebGPU frames, with matching
// chapter keyframes, frame-accurate metadata and the onboard sound effects.
import {mkdir,readFile,stat,writeFile,rename,copyFile,chmod} from 'node:fs/promises'
import {execFileSync} from 'node:child_process'
import assert from 'node:assert/strict'
import sharp from 'sharp'
import {chapters,total,fps} from '../src/tour/heighliners.ts'

const raw='checks/hx/film',output='public/heighliners',download='checks/Perilune-Heighliners'
const image=n=>raw+'/'+String(n).padStart(4,'0')+'.png'
const captions='WEBVTT\n\n'+
 '00:00:00.000 --> 00:00:03.000\nA Heighliner in Earth orbit.\n\n'+
 '00:00:03.000 --> 00:00:09.000\nAsterion enters the passage.\nSaturn is already visible at the far end.\n\n'+
 '00:00:09.000 --> 00:00:15.000\nThe flight continues into Saturn orbit.\nThe transit plays at twice flight speed.\n\n'+
 '00:00:17.000 --> 00:00:20.000\nLooking back, Earth is visible through the same tunnel.\n'
await mkdir(output+'-posters',{recursive:true})
await chmod(output+'-posters',0o755)
const thumbs=[]
for(const chapter of chapters){
 const file=output+'-posters/'+(chapter.i+1)+'.webp'
 const source=await readFile(image(chapter.frame))
 const {width,height}=await sharp(source).metadata()
 assert.deepEqual([width,height],[1280,720])
 await sharp(source).webp({quality:94,effort:5}).toFile(file)
 await chmod(file,0o644)
 const input=await sharp(source).resize(256,160,{position:chapter.i===0?'east':'centre'}).png().toBuffer()
 thumbs.push({input,top:chapter.i*160,left:0})
 console.log(chapter.frame,chapter.title,file)
}
await sharp({create:{width:256,height:160*thumbs.length,channels:3,background:'#000'}})
 .composite(thumbs).webp({quality:93}).toFile(output+'.webp')
await writeFile(output+'.en.vtt',captions)
for(const ext of ['.webp','.en.vtt'])await chmod(output+ext,0o644)
if(!process.argv.includes('--photos-only')){
 const audio=raw+'/sound.s16',meta=raw+'/chapters.txt'
 assert.equal((await stat(audio)).size,total/fps*48000*2*2)
 // Match the cabin level of the Spacetime film. Use one fixed gain so
 // the running lights and the junction retain their full dynamic range.
 const pcm=await readFile(audio)
 let peak=0
 for(let i=0;i<pcm.length;i+=2)peak=Math.max(peak,Math.abs(pcm.readInt16LE(i)))
 assert.ok(peak>32&&peak<32767,'Missing or clipped flight audio')
 const gain=32767*10**(-6.5/20)/peak
 for(let i=0;i<total;i++)assert.ok((await stat(image(i))).size>22000)
 await writeFile(meta,';FFMETADATA1\ntitle=Perilune • Heighliners\n'+chapters.map(c=>
  '[CHAPTER]\nTIMEBASE=1/'+fps+'\nSTART='+c.frame+'\nEND='+c.next+'\ntitle='+c.title+'\n'
 ).join(''))
 for(const lite of [false,true]){
  const width=lite?854:1280,height=lite?480:720
  const file=output+(lite?'-480':'')+'.mp4',tmp=raw+'/encode-'+height+'.mp4'
  const scale=width+':'+height+':flags=lanczos:in_range=full:out_range=tv:out_color_matrix=bt709'
  execFileSync('ffmpeg',['-hide_banner','-loglevel','error','-y','-threads','2','-framerate',String(fps),'-i',raw+'/%04d.png',
   '-f','s16le','-ar','48000','-ac','2','-i',audio,'-i',meta,'-t',String(total/fps),
   '-map','0:v:0','-map','1:a:0','-map_metadata','2','-map_chapters','2','-filter_threads','2',
   '-vf','scale='+scale+',setsar=1,format=yuv420p','-force_key_frames',chapters.map(c=>c.at).join(','),
   '-color_primaries','bt709','-color_trc','bt709','-colorspace','bt709',
   '-af','volume='+gain+',afade=in:d=0.36,afade=out:st=19.3:d=0.7','-c:a','aac','-b:a',lite?'112k':'192k',
   '-c:v','libx264','-preset','medium','-threads','3','-crf',lite?'18':'15','-movflags','+faststart',tmp])
  const {streams,chapters:book}=JSON.parse(execFileSync('ffprobe',['-v','error','-of','json','-show_streams','-show_chapters',tmp]))
  const [v,a]=streams
  assert.deepEqual([v.codec_name,v.width,v.height,+v.nb_frames,+v.duration,v.r_frame_rate],['h264',width,height,total,total/fps,fps+'/1'])
  assert.deepEqual([a.codec_name,+a.channels,+a.duration],['aac',2,total/fps])
  assert.deepEqual(book.map(c=>[c.tags.title,+c.start_time,+c.end_time]),chapters.map(c=>[c.title,c.at,c.next/fps]))
  await chmod(tmp,0o644)
  await rename(tmp,file)
  console.log('Verified',file,(await stat(file)).size,'bytes')
 }
 for(const ext of ['.mp4','.en.vtt'])await copyFile(output+ext,download+ext)
}
