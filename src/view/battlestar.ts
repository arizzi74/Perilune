import * as T from 'three'
import type {Flight} from '../sim/flight'
import {seeded,TAU} from '../sim/math'
import {VIPER_LAUNCH} from '../sim/viper'

// CV-73. Stations are in metres, increasing from the bow toward the drives.
// Each closed frame gives z, x, y, half beam, half height and corner setbacks.
type Point=[number,number,number]
type Frame=[number,number,number,number,number,number,number?]
type Paint=number|number[]
const shell=0xb3b4af, silver=0xd5d3c8, alloy=0x8e9599, grey=0x6a747d, iron=0x46525e
const carbon=0x252d36, voidBlack=0x0d1520, red=0xad302c, bronze=0xac8667
const ice=0xb4e3ff, blue=0x5ca7ed, gold=0xffbc68, white=0xfff6df
const signs=[-1,1]

// A repeating field of staggered welds, access plates and tiny fasteners.
// Tangent normals keep the plate relief independent of the model's scene scale.
function plating(){
 const size=512,random=seeded(5663),skin=new Uint8Array(size*size*4),relief=new Uint8Array(skin.length)
 function paint(x:number,y:number,w:number,h:number,value:number){
  for(let j=0;j<h;j++)for(let i=0;i<w;i++){
   const k=4*(((y+j)&511)*size+((x+i)&511))
   skin[k]=skin[k+1]=skin[k+2]=value;skin[k+3]=255
  }
 }
 paint(0,0,size,size,84)
 for(let row=0;row<16;row++){
  const y=row*32
  let x=Math.floor(random()*63),remaining=512
  while(remaining){
   const w=Math.min(remaining,(1+Math.floor(random()*5))*16)
   const level=165+Math.floor(random()*75)
   paint(x+1,y+1,w-1,31,level)
   paint(x+1,y+1,w-1,1,243)
   paint(x+1,y+1,1,31,221)
   paint(x+1,y+31,w-1,1,132)
   for(const a of [3,w-4])for(const b of [3,28])paint(x+a,y+b,1,1,80)
   if(w>30&&random()<.38){
    const len=Math.floor(w*.4)
    paint(x+5,y+5,len,17,100);paint(x+6,y+6,len-2,15,level-22)
    paint(x+7,y+6,len-3,1,227);paint(x+len,y+12,2,4,91)
   }
   if(random()<.18)for(let k=0;k<4;k++)paint(x+w-13,y+8+k*3,9,2,78)
   if(random()<.46)paint(x+6,y+26,6,2,112)
   x+=w;remaining-=w
  }
 }
 for(let j=0;j<size;j++)for(let i=0;i<size;i++){
  const k=4*(j*size+i),s=(a:number,b:number)=>skin[4*(((j+b)&511)*size+((i+a)&511))]
  const nx=(s(-1,0)-s(1,0))*.0038,ny=(s(0,-1)-s(0,1))*.0038,z=127/Math.hypot(nx,ny,1)
  relief[k]=128+nx*z;relief[k+1]=128+ny*z;relief[k+2]=128+z;relief[k+3]=255
 }
 for(let k=0;k<skin.length;k+=4)skin[k]=skin[k+1]=skin[k+2]=skin[k]+random()*18-9
 function texture(bytes:Uint8Array){
  const map=new T.DataTexture(bytes,size,size)
  map.wrapS=map.wrapT=T.RepeatWrapping
  map.magFilter=T.LinearFilter;map.minFilter=T.LinearMipMapLinearFilter
  map.generateMipmaps=true;map.needsUpdate=true
  return map
 }
 return {map:texture(skin),normalMap:texture(relief)}
}

// Model the soft falloff of the bay light strips in ship space. This also
// lights the parked aircraft without adding lights to the planet or lander.
function hullMaterial(){
 const metal=new T.MeshStandardMaterial({...plating(),vertexColors:true,metalness:.34,roughness:.64})
 metal.onBeforeCompile=shader=>{
  shader.vertexShader='varying vec3 station;\n'+shader.vertexShader.replace(
   '#include <begin_vertex>','#include <begin_vertex>\nstation=position;')
  shader.fragmentShader='varying vec3 station;\n'+shader.fragmentShader.replace(
   '#include <emissivemap_fragment>',`
    #include <emissivemap_fragment>
    vec3 bay=vec3(abs(station.x)-213.,station.yz);
    if(bay.x>=-34.6&&bay.x<53.&&bay.z>=-433.&&bay.z<=472.&&bay.y>=-17.1&&bay.y<10.1){
     float passage=max(abs(mod(bay.z+379.,26.)-13.)-8.,0.);
     float lamp=max(abs(mod(bay.z+411.25,20.5)-10.25)-6.9,0.);
     vec3 amber=vec3(bay.x+34.,bay.y-3.,passage*2.);
     vec3 white=vec3(abs(bay.x)-15.,bay.y-8.86,lamp*3.);
     vec3 blue=vec3(abs(bay.x)-22.,bay.y+16.45,lamp*3.);
     float ports=min(min(abs(bay.z+277.)-42.,abs(bay.z-282.)-44.),
                     min(abs(bay.z+126.)-49.,abs(bay.z-127.)-49.));
     if(station.x>0.)ports=min(ports,abs(bay.z)-20.);
     vec3 mouth=vec3(bay.x-48.,min(abs(bay.y-5.6),abs(bay.y+14.5)),max(ports,0.));
     vec3 spill=vec3(.06,.12,.19)+vec3(3.2,1.36,.41)/(1.+dot(amber,amber)*.041)
        +vec3(.91,1.65,2.4)/(1.+dot(white,white)*.0076)
        +vec3(.12,.49,1.61)/(1.+dot(blue,blue)*.057)
        +vec3(.69,1.44,2.56)/(1.+dot(mouth,mouth)*.043);
     totalEmissiveRadiance+=(diffuseColor.rgb+.074)*spill*(1.-smoothstep(49.,53.,abs(bay.x)));
    }
    vec3 tube=station-vec3(${catapultBack.toFixed(1)},${VIPER_LAUNCH.y.toFixed(2)},${VIPER_LAUNCH.z.toFixed(1)});
    if(tube.x>=0.&&tube.x<${(VIPER_LAUNCH.mouthX-catapultBack).toFixed(1)}&&abs(tube.y)<2.3&&abs(tube.z)<3.62){
     float gap=abs(mod(tube.x+0.07,3.3125)-1.65);
     vec3 ceilingLamp=vec3(gap,tube.y-2.14,abs(tube.z)-1.64);
     vec3 sillLamp=vec3(gap,tube.y+2.06,abs(tube.z)-1.89);
     vec3 bounce=vec3(.13,.21,.33)+vec3(.94,1.42,2.)/(1.+dot(ceilingLamp,ceilingLamp)*1.8)
               +vec3(.17,.55,1.1)/(1.+dot(sillLamp,sillLamp)*2.1);
     totalEmissiveRadiance+=(diffuseColor.rgb+.034)*bounce;
    }
   `)
 }
 return metal
}

