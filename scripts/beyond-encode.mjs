// node --import tsx scripts/beyond-encode.mjs [--publish] [--master]
// Options include --frames DIR, --out DIR, --master-out FILE and
// --posters andromeda:84,city:76 (zero-based chapter frame numbers).
// BEYOND_SCORE can point to another local master of the original Beyond cue.
// Without --publish, the public-sized files go to checks/atlas10/publish.
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {copyFile,mkdir,mkdtemp,readdir,rename,rm,symlink,writeFile} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {basename,dirname,join,resolve} from 'node:path'
import {parseArgs} from 'node:util'
import sharp from 'sharp'
import {chapters,fps,total} from '../src/tour/beyond.ts'

const {values:options}=parseArgs({options:{
 publish:{type:'boolean'},master:{type:'boolean'},'no-master':{type:'boolean'},
 frames:{type:'string'},out:{type:'string'},'master-out':{type:'string'},posters:{type:'string'}
}})
assert.ok(!(options.master&&options['no-master']),'Choose either --master or --no-master.')
assert.ok(!(options['master-out']&&options['no-master']),'--master-out requires a master encode.')
const source=resolve(options.frames??'checks/atlas10/reel')
const output=resolve(options.out??(options.publish?'public':'checks/atlas10/publish'))
const master=resolve(options['master-out']??(options.out?join(output,'Perilune-Beyond.mp4'):'checks/atlas10/Perilune-Beyond.mp4'))
const score=resolve(process.env.BEYOND_SCORE??'checks/masters/Beyond.wav')
const duration=total/fps
const scoreStart=12.5
const fadeIn=1.2,fadeOut=2.3
const frameNumber=(n,width=4)=>String(n).padStart(width,'0')

const posterFrames=new Map(Object.entries({
 andromeda:42,polar:14,midpoint:36,passage:53,city:76,transit:38,lyra:68,pelagos:12
}))
if(options.posters){
 for(const item of options.posters.split(',')){
  const match=/^([a-z]+):(\d+)$/.exec(item.trim())
  assert.ok(match&&posterFrames.has(match[1]),'Invalid poster override '+item)
  posterFrames.set(match[1],Number(match[2]))
 }
}
for(const c of chapters){
 const frame=posterFrames.get(c.clip)
 assert.ok(Number.isInteger(frame)&&frame>=0&&frame<c.length,
  'Poster for '+c.clip+' must be between 0 and '+(c.length-1)+'.')
}

function inspect(file){
 return JSON.parse(execFileSync('ffprobe',[
  '-v','error','-show_streams','-show_format','-show_chapters','-of','json',file
 ],{encoding:'utf8'}))
}

async function linkFrames(dir){
 let dimensions
 for(const c of chapters){
  const scene=join(source,c.clip)
  const found=new Set((await readdir(scene)).filter(name=>/^\d{4}\.jpg$/.test(name)))
  assert.equal(found.size,c.length,c.clip+' must contain exactly '+c.length+' numbered JPEG frames.')
  // Use one image sequence so FFmpeg keeps an exact 24 fps time base across
  // chapter boundaries. The links preserve the independently numbered takes.
  for(let n=0;n<c.length;n++){
   const name=frameNumber(n)+'.jpg'
   assert.ok(found.has(name),'Missing frame '+join(scene,name))
   const file=join(scene,name)
   const {format,width,height}=await sharp(file).metadata()
   assert.equal(format,'jpeg',file+' must contain a JPEG image.')
   if(!dimensions){
    assert.ok(width===1280&&height===720||width===1920&&height===1080,
     'Beyond source frames must be 1280×720 or 1920×1080.')
    dimensions={width,height}
   }
   assert.deepEqual([width,height],[dimensions.width,dimensions.height],file+' has different dimensions.')
   await symlink(file,join(dir,frameNumber(c.frame+n,6)+'.jpg'))
  }
 }
 return dimensions
}
function chapterMetadata(){
 return ';FFMETADATA1\ntitle=Beyond\nartist=Perilune\n'+chapters.map(c=>
  '[CHAPTER]\nTIMEBASE=1/1000\nSTART='+Math.round(c.at*1000)+'\nEND='+Math.round(c.next/fps*1000)+'\ntitle='+c.title+'\n'
 ).join('')
}

async function artwork(dir){
 const rows=[]
 const posters=join(dir,'beyond-posters')
 await mkdir(posters)
 for(const c of chapters){
  const sourceFrame=join(source,c.clip,frameNumber(posterFrames.get(c.clip))+'.jpg')
  await sharp(sourceFrame).toColourspace('srgb').webp({quality:93,effort:5}).toFile(join(posters,c.clip+'.webp'))
  const input=await sharp(sourceFrame).resize(256,144,{kernel:'lanczos3'}).toColourspace('srgb').png().toBuffer()
  rows.push({input,top:c.i*144,left:0})
 }
 await sharp({create:{width:256,height:144*chapters.length,channels:3,background:'#040911'}})
  .composite(rows).webp({quality:91,effort:5}).toFile(join(dir,'beyond.webp'))
}

