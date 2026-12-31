import {execFileSync} from 'node:child_process'
import {rename} from 'node:fs/promises'
import assert from 'node:assert/strict'

export async function encodeCapture({width,height,folder,total,fps,video}){
 const tmp=folder+'/film.mp4'
 execFileSync('ffmpeg',['-hide_banner','-loglevel','error','-y','-framerate',String(fps),
  '-i',folder+'/%04d.png','-frames:v',String(total),'-an','-vf','scale=out_color_matrix=bt709',
  '-c:v','libx264','-preset','medium','-crf','15','-threads','2','-pix_fmt','yuv420p',
  '-colorspace','bt709','-color_primaries','bt709','-color_trc','bt709','-movflags','+faststart',tmp])
 const {streams}=JSON.parse(execFileSync('ffprobe',['-v','error','-show_streams','-of','json',tmp],{encoding:'utf8'}))
 assert.equal(streams.length,1)
 const [v]=streams
 assert.deepEqual([v.codec_name,v.pix_fmt,v.width,v.height,+v.nb_frames,+v.duration],['h264','yuv420p',width,height,total,total/fps])
 await rename(tmp,video)
 console.log('Verified',video,width,height,total,'frames',fps,'fps')
}