function ring([z,x,y,w,h,a,b=a]:Frame):Point[]{
 return [[x+w,y+h-b,z],[x+w-a,y+h,z],[x-w+a,y+h,z],[x-w,y+h-b,z],
  [x-w,y-h+b,z],[x-w+a,y-h,z],[x+w-a,y-h,z],[x+w,y-h+b,z]]
}
function mixFrame(a:Frame,b:Frame,z:number):Frame{
 const t=(z-a[0])/(b[0]-a[0])
 return a.map((n,i)=>n!+((b[i]??b[5])-n!)*t) as Frame
}
function frameAt(frames:Frame[],z:number){
 const i=frames.findIndex(f=>f[0]>=z)
 if(i===0)return frames[0]
 if(i===-1)return frames[frames.length-1]
 return mixFrame(frames[i-1],frames[i],z)
}
function raised(f:Frame,x:number,y:number):Frame{
 return [f[0],f[1],f[2],f[3]+x,f[4]+y,f[5]+x*.28,(f[6]??f[5])+y*.28]
}

// Polygons share a draw call, including the many small fittings. UVs follow
// the dominant face plane so adjacent facets keep the same panel density.
class Batch{
 private p:number[]=[]
 private c:number[]=[]
 private n:number[]=[]
 private uv:number[]=[]
 private index:number[]=[]
 private color=new T.Color()
 private normal=new T.Vector3()
 private edge=new T.Vector3()
 face(points:Point[],tint:number,shade=1){
  const [a,b,c]=points,start=this.p.length/3
  const n=this.normal.set(b[0]-a[0],b[1]-a[1],b[2]-a[2])
    .cross(this.edge.set(c[0]-a[0],c[1]-a[1],c[2]-a[2])).normalize()
  const v=this.color.setHex(tint).multiplyScalar(shade)
  const x=Math.abs(n.x),y=Math.abs(n.y),z=Math.abs(n.z)
  for(const p of points){
   this.p.push(...p);this.c.push(v.r,v.g,v.b);this.n.push(n.x,n.y,n.z)
   this.uv.push((x>y&&x>z?p[1]:p[0])/148,(z>x&&z>y?p[1]:p[2])/110)
  }
  for(let i=1;i<points.length-1;i++)this.index.push(start,start+i,start+i+1)
 }
 connect(a:Point[],b:Point[],color:Paint){
  for(let i=0;i<a.length;i++){
   const j=(i+1)%a.length
   this.face([a[i],a[j],b[j],b[i]],typeof color==='number'?color:color[i%color.length])
  }
 }
 loft(frames:Frame[],paint:Paint,caps=true){
  let a=ring(frames[0])
  const end=typeof paint==='number'?paint:paint[3]
  if(caps)this.face([...a].reverse(),end)
  for(let i=1;i<frames.length;i++){
   const b=ring(frames[i]);this.connect(a,b,paint);a=b
  }
  if(caps)this.face(a,end)
 }
 box(x:number,y:number,z:number,w:number,h:number,l:number,color:number){
  const a=x-w*.5,b=x+w*.5,c=y-h*.5,d=y+h*.5,u=z-l*.5,v=z+l*.5
  const p:Point[]=[[a,c,u],[b,c,u],[b,d,u],[a,d,u]],q:Point[]=[[a,c,v],[b,c,v],[b,d,v],[a,d,v]]
  this.connect(p,q,color);this.face(p.reverse(),color);this.face(q,color)
 }
 beam(a:Point,b:Point,width:number,height:number,color:number){
  const dir=new T.Vector3(...b).sub(new T.Vector3(...a)).normalize()
  const u=(Math.abs(dir.y)>.95?new T.Vector3(1,0,0):new T.Vector3(0,1,0)).cross(dir).normalize()
  const v=new T.Vector3().crossVectors(dir,u)
  const cap=(p:Point)=>[[-1,-1],[1,-1],[1,1],[-1,1]].map(([i,j])=>
   new T.Vector3(...p).addScaledVector(u,i*width*.5).addScaledVector(v,j*height*.5).toArray() as Point)
  const p=cap(a),q=cap(b)
  this.connect(p,q,color);this.face(p.reverse(),color);this.face(q,color)
 }
 horizontalRail(points:Point[],width:number,height:number,color:number){
  const sections=points.map(([x,y,z],i):Point[]=>{
   const a=points[Math.max(0,i-1)],b=points[Math.min(points.length-1,i+1)]
   const dx=b[0]-a[0],dz=b[2]-a[2],scale=width*.5/Math.hypot(dx,dz)
   const u=dz*scale,w=-dx*scale,h=height*.5
   return [[x-u,y-h,z-w],[x+u,y-h,z+w],[x+u,y+h,z+w],[x-u,y+h,z-w]]
  })
  this.face([...sections[0]].reverse(),color)
  for(let i=1;i<sections.length;i++)this.connect(sections[i-1],sections[i],color)
  this.face(sections.at(-1)!,color)
 }
 // Constant-section octagonal armor plate with short bevels at either end.
 block(x:number,y:number,z:number,w:number,h:number,l:number,color:Paint,cut=.24){
  const a=w*.5,b=h*.5,c=Math.min(a,b)*cut
  const f:Frame=[z-l*.5,x,y,a,b,c]
  this.loft([f,[z+l*.5,x,y,a,b,c]],color)
 }
 geometry(){
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(this.p,3))
  g.setAttribute('normal',new T.Float32BufferAttribute(this.n,3))
  g.setAttribute('color',new T.Float32BufferAttribute(this.c,3))
  g.setAttribute('uv',new T.Float32BufferAttribute(this.uv,2))
  g.setIndex(this.index)
  return g
 }
}
type Yard={armor:Batch,lights:Batch,drives:Batch,halos:Beacon[],jets:Jet[]}
type Beacon={p:Point,size:number,tint:number,engine?:boolean}
type Jet={p:Point,r:number}
function nav(yard:Yard,p:Point,color:number,size=11){
 yard.lights.box(...p,2.1,1.8,2.1,color)
 yard.halos.push({p,size,tint:color})
}
function band(mesh:Batch,frames:Frame[],from:number,to:number,color:Paint,raise=1){
 const stations=[frameAt(frames,from),...frames.filter(f=>f[0]>from&&f[0]<to),frameAt(frames,to)]
 const outer=stations.map(f=>raised(f,raise,raise))
 mesh.loft(outer,color,false)
 mesh.connect(ring(stations[0]),ring(outer[0]),color)
 mesh.connect(ring(outer.at(-1)!),ring(stations.at(-1)!),color)
}
function windowRow(yard:Yard,x:number,y:number,z:number,length:number,n:number,tint:number,seed=8){
 const random=seeded(seed)
 for(let i=0;i<n;i++){
  if(random()<.17)continue
  yard.lights.box(x,y,z+length*(.5-(i+.5)/n),.65,.88,length/n*(.38+random()*.35),random()<.23?white:tint)
 }
}
function radome(m:Batch,x:number,y:number,z:number,r:number){
 const circle=(a:number,h:number):Point[]=>Array.from({length:12},(_,i)=>
  [x+a*r*Math.cos(i*TAU/12),y+h*r,z-a*r*Math.sin(i*TAU/12)])
 m.connect(circle(1.13,-.61),circle(1.13,0),iron)
 m.connect(circle(1.13,0),circle(1,.17),alloy)
 m.connect(circle(1,.17),circle(.86,.64),shell)
 m.connect(circle(.86,.64),circle(.54,.92),silver)
 m.face(circle(.54,.92),silver)
}