function encode(dir,frames,metadata,{name,width,height,preset,crf,audio,cap}){
 const destination=join(dir,name)
 const starts=chapters.map(c=>c.at).join(',')
 const color='scale='+width+':'+height+':flags=lanczos+accurate_rnd:in_color_matrix=bt601:out_color_matrix=bt709:in_range=full:out_range=limited,setsar=1,format=yuv420p'
 const audioFilter=[
  'atrim=start='+scoreStart+':duration='+duration,'asetpts=PTS-STARTPTS',
  'afade=t=in:st=0:d='+fadeIn+':curve=qsin',
  'afade=t=out:st='+(duration-fadeOut)+':d='+fadeOut+':curve=qsin'
 ].join(',')
 console.log('Encoding',name,width+'×'+height)
 execFileSync('ffmpeg',[
  '-hide_banner','-loglevel','error','-nostdin','-y',
  '-threads','2','-framerate',String(fps),'-start_number','0','-i',join(frames,'%06d.jpg'),
  '-i',score,'-f','ffmetadata','-i',metadata,'-map','0:v:0','-map','1:a:0',
  '-map_metadata','2','-map_chapters','2','-t',String(duration),
  '-filter_threads','2','-vf',color,'-af',audioFilter,
  '-c:v','libx264','-preset',preset,'-crf',String(crf),'-threads','4','-profile:v','high',
  '-g','48','-force_key_frames',starts,'-video_track_timescale','24000',
  '-colorspace','bt709','-color_primaries','bt709','-color_trc','bt709','-color_range','tv',
  ...(cap?['-maxrate',cap+'k','-bufsize',cap*2+'k']:[]),
  '-c:a','aac','-b:a',audio,'-ar','48000','-ac','2','-movflags','+faststart',destination
 ],{stdio:'inherit'})
 return destination
}

function verify(file,{width,height}){
 const {streams,format,chapters:book}=inspect(file)
 const videos=streams.filter(stream=>stream.codec_type==='video')
 const audios=streams.filter(stream=>stream.codec_type==='audio')
 assert.equal(videos.length,1,file+' has the wrong number of video tracks.')
 assert.equal(audios.length,1,file+' has the wrong number of audio tracks.')
 const [video]=videos,[audio]=audios
 assert.deepEqual([video.width,video.height,video.codec_name,video.pix_fmt,video.color_space,video.r_frame_rate,+video.nb_frames],
  [width,height,'h264','yuv420p','bt709',fps+'/1',total])
 assert.deepEqual([audio.codec_name,audio.sample_rate,audio.channels],['aac','48000',2])
 assert.ok(Math.abs(+format.duration-duration)<.006,file+' has the wrong duration.')
 assert.ok(Math.abs(+audio.duration-duration)<.025,file+' audio has the wrong duration.')
 assert.equal(book.length,chapters.length,file+' has the wrong number of chapters.')
 for(const [i,c] of chapters.entries()){
  assert.equal(book[i].tags.title,c.title)
  assert.ok(Math.abs(+book[i].start_time-c.at)<.002&&Math.abs(+book[i].end_time-c.next/fps)<.002,
   'Wrong chapter timing for '+c.title+'.')
 }
}

async function publish(file,target){
 const parent=dirname(target)
 await mkdir(parent,{recursive:true})
 const stage=await mkdtemp(join(parent,'.beyond-'))
 try{
  const next=join(stage,basename(target))
  await copyFile(file,next)
  await rename(next,target)
 }finally{
  await rm(stage,{recursive:true,force:true})
 }
}

const music=inspect(score)
assert.ok(music.streams.some(stream=>stream.codec_type==='audio'),'Beyond score is missing an audio track.')
assert.ok(+music.format.duration>=scoreStart+duration,'Beyond score must run through '+(scoreStart+duration)+' seconds.')
const staging=await mkdtemp(join(tmpdir(),'perilune-beyond-'))
try{
 const frames=join(staging,'frames')
 await mkdir(frames)
 const dimensions=await linkFrames(frames)
 const nativeHD=dimensions.width===1920
 assert.ok(nativeHD||!(options.master||options['master-out']),'A 1080p master requires native 1920×1080 source frames.')
 const metadata=join(staging,'chapters.ffmetadata')
 await writeFile(metadata,chapterMetadata())
 await artwork(staging)
 const formats=[
  {name:'beyond.mp4',width:1280,height:720,preset:'slow',crf:15,audio:'256k'},
  {name:'beyond-480.mp4',width:854,height:480,preset:'medium',crf:17,audio:'160k',cap:2300}
 ]
 if(options.publish&&!nativeHD)throw Error('Use 1920 × 1080 source frames for the Full HD edition.')
 if(nativeHD&&(options.publish||!options['no-master']))formats.push({
  name:'Perilune-Beyond.mp4',width:1920,height:1080,preset:'slow',crf:14,audio:'256k',target:master
 })
 for(const format of formats)verify(encode(staging,frames,metadata,format),format)
 const assets=[...formats.filter(f=>!f.target||!options['no-master']).map(f=>[f.name,f.target??join(output,f.name)]),
  ...(options.publish?[['Perilune-Beyond.mp4',join(output,'beyond-1080.mp4')]]:[]),
  ...['beyond.webp',...chapters.map(c=>'beyond-posters/'+c.clip+'.webp')].map(name=>[name,join(output,name)])]
 for(const [name,target] of assets)await publish(join(staging,name),target)
 console.log('Verified and wrote',formats.length,'42-second editions with 8 chapters and native-size posters.')
 if(!options.publish&&!options.out)console.log('Stream assets are staged in '+output+'. Use --publish to write public production assets.')
}finally{
 await rm(staging,{recursive:true,force:true})
}
