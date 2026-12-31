import type {Plan} from './plans'
import type {RecordEntry} from './tracker'
import {elapsed} from '../../ui/icons'

const mark:Record<string,string>={
 passage:'<ellipse cx="35" cy="51" rx="14" ry="23"/><path d="M32 28l29-6c8-1 14 9 14 21S69 64 62 66l-25 8M23 51h24m8-16 13-3m-12 30 12-4M13 57l47-11-7-3m7 3-5 5"/>',
 vernii:'<path d="M23 26v43m50-43v43M17 63h62M31 33l17-10 17 10-17 26zM31 33h34M42 33l6 26 6-26M38 70l10 6 10-6"/>',
 thumper:'<path d="M17 62q13-12 30-7t31 1M22 69q13-10 29-5t20 2M42 56V23h12v33M36 29h24M34 38q-8 4 0 8m28-8q8 4 0 8M28 34q-15 8 0 16m40-16q15 8 0 16"/>',
 moonshot:'<circle cx="26" cy="59" r="13"/><circle cx="69" cy="29" r="6"/><path d="M37 67Q93 42 79 24T30 44M50 25l10 1-4 9"/>',
 dock:'<g transform="rotate(-24 48 48)"><path d="M38 43h20v10H38zM31 48h7m20 0h7M48 38v23M19 48H9m68 0h10"/><path d="M18 29h13v38H18zM65 29h13v38H65zM18 42h13M18 54h13M65 42h13M65 54h13"/></g>',
 storm:'<path d="M19 32q30-12 57 3M13 44Q31 34 46 41M64 46q10 6 19 3M18 59q8-6 21 0M59 66q10-2 14-7M53 28 37 51h14l-7 21 19-28H49z"/>',
 rift:'<path d="M14 39l14-10 14 8 6-10 11 12 10-7 14 5M17 51q8-7 16 0t16 0t16 0 15 0M28 66q6-5 12 0t13 0 13 0"/>',
 repair:'<path d="M27 29a22 22 0 0 1 43 2L58 43H37zM21 36q-9 12-1 27l8 3M76 36q9 12 0 27l-8 3M28 44v12a20 18 0 0 0 40 0V44M39 59h18M48 50v18"/>',
 eagle:'<path d="M14 61q34 15 68 0M24 64l12-17h24l12 17M33 45V33l8-8h14l8 8v12zM42 37h12M48 25V15M22 18l9 9M65 27l9-9"/>',
 carrier:'<path d="M48 13l9 16-2 19 4 25-11-5-11 5 4-25-2-19zM28 31l-6 8v23h8l4-22zM68 31l6 8v23h-8l-4-22zM33 46h8m14 0h8M48 77v6"/>',
 twins:'<circle cx="32" cy="36" r="13"/><circle cx="62" cy="32" r="8"/><path d="M16 63q28-20 62 2M29 70q12-9 23-5M61 15v4M76 32h5M73 20l4-4"/>',
 polar:'<path d="M18 64q32-20 62 0M15 42l10-17v17l11-22v23l12-16v24l15-18v19l14-14v10"/>',
 signal:'<g transform="rotate(-18 48 48)"><circle cx="48" cy="48" r="15"/><path d="M32 44C5 43-2 56 48 56s44-13 16-12M28 42a21 21 0 0 1 40 0M37 67q11 6 23 0"/></g>'
}
export function badge(p:Plan){
 return '<svg class="flight-badge" xmlns="http://www.w3.org/2000/svg" width="100" height="100" viewBox="0 0 96 96" fill="none" stroke="'+p.tint+'" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+
 '<circle cx="48" cy="48" r="46" fill="#081725" stroke-width="1.5"/><circle cx="48" cy="48" r="41.5" stroke-dasharray="1 4.42" opacity=".66" stroke-width="1"/>'+mark[p.id]+'</svg>'
}
export function photo(p:Plan){
 return import.meta.env.BASE_URL+(p.port?'imperium/':'explore/')+p.photo+'.webp'
}
async function picture(src:string){
 const image=new Image()
 image.src=src;await image.decode()
 return image
}
// Render a shareable log from completed flight samples only. The card excludes
// personal notes, account identifiers, voice interaction and wall-clock dates.
export async function exportCard(p:Plan,r:RecordEntry){
 const surface=document.createElement('canvas'),w=1400,h=1540
 surface.width=w;surface.height=h
 const c=surface.getContext('2d',{alpha:false})
 if(!c)throw Error('Canvas unavailable')
 const [img,stamp,logo]=await Promise.all([
  picture(photo(p)),picture('data:image/svg+xml;charset=utf-8,'+encodeURIComponent(badge(p))),
  picture(import.meta.env.BASE_URL+'mark.svg'),document.fonts.ready
 ])
 c.fillStyle='#06101b';c.fillRect(0,0,w,h)
 const scale=Math.max(w/img.width,705/img.height)
 c.save();c.beginPath();c.rect(0,0,w,705);c.clip()
 c.drawImage(img,(w-img.width*scale)*.5,(705-img.height*scale)*.47,img.width*scale,img.height*scale)
 c.restore()
 const sky=c.createLinearGradient(0,0,0,705)
 sky.addColorStop(0,'#06101bd4');sky.addColorStop(.28,'#06101b24')
 sky.addColorStop(.5,'#06101b0d');sky.addColorStop(.84,'#06101bee');sky.addColorStop(1,'#06101b')
 c.fillStyle=sky;c.fillRect(0,0,w,705)
 c.drawImage(logo,69,55,61,61)
 const draw=(text:string,x:number,y:number,font:string,color='#ecf7ff',size=1220,end=false)=>{
  c.fillStyle=color;c.font=font;c.textAlign=end?'right':'left';c.fillText(text,x,y,size)
 }
 const fixed='500 24px "IBM Plex Mono",monospace'
 draw('P E R I L U N E',153,97,'650 36px Space,sans-serif')
 draw('MISSION   /   '+p.number,w-70,97,fixed,p.tint,660,true)
 c.drawImage(stamp,w-301,396,239,239)
 draw('FLIGHT COMPLETE',70,491,fixed,p.tint)
 draw(p.title,66,588,'600 91px Space,sans-serif','#f2faff',965)
 draw(p.vehicle,71,649,'500 33px Inter,sans-serif','#c6d6e5')
 draw('FLIGHT TIME',72,744,fixed,p.tint)
 draw('OBJECTIVE',341,744,fixed,p.tint)
 draw('READING',w-70,744,fixed,p.tint,380,true)
 const pitch=Math.min(117,590/r.stamps.length)
 r.stamps.forEach((s,j)=>{
  const y=790+pitch*j
  c.fillStyle='#293e4e';c.fillRect(70,y-16,w-140,2)
  draw(elapsed(s.time),72,y+pitch*.45,'500 28px "IBM Plex Mono",monospace','#bbcdda',235)
  draw(p.steps[j].title,340,y+pitch*.45,'560 30px Inter,sans-serif','#eff8ff',535)
  draw(s.reading,w-70,y+pitch*.45,'500 27px "IBM Plex Mono",monospace',p.tint,437,true)
 })
 c.fillStyle='#1f3143';c.fillRect(70,h-150,w-140,2)
 draw('PERILUNE   /   FLIGHT JOURNAL',70,h-76,fixed,'#8ba4ba')
 const site=new URL(import.meta.env.BASE_URL,document.baseURI)
 draw(site.host+site.pathname,w-70,h-76,fixed,'#b7d5e5',650,true)
 const blob=await new Promise<Blob|null>(resolve=>surface.toBlob(resolve))
 if(!blob)throw Error('Export unavailable')
 const a=document.createElement('a')
 a.href=URL.createObjectURL(blob);a.download='Perilune-'+p.id+'.png'
 document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),60000)
}