function bow(yard:Yard){
 const {armor:m,lights:l}=yard
 const hull:Frame[]=[
  [-720,0,-1,48,13,16,6],[-696,0,-2,83,23,26,10],[-589,0,-2,127,33,28,12],
  [-510,0,0,148,34,32,14],[-444,0,0,142,36,32,15],[-348,0,0,91,36,21,14],[-290,0,0,69,34,19,15]
 ]
 m.loft(hull,[grey,iron,grey,carbon,iron,grey,iron,carbon])
 const keel:Frame[]=[
  [-702,0,-15,56,8,22,6],[-608,0,-30,105,19,36,15],[-494,0,-36,131,28,43,20],
  [-422,0,-35,118,27,42,19],[-333,0,-27,68,16,20,10],[-300,0,-21,56,14,18,10]
 ]
 m.loft(keel,[iron,alloy,iron,grey,alloy,shell,alloy,grey])
 for(const z of [-638,-560,-488,-402,-351])band(m,keel,z,z+7,alloy,1.8)
 band(m,keel,-601,-579,red)
 // The armored bow has two lifted shoulders above a recessed central channel.
 for(const s of signs){
  const guard:Frame[]=[
   [-714,s*34,9,29,9,11,6],[-675,s*51,18,43,18,20,13],[-576,s*76,28,66,24,28,18],
   [-511,s*86,31,76,29,35,22],[-458,s*85,31,74,28,32,21],[-385,s*65,27,54,24,23,17],
   [-325,s*49,22,39,19,16,12],[-298,s*36,19,29,15,12,10]
  ]
  m.loft(guard,[alloy,shell,alloy,grey,iron,iron,grey,grey])
  for(const z of [-679,-648,-571,-522,-466,-428,-370,-326]){
   band(m,guard,z,z+4,iron,.8);band(m,guard,z+4,z+10,alloy,2.1)
  }
  band(m,guard,-624,-601,red,1.45);band(m,guard,-596,-592,red,1)
  band(m,guard,-506,-500,silver,1.2)
  // Longitudinal cap rails follow the rise of each shoulder.
  const rail=(z:number):Point=>{
   const [,x,y,w,h,cut]=frameAt(guard,z)
   return [x-s*(w-cut)*.73,y+h+1.1,z]
  }
  for(const [a,b] of [[-661,-631],[-590,-576],[-576,-511],[-511,-458],[-458,-385]]){
   m.beam(rail(a),rail(b),6,4.6,grey)
   const start=rail(a+4),end=rail(b-4)
   start[1]+=2.7;end[1]+=2.7
   m.beam(start,end,4,1.8,silver)
  }
  // Recessed side galleries and the staggered rows of armored shutters.
  for(let i=0;i<24;i++){
   const z=-680+13*i,[, ,y,w]=frameAt(hull,z)
   m.box(s*(w+.45),y-6,z,7,10,9,i%4?grey:alloy)
   m.box(s*(w+4.4),y-5,z,1.3,4,8,carbon)
   if(i%3)l.box(s*(w+5.25),y-5,z,.6,.98,5,i%2?ice:gold)
  }
  for(const z of [-538,-493,-446,-397]){
   const [,x,y,w,h]=frameAt(guard,z)
   m.block(x,y+h+.6,z,26,4.7,24,grey)
   m.box(x,y+h+3.1,z,20,1.4,18,carbon)
   for(let j=-2;j<=2;j++)m.box(x,y+h+4,z+j*3.4,21,1.85,1.35,alloy)
   nav(yard,[x+s*(w+1.6),y,z],s<0?0xff3420:0x47f3a5,16)
  }
  m.block(s*93,-28,-527,33,20,103,iron)
  for(let i=0;i<6;i++)m.block(s*96,-36,-567+i*14,31,14,10,alloy)
  m.block(s*25,-2,-718.3,26,9,4,voidBlack)
  for(let i=-1;i<=1;i++)l.box(s*25+6*i,-1.7,-720.15,3.8,1.25,1,ice)
  m.block(s*36,-25,-665,9,10,88,alloy)
  m.block(s*35,-26,-705,6,6,28,iron)
 }
 m.loft([[-671,0,21,8,7,3],[-580,0,37,11,8,4],[-478,0,40,12,9,4],[-333,0,30,15,8,6]],iron)
 for(let z=-632;z<-366;z+=13){
  const y=43-Math.max(0,-z-580)*.19-Math.max(0,z+479)*.059
  m.box(0,y,z,16,8,8,grey)
 }
 m.loft([[-598,0,-45,15,9,6],[-504,0,-59,28,16,12],[-431,0,-58,28,15,11],[-344,0,-35,12,9,7]],grey)
 m.block(0,-72,-466,29,12,68,iron)
 for(let i=-3;i<=3;i++)l.box(i*3.4,-78,-468,1.1,.9,28,blue)
}

