// Every shot is an integration of the same Starbase daylight trajectory.
// Shoot the rapidly changing moments in real time, then compress coast and insertion.
export const fps=24,total=864,endCard=828
export const takes=[
 ['pad',0,-10,-4,'tower',1.18,.91],
 ['ignition',96,-2.7,1.3,'tower',.79,.84],
 ['tower',192,2.5,8,'tower',.96,1.06],
 ['sound',288,46,57.65,'down',1.02,1],
 ['staging',396,138,143,'director',.84,.77],
 ['separation',516,144.65,148.65,'interstage',1,.98],
 ['upper',612,195,285,'chase',.85,1.02],
 ['orbit',720,574,594,'chase',.96,.79],
 ['end',828,594,594,'chase',.79,.79]
].map(([id,start,from,to,camera,z1,z2])=>({id,start,from,to,camera,z1,z2}))
export function take(frame){
 const i=takes.findLastIndex(t=>t.start<=frame)
 if(i<0||frame>total)throw Error('Outside the film')
 const {id,start,from,to,camera:defaultCamera,z1,z2}=takes[i]
 const n=(takes[i+1]?.start??total)-start
 const t=Math.min(1,(frame-start)/(n-1)),u=t*t*(3-2*t)
 const time=from+(to-from)*t
 let camera=defaultCamera,zoom=z1+(z2-z1)*u,yaw=0,tilt=0
 if(id==='sound'&&t>=.34){
  camera='chase';zoom=.86+.19*t;tilt=.12-.12*t;yaw=.54-.42*t
 }
 if(id==='staging'){yaw=.19-.34*t;tilt=.12-.24*t}
 if(id==='upper'){yaw=.64-.92*t;tilt=.12-.28*t}
 if(id==='orbit'||id==='end'){
  const p=id==='end'?1:t
  yaw=.36+.89*p;tilt=.105-.085*p
 }
 return {id,frame,time,camera,zoom,yaw,tilt,epoch:7.25*3600}
}
