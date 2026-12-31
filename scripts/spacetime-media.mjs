// Run node --import tsx scripts/spacetime-media.mjs after capturing the film
// and its in-game sound effects. Encode both editions from the raw frames.
import {mkdir,readFile,stat,writeFile,copyFile,chmod} from 'node:fs/promises'
import {execFileSync} from 'node:child_process'
import assert from 'node:assert/strict'
import sharp from 'sharp'
import {chapters,total,fps} from '../src/tour/spacetime.ts'

const dir='checks/paths/film',output='public/spacetime',audio=dir+'/stereo.wav'
const image=n=>dir+'/frames/'+String(n).padStart(4,'0')+'.png'
const wave=await readFile(audio)
assert.equal(wave.readUInt32LE(24),48000)
assert.equal(wave.readUInt32LE(40),20*48000*2*3)
const onlyPhotos=process.argv.includes('--photos-only')
const onlyVideo=process.argv.includes('--video-only')
if(!onlyVideo){
 await mkdir(output+'-posters',{recursive:true})
 const panels=[]
 for(const c of chapters){
  const source=image(c.poster)
  const {width,height}=await sharp(source).metadata()
  assert.deepEqual([width,height],[1600,900])
  const file=output+'-posters/'+(c.i+1)+'.webp'
  await sharp(source).webp({quality:93,effort:5}).toFile(file)
  await chmod(file,0o644)
  const input=await sharp(source).resize(256,144).png().toBuffer()
  panels.push({input,top:144*c.i,left:0})
  console.log(c.poster,c.title,file)
 }
 await sharp({create:{width:256,height:144*panels.length,channels:3,background:'#000'}})
  .composite(panels).webp({quality:91}).toFile(output+'.webp')
 await chmod(output+'.webp',0o644)
}
if(!onlyPhotos){
 for(let f=0;f<total;f++)assert.ok((await stat(image(f))).size>5000)
 const meta=dir+'/chapters.txt'
 await writeFile(meta,';FFMETADATA1\ntitle=Perilune • Spacetime\n'+chapters.map(c=>
  '[CHAPTER]\nTIMEBASE=1/'+fps+'\nSTART='+c.frame+'\nEND='+c.next+'\ntitle='+c.title+'\n'
 ).join(''))
 for(const lite of [false,true]){
  const file=output+(lite?'-480':'')+'.mp4'
  const scale=(lite?'854:480':'1600:900')+':flags=lanczos:in_range=full:out_range=tv:out_color_matrix=bt709'
  execFileSync('ffmpeg',['-hide_banner','-loglevel','error','-y','-threads','2','-framerate',String(fps),'-i',dir+'/frames/%04d.png','-i',audio,
   '-i',meta,'-map','0:v:0','-map','1:a:0','-map_metadata','2','-map_chapters','2','-filter_threads','2',
   '-vf','scale='+scale+',setsar=1,format=yuv420p,fade=in:0:6,fade=out:467:13','-force_key_frames',chapters.map(c=>c.at).join(','),
   '-color_primaries','bt709','-color_trc','bt709','-colorspace','bt709','-c:v','libx264','-preset','medium','-threads','3',
   '-crf',lite?'20':'15','-c:a','aac','-b:a',lite?'112k':'224k','-movflags','+faststart',file])
  const {streams,chapters:book}=JSON.parse(execFileSync('ffprobe',['-v','error','-of','json','-show_streams','-show_chapters',file]))
  const [v,a]=streams
  assert.deepEqual([v.codec_name,+v.nb_frames,+v.duration],['h264',total,20])
  assert.deepEqual([a.codec_name,+a.channels,+a.duration],['aac',2,20])
  assert.deepEqual(book.map(c=>c.tags.title),chapters.map(c=>c.title))
  await chmod(file,0o644)
  console.log('Verified',file,(await stat(file)).size,'bytes')
 }
 await copyFile(output+'.mp4','checks/Perilune-Spacetime.mp4')
 await copyFile(output+'.en.vtt','checks/Perilune-Spacetime.en.vtt')
}