function spine(yard:Yard){
 const {armor:m,lights:l}=yard
 const frames:Frame[]=[
  [-362,0,0,73,36,22,16],[-238,0,-1,63,34,18,14],[14,0,-1,57,32,17,13],
  [230,0,0,63,34,19,14],[392,0,1,86,42,25,17]
 ]
 m.loft(frames,[iron,grey,iron,carbon,iron,alloy,iron,carbon])
 for(const s of signs){
  for(const y of [-12,0,12]){
   m.horizontalRail(frames.map(([z,,,w])=>[s*(w+3),y,z]),7,6,y===0?bronze:grey)
  }
  for(let i=0;i<14;i++){
   const z=-315+50*i,[,,,w,h]=frameAt(frames,z)
   m.beam([s*(w+8),-17,z],[s*(w+9),17,z+31],6,6,alloy)
   m.beam([s*(w+8),17,z+31],[s*(w+9),-17,z+50],6,6,grey)
   m.box(s*28,-h-1,z,13,5,44,iron)
   m.box(s*28,h+1,z,15,6,47,iron)
  }
 }
 // The cross frames project through the upper and lower cladding.
 for(let i=0;i<31;i++){
  const z=-318+i*22.5,[,,,w,h]=frameAt(frames,z)
  band(m,frames,z-6,z+6,iron,9)
  band(m,frames,z-4.1,z+4.1,[alloy,i%4?shell:alloy,alloy,grey,alloy,alloy,alloy,grey],12)
  for(const s of signs){
   m.box(s*(w+12),-2,z,4,23,5.6,iron)
   l.box(s*(w+14.2),5,z,.95,1.3,3.7,i%5?ice:gold)
   if(i%2===0)m.block(s*30,-h-12,z,16,6,11,grey)
  }
 }
 m.loft([[-304,0,-37,23,12,7],[-181,0,-45,22,10,7],[240,0,-45,22,10,7],[383,0,-38,30,12,7]],grey)
 for(let z=-209;z<=252;z+=43){
  m.block(0,-54,z,29,7,36,alloy)
  m.box(0,-58,z,15,2,26,carbon)
  for(let i=-1;i<2;i++)m.box(i*4,-59,z,1.7,1.7,21,grey)
 }
 // Fore and aft communication islands sit clear of the exposed truss.
 m.loft([[-381,0,31,24,12,8],[-264,0,38,53,18,14],[-148,0,43,49,15,12],[-25,0,37,25,12,8]],alloy)
 m.loft([[-283,0,53,24,6,5],[-209,0,56,38,9,7],[-111,0,55,33,9,6],[-51,0,47,17,6,4]],shell)
 m.block(0,65,-168,59,9,99,iron)
 m.loft([[-220,0,70,20,4,3],[-186,0,71,35,6,5],[-135,0,71,33,6,5],[-99,0,66,21,5,4]],silver)
 m.block(0,77,-157,41,5,52,carbon)
 m.block(0,81,-155,46,5,60,alloy)
 m.block(0,84,-145,27,4,26,shell)
 for(const s of signs){
  windowRow(yard,s*29.65,66,-167,88,16,ice,12+s)
  windowRow(yard,s*20.8,77.9,-157,48,10,gold,61+s)
  for(let i=0;i<5;i++){
   m.block(41*s,52,-240+i*21,11,9,15,i%2?grey:alloy)
   m.block(s*12,56,-82+i*8,6,5,4,grey)
  }
  for(let i=0;i<3;i++)m.box(s*(12+i*4),83.85,-166+i*12,.82,8.3+i*3,1,iron)
  nav(yard,[s*20,84,-177],ice)
  radome(m,s*30,58,-261,s<0?8.2:6.1)
  m.block(s*27,79,-131,9,5,13,grey)
  m.box(s*27,84,-131,2,7,3,iron)
  m.beam([s*22,88,-126],[s*31,88,-137],2,5,alloy)
  m.beam([s*23,88,-125],[s*32,88,-136],1,3,carbon)
 }
 for(let i=-3;i<=3;i++)l.box(5.3*i,78,-183.3,3,.96,.8,white)
 m.block(0,89,-145,6,7,5,grey);nav(yard,[0,93,-145],0xff6047)
 m.loft([[24,0,35,12,8,5],[89,0,43,27,13,8],[270,0,44,34,14,9],[355,0,41,48,15,10]],iron)
 for(let i=0;i<9;i++){
  const z=91+29*i
  m.block(0,54,z,42+i*1.6,11,24,i===6?red:alloy)
  m.box(0,60,z,26,3,14,carbon)
  for(let j=0;j<3;j++)m.box(0,62,z-5+j*5,25,2,2,grey)
 }
}

function braces({armor:m,lights:l}:Yard,s:number){
 for(const [z,sweep] of [[-255,-44],[-11,14],[244,55]]){
  const at=z+sweep
  m.block(s*76,-2,z,39,56,82,iron)
  m.block(s*158,-4,at,30,54,94,grey)
  for(const d of signs){
   m.beam([s*69,d*12,z],[s*165,d*15-4,at],59,12,iron)
   m.beam([s*72,d*21,z],[s*166,d*21-5,at],41,9,alloy)
   for(const e of signs){
    m.beam([s*81,d*16,z+e*28],[s*160,d*17-4,at+e*31],7,8,shell)
    m.beam([s*87,d*15,z+e*25+d*4.4],[s*149,-d*15-4,at+e*25+d*4.4],6,6,grey)
   }
   m.box(s*94,d*22,z+sweep*.21,14,9,71,grey)
   m.box(s*150,d*22.6-4,z+sweep*.87,15,10,78,iron)
   m.box(s*150,d*25-5,z+sweep*.87,9,9,70,alloy)
   l.box(s*150,d*30-5,z+sweep*.87,2,1,25,gold)
  }
  m.beam([s*78,-2,z],[s*162,-4,at],29,19,carbon)
 }
}

// Each aircraft is about 18 metres long. Cabin glass and wingtip lights
// remain visible through the bay doors when the camera orbits down low.
function interceptor({armor:m,lights:l}:Yard,x:number,z:number){
 m.loft([[z-10,x,-14,1,.6,.35],[z+2,x,-14,2.4,1.8,.8],[z+8,x,-14,2.6,1.7,.6]],silver)
 m.block(x,-12.1,z-1,2.6,1.6,5,carbon)
 for(const s of signs){
  const wing:Point[]=[[x,-14,z-6],[x+s*8,-14,z+5],[x+s*7,-14,z+7],[x,-14,z+5]]
  m.face(wing,alloy);m.face(wing.reverse(),alloy)
  m.block(x+s*2.7,-13.6,z+5,1.45,3.8,5,grey)
  m.box(x+s*1.6,-16,z+2,1,1.8,3,carbon)
  l.box(x+s*2.6,-13,z+7.7,.8,.8,.5,blue)
 }
}
function number73(m:Batch,x:number,y:number,z:number){
 m.box(x,y,z,53,.85,49,iron)
 const d=Math.sign(z)
 const digits=[
  [[-20,-17],[-2,-17],[-2,-8],[-13,17],[-17,17],[-6,-8],[-6,-13],[-20,-13]],
  [[2.5,-17],[19.9,-17],[19.9,17],[2.5,17],[2.5,13],[16,13],[16,2],[4,2],[4,-2],[16,-2],[16,-13],[2.5,-13]]
 ]
 for(const digit of digits){
  const outline=digit.map(([u,v])=>new T.Vector2(u,v))
  const points=digit.map(([u,v]):Point=>[x+d*u,y+.58,z+d*v])
  for(const [a,b,c] of T.ShapeUtils.triangulateShape(outline,[]))m.face([points[a],points[c],points[b]],silver)
 }
 for(const s of signs)m.box(x+d*s*21,y+.58,z,1.4,.4,36,silver)
}

function flightPod(yard:Yard,s:number){
 const {armor:m,lights:l}=yard
 const x=s*213,signal=s<0?0xff3e32:0x42ff9b
 const roof:Frame[]=[
  [-433,x,16,43,6,10,4],[-387,x,21,50,11,14,8],[-315,x,24,55,14,18,11],
  [-230,x,24,55,14,18,11],[-191,x,22,53,12,16,9],[185,x,22,53,12,16,9],
  [227,x,24,55,14,18,11],[348,x,24,55,14,18,11],[435,x,20,50,10,14,7],[472,x,16,43,6,10,4]
 ]
 const floor:Frame[]=roof.map(([z,c,,w,h,a,b])=>[z,c,-19-h,w,h+2,a,b!+1])
 m.loft(roof,[alloy,shell,alloy,grey,iron,carbon,iron,grey])
 m.loft(floor,[iron,grey,iron,grey,alloy,alloy,alloy,grey])
 // Open bow and stern approaches. Chamfered ribs set the mouth back
 // from the leading edge and leave a continuous runway down the centre.
 for(const z of [-431,-410,-382,-333,-226,-189,-69,64,184,220,339,382,430,449,464]){
  for(const deck of [roof,floor])band(m,deck,z,z+6,z===-226||z===339?red:grey,2.1)
  const [, , ,w]=frameAt(roof,z+3)
  for(const d of signs){
   const px=x+d*(w-6)
   m.block(px,-3.5,z+3,10,34,6.42,grey)
   m.box(px-d*5.2,-4,z+3,1,21,4,carbon)
   l.box(px-d*6,-4,z+3,.9,16,1.6,z<-390||z>440?gold:ice)
  }
 }
 for(const [a,b] of [[-305,-282],[-276,-272],[263,267],[273,295]]){
  band(m,roof,a,b,red,1.1);band(m,floor,a,b,red,1.1)
 }
 for(const z of [-251,318])number73(m,x,38.52,z)
 for(const z of [-425,464]){
  m.box(x,-16.3,z,57,1,2.1,silver)
  for(let i=-6;i<=6;i++){
   l.box(x+i*4.9,9.3,z,3.8,1,2.4,i%3?ice:white)
   l.box(x+i*4.9,-16.1,z,3.1,.9,1.5,i%2?white:signal)
   m.box(x+i*4.5,-16.7,z+(z>0?-9:9),2.3,.52,8,silver)
  }
  for(const d of signs){
   m.block(x+d*41,19,z,6,6,12.4,grey)
   m.block(x+d*41,-26,z,6,6,12.4,grey)
   nav(yard,[x+d*41,22.7,z],signal,23)
   nav(yard,[x+d*41,-29.7,z],ice,18)
  }
 }
 // The inset launch galleries are darkened a deck at a time toward
 // the centreline. A warm service passage runs behind the cooler catapults.
 m.box(x-s*37,-3.5,17,5,28,812,carbon)
 for(const d of signs){
  m.box(x+24*d,-16.65,19,1.4,.51,882,silver)
  m.box(x+27*d,-16.65,19,.78,.51,882,red)
  m.box(x+15*d,9.52,20,3.8,.92,878,grey)
  for(let i=0;i<42;i++){
   const z=-401+i*20.5
   l.box(x+22*d,-16.45,z,.84,.86,6.6,i%5?ice:gold)
   l.box(x+15*d,8.86,z,1.8,.65,13.8,i%4?ice:white)
   if(d<0)m.box(x,-16.76,z,1.1,.46,10,silver)
  }
 }
 for(let z=-377;z<401;z+=26){
  m.box(x-s*33,-4,z,3.6,26.65,3.8,grey)
  l.box(x-s*34,3,z+11,1.8,2,16,gold)
  l.box(x-s*33.8,-11,z+11,1.8,1.1,13,blue)
 }
 for(const z of [-249,-138,-99,0,93,136,260,302]){
  if(s>0&&z===0)continue
  interceptor(yard,x+s*16,z)
  interceptor(yard,x-s*17,z+7)
 }
 // Edge armor is broken into islands between the outward launch ports.
 const middle=s>0?[[-68,-27],[27,67]]:[[-68,67]]
 for(const [a,b] of [[-383,-329],[-229,-189],...middle,[187,224],[342,433]]){
  const z=(a+b)*.5,len=b-a,w=frameAt(roof,z)[3]-4
  m.block(x+s*w,-3.5,z,12,32,len,iron)
  m.box(x+s*(w+6),-3.5,z,3,19,len-8,carbon)
  for(const d of signs)m.block(x+s*(w+5),-3.5+d*12.6,z,6,8,len-3,alloy)
  windowRow(yard,x+s*(w+7.55),-.5,z,len-10,Math.floor(len/4.2),ice,a)
  windowRow(yard,x+s*(w+7.55),-6,z,len-16,Math.floor(len/5.6),gold,b)
  for(const d of signs)m.box(x+s*(w+7),-4,z+d*(len*.5-2),3.7,30,3.5,grey)
 }
 const bays=[[-327,-227],[-184,-69],[70,184],[228,336]]
 // Starboard transfer station. Leave the cross-deck approach clear along
 // the tender's actual deployment vector, with green capture lights.
 if(s>0){
  bays.push([-26,26])
  for(const d of signs){
   m.box(x+15,-16.22,d*13,55,.52,1.3,silver)
   m.box(x+14,-16.22,d*15,57,.52,1,red)
   m.block(x+53,0,d*28,7,37,5,alloy)
   m.box(x+57,0,d*28,1.4,27,3,iron)
   for(let j=-2;j<=2;j++)l.box(x+58,4.79*j,d*28,1,3.2,1.8,0x63ffc7)
   nav(yard,[x+58.2,14,d*28],0x57f7a4,14)
   nav(yard,[x+58.2,-14,d*28],0x57f7a4,14)
   for(let j=0;j<4;j++)l.box(x+j*9,-15.86,d*13,4.8,.51,.8,0x63ffc7)
  }
 }
 for(const [a,b] of bays){
  const z=(a+b)*.5,len=b-a
  for(const edge of [a,b]){
   m.beam([x+s*51,-18,edge],[x+s*51,10,edge+Math.sign(z-edge)*11],5,5,alloy)
   m.box(x+s*43,-3.5,edge,18.6,30.6,3.8,iron)
   l.box(x+s*52.4,-3.5,edge,1.8,19,2,gold)
   nav(yard,[x+s*51,7,edge],gold,14)
  }
  m.block(x+s*47,8,z,11,4,len,iron)
  m.block(x+s*47,-15.5,z,11,4,len,grey)
  l.box(x+s*48,5.6,z,6,1,len-14,ice)
  l.box(x+s*52.7,7,z,1,1.5,len-23,ice)
  l.box(x+s*52.7,-14.5,z,1,1.25,len-23,blue)
  for(let i=0;i<12;i++){
   const pz=z+len*(i-5.5)/15
   m.box(x+s*43,-16.72,pz,16,.47,1.1,silver)
   l.box(x+s*51,-13.18,pz,2,.8,2.4,i%3?white:gold)
  }
 }
 // Upper hatch combs, radiator covers, longitudinal armor and belly rails.
 for(const d of signs){
  for(const [a,b] of [[-179,-78],[-58,54],[76,172]]){
   const z=(a+b)*.5
   m.block(x+d*20,34,z,28,8,b-a,alloy)
   m.box(x+d*20,38,z,16,2,b-a-12,iron)
   for(let i=-4;i<=4;i++)m.box(x+d*20,39.7,z+i*9,13,1.6,6,i%3?grey:alloy)
   m.box(x+d*26,-42.37,z,14,6,b-a,grey)
   for(let i=-3;i<=3;i++)m.block(x+d*26,-46,z+i*13,12,3,9,iron)
   m.box(x+d*39,-42.5,z,3,3,b-a-4,grey)
  }
  for(const z of [-351,393]){
   const [, ,y,,h]=frameAt(roof,z)
   m.block(x+d*21,y+h-2,z,18,7,47,grey)
   m.box(x+d*21,y+h+2,z,12,2,33,carbon)
   for(let i=-2;i<=2;i++)m.box(x+d*21,y+h+4,z+i*6,10,2.5,3,alloy)
   m.block(x+d*47,y+7,z,5,6,9,grey)
   nav(yard,[x+d*47,y+10.9,z],signal,19)
  }
 }
 for(let i=0;i<10;i++){
  const z=-161+i*36
  m.block(x,35,z,9,6,29.5,grey)
  if(i%3===0)l.box(x,38.3,z,2,.8,8,ice)
 }
}

const catapultBack=VIPER_LAUNCH.startX-5
const guideStations=25

function flightCatapult({armor:m,lights:l}:Yard){
 const {mouthX,y,z,innerWidth,innerHeight,wall}=VIPER_LAUNCH
 const halfWidth=innerWidth/2,halfHeight=innerHeight/2,length=mouthX-catapultBack,center=(mouthX+catapultBack)/2
 const deck=y-halfHeight,ceiling=y+halfHeight
 // The plated liners meet the existing outboard armor just inside its face.
 m.box(center-.024,deck-wall/2,z,length-.048,wall,innerWidth+2*wall,iron)
 m.box(center-.024,ceiling+wall/2,z,length-.048,wall,innerWidth+2*wall,grey)
 for(const side of signs){
  const edge=z+side*halfWidth
  m.box(center,y,edge+side*wall/2,length,innerHeight,wall,carbon)
  m.box(center,deck+.11,z+side*.77,length,.22,.26,iron)
  m.box(center,deck+.24,z+side*.77,length-.24,.075,.17,silver)
  m.box(center,deck+.04,z+side*1.14,length,.08,.105,bronze)
  m.box(center,deck+.28,edge-side*.07,length,.23,.14,grey)
  m.box(center,ceiling-.31,edge-side*.06,length,.31,.12,iron)
  for(let i=0;i<guideStations;i++){
   const x=catapultBack+1.75+i*(length-3.5)/(guideStations-1)
   m.box(x,deck-.11,edge+side*.24,.34,.44,.28,iron)
   m.box(x,ceiling+.254,edge+side*.19,.40,.12,.20,alloy)
   m.box(x,deck+.044,z+side*1.52,2.52,.087,.17,i%3?grey:bronze)
   m.box(x,deck+.06,z+side*2.39,.59,.12,1.34,iron)
   m.box(x-.93,deck+.065,z+side*2.55,.96,.13,1.11,grey)
   m.box(x,deck+.019,z+side*2.89,2.75,.054,.037,i>guideStations-5?gold:alloy)
   m.box(x,y-.68,edge-side*.039,2.92,1.54,.078,i%2?iron:grey)
   m.box(x-.57,y-.52,edge-side*.09,1.35,.67,.085,carbon)
   for(let j=0;j<4;j++)m.box(x-.98+j*.27,y-.52,edge-side*.14,.16,.50,.048,j%2?alloy:iron)
   m.box(x+.96,y-.5,edge-side*.083,.43,1.22,.11,grey)
   for(const offset of [-1.22,1.22]){
    m.box(x+offset,y-.06,edge-side*.107,.09,.09,.071,silver)
    m.box(x+offset,y-1.13,edge-side*.107,.09,.09,.071,silver)
   }
   m.box(x,ceiling+.015,z+side*1.94,.18,.07,2.72,iron)
   m.box(x,ceiling-.027,z+side*1.64,1.64,.054,.45,carbon)
   l.box(x,ceiling-.057,z+side*1.64,1.48,.018,.31,i%6===0?white:ice)
  }
  for(const x of [catapultBack+.42,mouthX-.34]){
   m.box(x,y,edge+side*.23,.66,innerHeight+.43,.53,alloy)
   m.box(x,y,edge+side*.49,.51,innerHeight+.32,.16,iron)
   for(let i=0;i<6;i++){
    const height=deck+.28+i*.74
    m.box(x+.33,height,edge+side*.245,.035,.28,.44,i%2?iron:gold)
   }
   for(const [height,tint] of [[ceiling+.16,ice],[deck-.183,gold]]){
    m.box(x,height,z+side*2.2,.65,.26,2.45,carbon)
    l.box(x+.29,height,z+side*2.2,.10,.113,2.16,tint)
   }
  }
 }
 // Flush centerline stators alternate plated and exposed conductors.
 for(let i=0;i<37;i++){
  const x=catapultBack+1.39+i*(length-2.78)/36
  m.box(x,deck+.044,z,1.73,.088,1.08,carbon)
  for(const side of signs)m.box(x,deck+.101,z+side*.32,1.33,.038,.16,i%4?bronze:alloy)
 }
}

function catapultShuttle(){
 const batch=new Batch(),{y,z,innerHeight}=VIPER_LAUNCH,deck=y-innerHeight/2
 batch.box(0,deck+.34,z,3.8,.31,1.94,iron)
 batch.box(-.25,deck+.55,z,2.4,.15,1.61,carbon)
 for(const side of signs){
  batch.box(-.19,deck+.64,z+side*.62,1.87,.17,.27,bronze)
  batch.box(-.61,deck+.98,z+side*.62,.99,.65,.31,alloy)
  batch.box(.51,deck+.67,z+side*.44,1.1,.19,.56,iron)
 }
 const mesh=new T.Mesh(batch.geometry(),new T.MeshStandardMaterial({vertexColors:true,metalness:.45,roughness:.52}))
 mesh.name='Catapult shuttle';mesh.position.x=VIPER_LAUNCH.startX
 mesh.castShadow=true;mesh.receiveShadow=true
 return mesh
}

class CatapultGuide{
 readonly mesh:T.InstancedMesh
 private lastState=''
 constructor(){
  const {mouthX,y,z,innerWidth,innerHeight}=VIPER_LAUNCH
  this.mesh=new T.InstancedMesh(new T.BoxGeometry(1,1,1),new T.MeshBasicMaterial({toneMapped:false}),guideStations*4)
  this.mesh.name='Sequenced catapult guide lights'
  const dummy=new T.Object3D()
  let index=0
  for(let i=0;i<guideStations;i++){
   const x=catapultBack+1.75+i*(mouthX-catapultBack-3.5)/(guideStations-1)
   for(const side of signs){
    dummy.position.set(x,y-innerHeight/2+.116,z+side*1.89)
    dummy.scale.set(1.05,.035,.105);dummy.updateMatrix()
    this.mesh.setMatrixAt(index++,dummy.matrix)
    dummy.position.set(x,y+1.33,z+side*(innerWidth/2-.133))
    dummy.scale.set(1.3,.14,.024);dummy.updateMatrix()
    this.mesh.setMatrixAt(index++,dummy.matrix)
   }
  }
  this.update(undefined,undefined,false,0)
 }
 update(progress:number|undefined,countdown:number|undefined,recovering:boolean,clock:number){
  const {mouthX,startX,releaseX,readySeconds}=VIPER_LAUNCH
  let state='idle',head=-10
  if(countdown){state='armed';head=(1-countdown/readySeconds)*(guideStations-1)}
  else if(progress!==undefined){state='launch';head=(startX+progress*(releaseX-startX)-catapultBack)/(mouthX-catapultBack)*(guideStations-1)}
  else if(recovering){state='recover';head=(1-(clock%2.1)/2.1)*(guideStations-1)}
  const interval=Math.floor(head*3)/3,key=state+interval
  if(key===this.lastState)return
  this.lastState=key
  const base=new T.Color(state==='armed'?0xf19448:state==='recover'?0x74ffcc:0x5ca7ed)
  const active=new T.Color(state==='armed'?0xffdda9:state==='recover'?0x9dffd8:0xbcecff)
  const shade=new T.Color()
  for(let i=0;i<guideStations;i++){
   const light=Math.max(0,1-Math.abs(i-interval)/4.3)
   shade.copy(base).lerp(active,light).multiplyScalar(.20+light*1.15)
   for(let j=0;j<4;j++)this.mesh.setColorAt(i*4+j,shade)
  }
  this.mesh.instanceColor!.needsUpdate=true
 }
}

function drive(yard:Yard,x:number,y:number,z:number,r:number){
 const {armor:m,lights:l,drives:d}=yard
 const steps=r>20?32:16
 const rim=(radius:number,offset:number):Point[]=>Array.from({length:steps},(_,i)=>
  [x+r*radius*Math.cos(TAU*i/steps),y+r*radius*Math.sin(TAU*i/steps),z+r*offset])
 // Individual vanes surround a recessed throat. The heated rings stay
 // visible from the stern at idle, with dark space between the coils.
 m.connect(rim(1.05,-1.7),rim(.93,-.7),carbon)
 m.connect(rim(.93,-.7),rim(.98,-.21),[alloy,grey,grey,iron])
 m.connect(rim(.98,-.21),rim(1,-.12),iron)
 m.connect(rim(1,-.12),rim(1,0),[shell,alloy,alloy,grey])
 m.connect(rim(1,0),rim(.88,0),alloy)
 m.connect(rim(.88,0),rim(.85,-.13),carbon)
 m.connect(rim(.85,-.13),rim(.8,-.25),[iron,grey])
 d.connect(rim(.8,-.25),rim(.77,-.27),ice)
 m.connect(rim(.77,-.27),rim(.71,-.39),iron)
 d.connect(rim(.71,-.39),rim(.58,-.54),blue)
 m.connect(rim(.58,-.54),rim(.54,-.54),voidBlack)
 d.face(rim(.54,-.54),ice)
 if(r>20){
  for(let i=0;i<16;i++){
   const a=TAU*i/16,dx=Math.cos(a),dy=Math.sin(a)
   const p=(u:number,v:number):Point=>[x+dx*r*u,y+dy*r*u,z+r*v]
   m.beam(p(.965,-1.31),p(1.02,-.16),2.55,2.55,iron)
   l.beam(p(1.009,-.49),p(1.018,-.22),1.25,1.25,i%4?blue:ice)
  }
 }
 yard.jets.push({p:[x,y,z],r})
 yard.halos.push({p:[x,y,z+1],size:5.7*r,tint:0x569bff,engine:true})
}
function stern(yard:Yard){
 const {armor:m,lights:l}=yard
 const core:Frame[]=[
  [319,0,0,75,38,21,16],[401,0,1,92,51,25,24],[499,0,0,88,57,24,24],
  [586,0,0,81,62,20,19],[675,0,0,72,61,15,14]
 ]
 m.loft(core,[grey,alloy,grey,iron,grey,alloy,grey,iron])
 for(let i=0;i<8;i++)band(m,core,372+i*21,381+i*21,i%2?grey:iron,5)
 band(m,core,616,643,grey,2)
 band(m,core,660,674,iron,4)
 for(const s of signs){
  const shoulder:Frame[]=[
   [350,s*68,1,21,27,11,13],[440,s*92,0,39,39,18,21],[523,s*109,0,45,51,20,22],
   [595,s*110,0,46,54,20,24],[648,s*110,0,41,49,15,22],[663,s*110,0,37,44,12,16]
  ]
  m.loft(shoulder,[alloy,shell,alloy,grey,alloy,alloy,alloy,grey])
  for(const z of [398,439,469,495,562,615,644])band(m,shoulder,z,z+7,grey,2.7)
  band(m,shoulder,525,544,red,1.4);band(m,shoulder,549,553,red,1.4)
  m.loft([[408,s*116,0,6,6,4],[508,s*148,0,11,19,6],[586,s*150,0,13,20,7],[638,s*141,0,11,16,6]],iron)
  for(let i=0;i<10;i++){
   const z=509+i*12,x=160-Math.max(0,i-6)*2
   m.box(s*x,0,z,9,25,8,i%3?grey:alloy)
   m.box(s*(x+4.7),0,z,2,18,4,iron)
   l.box(s*(x+5.9),3,z,1,2.2,2.7,i%3?ice:gold)
  }
  m.block(s*110,0,658,76,80,24,carbon,.59)
  drive(yard,s*110,0,697,32)
  for(const d of signs){
   drive(yard,s*110,d*43,678,10.6)
   m.block(s*110,d*43,653,30,25,24,iron,.65)
   const bank:Frame[]=[
    [431,s*33,d*42,20,12,10,7],[484,s*32,d*51,27,14,11,9],[555,s*34,d*49,32,24,15,13],
    [620,s*34,d*48,34,25,16,15],[672,s*34,d*45,33,23,14,14],[691,s*34,d*39,30,22,12,12]
   ]
   m.loft(bank,[grey,shell,alloy,iron,grey,alloy,grey,iron])
   band(m,bank,493,503,grey,2.6);band(m,bank,633+s*.4,645+s*.4,grey,3.8)
   band(m,bank,648+s*.4,654+s*.4,iron,3.4);band(m,bank,671+s*.4,677+s*.4,grey,1.9)
   m.block(s*34,d*72,587,24,9,78,iron)
   for(let i=0;i<8;i++)m.box(s*34,d*77,555+i*9,21,3,4,i%2?grey:alloy)
   m.block(s*34,d*30,677,62,59.7,33,carbon,.51)
   drive(yard,s*34,d*30.4,720,28.5)
   for(let i=0;i<2;i++){
    const x=s*(76+i*8),y=d*(40-i*7)
    m.beam([s*(69+i*6),d*27,415],[x,y,557],5,5,i?bronze:iron)
    m.beam([x,y,557],[x,y,652],5,5,i?iron:grey)
   }
   m.box(s*110,d*53,594,23,6,46,iron)
   for(let i=0;i<4;i++)m.box(s*110,d*56,578+i*10,18,3,5,grey)
   nav(yard,[s*132,d*42,639],d<0?gold:ice,14)
  }
  nav(yard,[s*53,62,676],ice,16)
 }
 m.block(0,0,664,9,106,38,iron)
 for(let i=0;i<11;i++)l.box(0,-45+i*9,683.3,2,3,.8,i%3?white:blue)
}

// Camera-facing quads share one draw per effect. Positions are local emitter
// centres and the shader expands them after the parent has oriented the ship.
function sprites(items:Beacon[],jets:boolean,power:T.Uniform<number>,time:T.Uniform<number>){
 const pos:number[]=[],uv:number[]=[],params:number[]=[],indices:number[]=[]
 for(const {p,tint,size,engine} of items){
  const k=pos.length/3,color=new T.Color(tint).convertLinearToSRGB()
  for(const [a,b] of [[-1,0],[1,0],[1,1],[-1,1]]){
   pos.push(...p);uv.push(a,b);params.push(color.r,color.g,color.b,engine?-size:size)
  }
  indices.push(k,k+1,k+2,k,k+2,k+3)
 }
 const geom=new T.BufferGeometry()
 geom.setAttribute('position',new T.Float32BufferAttribute(pos,3))
 geom.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
 geom.setAttribute('emitter',new T.Float32BufferAttribute(params,4));geom.setIndex(indices)
 const material=new T.ShaderMaterial({
  uniforms:{power,time},defines:{DRIVE:Number(jets)},
  vertexShader:`
   uniform float power;
   attribute vec4 emitter;
   varying vec2 coord;
   varying vec3 tint;
   varying float opacity;
   void main(){
    vec3 p=(modelViewMatrix*vec4(position,1.)).xyz;
    vec3 axis=normalize(modelViewMatrix[2].xyz);
    float size=abs(emitter.w)*length(modelViewMatrix[0].xyz);
    vec3 eye=normalize(-p);
    tint=emitter.rgb;
    #if DRIVE == 1
     float along=uv.y;
     vec3 across=cross(axis,eye);
     float width=length(across);
     across/=max(width,.0001);
     float spread=1.1+1.25*along;
     p+=size*(axis*along*(2.+10.*power)+across*uv.x*spread);
     coord=vec2(uv.x*spread,along);
     opacity=power*smoothstep(.03,.31,width);
    #else
     coord=vec2(uv.x,2.*uv.y-1.);
     p.xy+=coord*size*.5;
     opacity=emitter.w<0.?(.20+1.19*power)*smoothstep(-.24,.39,dot(eye,axis)):.84;
    #endif
    gl_Position=projectionMatrix*vec4(p,1.);
   }`,
  fragmentShader:`
   uniform float time;
   varying vec2 coord;
   varying vec3 tint;
   varying float opacity;
   void main(){
    #if DRIVE == 1
     float u=coord.y;
     float x=abs(coord.x);
     float v=u*(1.+.035*sin(2.2*time));
     float lobe=sin(23.*v-1.6*time);
     float d=x/(.57+.56*v+.046*lobe);
     float energy=pow(max(1.-u,0.),1.8);
     float veil=exp(-d*d*1.03)*(.84+lobe*.055);
     float hot=exp(-d*d*3.)*pow(max(1.-u,0.),3.);
     vec3 jet=vec3(.16,.45,1.46)*veil+vec3(1.13,1.09,.92)*hot;
     gl_FragColor=vec4(jet,opacity*energy*(1.-smoothstep(.72,1.09,d*.5)));
    #else
     float d2=dot(coord,coord);
     float glow=.46*exp(-d2*5.45)+.74*exp(-d2*31.);
     float streak=.19*exp(-abs(coord.y)*27.-abs(coord.x)*3.1);
     gl_FragColor=vec4(tint,opacity*(glow+streak));
    #endif
   }`,
  blending:T.AdditiveBlending,transparent:true,side:T.DoubleSide,depthWrite:false,forceSinglePass:true
 })
 const mesh=new T.Mesh(geom,material)
 mesh.name=jets?'Drive plumes':'Emitter halos'
 mesh.frustumCulled=false;mesh.renderOrder=jets?3:4
 return mesh
}

export class Battlestar{
 readonly group=new T.Group()
 private readonly armor=hullMaterial()
 private readonly power=new T.Uniform(0)
 private readonly time=new T.Uniform(0)
 private readonly cores=new T.MeshBasicMaterial({vertexColors:true,toneMapped:false})
 private readonly jets:T.Mesh
 private readonly catapultGuide=new CatapultGuide()
 private readonly catapultShuttle=catapultShuttle()
 private shuttleClock=0
 private readonly motion=globalThis.matchMedia?.('(prefers-reduced-motion: reduce)')
 constructor(){
  const yard:Yard={armor:new Batch(),lights:new Batch(),drives:new Batch(),halos:[],jets:[]}
  bow(yard);spine(yard)
  for(const s of signs){braces(yard,s);flightPod(yard,s)}
  flightCatapult(yard)
  stern(yard)
  const hull=new T.Mesh(yard.armor.geometry(),this.armor)
  hull.name='Pressure hull, flight pods and armor'
  hull.castShadow=true;hull.receiveShadow=true
  const windows=new T.Mesh(yard.lights.geometry(),new T.MeshBasicMaterial({vertexColors:true,toneMapped:false}))
  windows.name='Running lights, flight decks and windows'
  const engines=new T.Mesh(yard.drives.geometry(),this.cores)
  engines.name='Reactor throats'
  this.cores.color.setScalar(.32)
  this.jets=sprites(yard.jets.map(({p,r})=>({p,size:r,tint:ice})),true,this.power,this.time)
  this.jets.visible=false
  this.group.name='Fleet carrier CV-73'
  this.group.add(hull,windows,engines,this.jets,sprites(yard.halos,false,this.power,this.time),this.catapultGuide.mesh,this.catapultShuttle)
 }
 // Grazing views along the flight pod can be much more expensive than
 // viewing the entire ship. Match the planet's adaptive sampling budget.
 filter(level:number){
  const diffuse=this.armor.map!,normal=this.armor.normalMap!
  const target=Math.min(4,Math.max(1,level))
  if(diffuse.anisotropy===target)return
  diffuse.anisotropy=normal.anisotropy=target
  diffuse.needsUpdate=normal.needsUpdate=true
 }
 update(f:Pick<Flight,'s'|'clock'>&Partial<Pick<Flight,'carrier'|'jump'|'viperLaunchProgress'|'viperLaunchCountdown'|'viperReturning'>>){
  const supporting=f.s.vehicle==='viper'&&f.carrier?.vehicle==='galactica'
  const power=Math.sqrt(T.MathUtils.clamp(supporting?f.carrier!.burn:f.s.burn,0,1))
  this.power.value=power;this.time.value=this.motion?.matches?0:f.clock
  this.jets.visible=power>.003
  this.cores.color.setScalar(.32+1.15*power)
  const progress=supporting?f.viperLaunchProgress:undefined,{startX,releaseX,mouthX}=VIPER_LAUNCH
  this.catapultGuide.update(progress,supporting?f.viperLaunchCountdown:undefined,supporting&&!!f.viperReturning,this.time.value)
  const shuttle=this.catapultShuttle.position,elapsed=f.clock-this.shuttleClock
  if(progress!==undefined)shuttle.x=Math.min(mouthX-2,startX+(releaseX-startX)*progress)
  else if(elapsed<0||!supporting)shuttle.x=startX
  else shuttle.x=Math.max(startX,shuttle.x-22*Math.min(.25,elapsed))
  this.shuttleClock=f.clock
 }
}
