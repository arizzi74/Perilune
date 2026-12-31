import * as T from 'three'

export const tileSize=256
export const tileInset=12
export const atlasWidth=tileSize*4
export const atlasHeight=tileSize*3
const field=tileSize-2*tileInset

export const finish={shell:0, armor:1, ring:2, lip:3, liner:4, rib:5, glass:6, service:7,
 dock:8, beacon:9, windows:10} as const
export type Finish=(typeof finish)[keyof typeof finish]
type RGB=readonly [number,number,number]

function hash(x:number,y:number,seed:number){
 let n=Math.imul(x+1877,1597334677)^Math.imul(y+932,3812015801)^seed
 n=Math.imul(n^(n>>>16),2246822507)
 return ((n^(n>>>13))>>>0)/4294967296
}

function noiseField(width:number,height:number,span:number,seed:number){
 const cols=Math.ceil(width/span)+1,rows=Math.ceil(height/span)+1
 const lattice=new Float32Array(cols*rows)
 for(let y=0;y<rows;y++)for(let x=0;x<cols;x++)lattice[y*cols+x]=hash(x,y,seed)
 return (x:number,y:number)=>{
  const i=Math.floor(x/span),j=Math.floor(y/span),k=j*cols+i
  let u=x/span-i,v=y/span-j
  u=u*u*(3-2*u);v=v*v*(3-2*v)
  const a=lattice[k],b=lattice[k+1],c=lattice[k+cols],d=lattice[k+cols+1]
  return a+(b-a)*u+v*(c-a+(d-c-b+a)*u)
 }
}

class Engraving {
 readonly tone=new Float32Array(field*field).fill(.66)
 readonly height=new Float32Array(field*field).fill(.45)
 readonly heat=new Float32Array(field*field)
 readonly light=new Float32Array(field*field*3)

 rect(x:number,y:number,w:number,h:number,tone:number,height:number,heat=0){
  const right=Math.min(field,Math.floor(x+w)),top=Math.min(field,Math.floor(y+h))
  for(let v=Math.max(0,Math.floor(y));v<top;v++)for(let u=Math.max(0,Math.floor(x));u<right;u++){
   const k=u+v*field
   this.tone[k]=tone;this.height[k]=height;this.heat[k]=heat
  }
 }

 stud(x:number,y:number,r:number,tone:number){
  for(let v=-r;v<=r;v++)for(let u=-r;u<=r;u++){
   const d=(u*u+v*v)/(r*r)
   if(d<=1)this.rect(x+u,y+v,1,1,d>.59?.28:tone+.09*(u-v)/r,d>.59?.34:.53)
  }
 }

 plate(x:number,y:number,w:number,h:number,tone:number,heat=0){
  this.rect(x,y,w,h,.26,.24,heat)
  this.rect(x+2,y+2,w-4,h-4,tone*.62,.44,heat)
  this.rect(x+3,y+3,w-6,h-6,tone,.62,heat)
  this.rect(x+3,y+3,w-6,1,tone*.69,.51,heat)
  this.rect(x+3,y+h-4,w-6,1,Math.min(.94,tone+.21),.55,heat)
  this.rect(x+3,y+4,1,h-8,Math.min(.89,tone+.12),.55,heat)
 }

 grille(x:number,y:number,w:number,h:number,count:number){
  this.plate(x,y,w,h,.41)
  const pitch=(w-8)/count
  for(let i=0;i<count;i++){
   const u=x+4+pitch*i
   this.rect(u,y+5,pitch*.65,h-10,.20,.27,-.3)
   this.rect(u+pitch*.65,y+5,1.3,h-10,.45,.52)
  }
 }

 lamp(x:number,y:number,w:number,h:number,strength:number,tint:RGB,blur=4){
  const right=Math.min(field,x+w+blur),top=Math.min(field,y+h+blur)
  for(let v=Math.max(0,y-blur);v<top;v++)for(let u=Math.max(0,x-blur);u<right;u++){
   const edge=Math.hypot(Math.max(x-u-.5,u+.5-x-w,0),Math.max(y-v-.5,v+.5-y-h,0))
   const glow=strength*Math.exp(-edge*edge/(blur*blur*.22))*(edge>0?.22:1)
   const k=(u+v*field)*3
   for(let c=0;c<3;c++)this.light[k+c]+=glow*tint[c]
  }
 }
}

const ivory:RGB=[1,.77,.50], amber:RGB=[1,.46,.15]
const cool:RGB=[.49,.72,1]

function shell(e:Engraving,armor:boolean){
 e.rect(0,0,field,field,armor?.55:.47,.44)
 if(armor){
  e.plate(2,1,228,230,.73,.01)
  e.plate(14,15,204,202,.60,-.32)
  e.plate(26,21,181,190,.70,-.16)
  e.rect(25,57,182,2,.48,.41,.13)
  e.rect(25,173,182,2,.48,.41,.13)
  for(const x of [13,218])for(const y of [21,54,112,175,209])e.stud(x,y,3,.78)
  for(const y of [34,182]){
   e.grille(33,y,38,12,8)
   e.grille(157,y,38,12,8)
  }
  for(const x of [61,167]){
   e.plate(x,97,5,39,.63,.4)
   e.plate(x+6,103,4,27,.56,.4)
  }
  for(const x of [19,209]){
   e.rect(x,26,4,181,.24,.25,-.17)
   e.rect(x+4,26,2,181,.67,.53,.09)
  }
 }else{
  for(let row=0;row<4;row++){
   const y=2+row*58
   let x=row%2?-28:2
   for(let col=0;x<field;col++){
    const n=hash(col,row,631),w=Math.ceil(42+93*n),tone=.58+.16*hash(col,row,3785)
    e.plate(x,y,w,57,tone,n*.22-.15)
    if(n>.49){
     e.plate(x+8,y+10,w-18,16,tone*.91,n*.29)
     e.grille(x+w-25,y+32,15,13,4)
     e.rect(x+11,y+39,w*.30,2,tone*.62,.43,.12)
     e.stud(x+8,y+48,2,.68)
    }
    for(const a of [x+6,x+w-7])for(const b of [y+6,y+49])e.stud(a,b,1,.65)
    x+=w
   }
  }
  for(const x of [2,225]){
   e.rect(x,0,5,field,.28,.26)
   e.rect(x+5,0,2,field,.49,.48)
  }
 }
}

function band(e:Engraving,lip:boolean){
 e.rect(0,0,field,field,lip?.58:.62,.48,lip?.27:.08)
 for(let row=0;row<4;row++){
  const y=4+row*57
  const tone=lip&&row%2?.54:.69
  e.plate(6,y,220,53,tone,lip?.42:.08)
  e.rect(12,y+7,208,2,.43,.43)
  e.rect(12,y+9,208,4,lip?.75:.62,.49,.38)
  e.rect(12,y+44,208,4,.48,.53)
  for(let x=15;x<218;x+=20){
   if(row===1||row===3)e.grille(x,y+21,13,15,3)
   else e.stud(x,y+27,2,.77)
  }
 }
}

function lining(e:Engraving,rib:boolean){
 e.rect(0,0,field,field,.40,.25,-.2)
 const columns=rib?4:6,pitch=field/columns
 for(let col=0;col<columns;col++){
  const x=col*pitch,tone=.53+.19*hash(col,77,943)
  e.plate(x+2,1,pitch-4,230,tone,rib?.34:.06)
  e.rect(x+8,15,3,200,.38,.28,.04)
  e.rect(x+12,15,2,200,.65,.49,.19)
  if(!rib&&col%2===1){
   for(const y of [25,78,133,182])e.grille(x+16,y,17,30,4)
  }
  for(const y of [6,56,112,170,221])e.stud(x+pitch-8,y,2,.72)
 }
 const rest=rib?[11,214]:[3,222]
 for(const y of rest){
  e.rect(0,y,field,7,.29,.26)
  e.rect(0,y+7,field,2,.70,.53,.27)
  if(rib)e.lamp(11,y+3,210,3,.12,amber,5)
 }
}

function glass(e:Engraving){
 e.rect(0,0,field,field,.25,.20,-.16)
 e.plate(1,8,230,216,.48,.12)
 e.plate(8,20,216,192,.65,.55)
 for(let y=24;y<207;y++){
  const diffuse=Math.exp(-Math.pow((y-116)/47,2))
  e.rect(10,y,212,1,.33+diffuse*.42,.47,diffuse*.78)
  e.lamp(11,y,210,1,.82*diffuse,ivory,1)
 }
 for(const x of [10,55,115,176,220])e.rect(x,21,2,190,.48,.54,.4)
}

function service(e:Engraving){
 e.rect(0,0,field,field,.50,.40)
 for(let c=0;c<4;c++){
  const x=2+c*58
  e.plate(x,2,54,228,.66,.04)
  e.plate(x+6,12,42,207,.26,-.1)
  e.grille(x+9,22,36,65,6)
  e.grille(x+9,143,36,62,6)
  e.plate(x+10,96,34,40,.52,.33)
  for(let i=0;i<4;i++){
   const y=102+i*8
   e.rect(x+15,y,24,4,.69,.34,.52)
   if(c!==1||i%2===0)e.lamp(x+15,y,24,4,.46+(i%3)*.10,i===2?ivory:amber,5)
  }
  e.lamp(x+22,13,10,3,.65,c===2?cool:ivory,3)
  for(const y of [7,224])for(const dx of [6,46])e.stud(x+dx,y,2,.74)
 }
}

function dock(e:Engraving){
 e.rect(0,0,field,field,.28,.34,-.16)
 e.plate(16,11,200,210,.43,.24)
 e.plate(34,28,164,176,.25,.13)
 e.plate(61,52,110,128,.34,.08)
 e.grille(73,59,86,114,9)
 for(const x of [43,177]){
  e.rect(x,48,12,136,.20,.30,.42)
  e.lamp(x+3,58,6,115,.41,amber,12)
  for(const y of [63,162])e.lamp(x+3,y,6,7,.31,ivory,5)
 }
 for(const x of [73,98,123,148])e.lamp(x,167,11,4,.28,ivory,7)
 e.lamp(75,53,82,3,.18,amber,7)
}

function beacon(e:Engraving){
 e.rect(0,0,field,field,.35,.30)
 e.plate(18,33,196,166,.52,.11)
 for(const [x,power] of [[37,.53],[137,.38]]){
  e.plate(x,55,59,122,.24,.19)
  e.lamp(x+14,102,31,29,power,ivory,20)
  e.lamp(x+11,96,37,8,.27,amber,11)
 }
}

function windows(e:Engraving){
 e.rect(0,0,field,field,.31,.29)
 e.plate(28,8,176,216,.46,.17)
 for(const y of [40,89,145,192]){
  e.plate(54,y-7,124,20,.23,-.19)
  e.lamp(70,y,28,5,.46,ivory,6)
  e.lamp(103,y,23,5,.32,ivory,6)
  e.lamp(131,y,29,5,.37,amber,6)
 }
}

const palettes:ReadonlyArray<{albedo:RGB,shadow:RGB}>=[
 {albedo:[.083,.094,.104],shadow:[.050,.058,.068]},
 {albedo:[.135,.145,.150],shadow:[.062,.070,.075]},
 {albedo:[.166,.136,.105],shadow:[.086,.072,.054]},
 {albedo:[.273,.200,.120],shadow:[.134,.090,.052]},
 {albedo:[.279,.236,.195],shadow:[.134,.099,.071]},
 {albedo:[.36,.277,.183],shadow:[.176,.126,.081]},
 {albedo:[.53,.39,.22],shadow:[.17,.094,.049]},
 {albedo:[.22,.215,.199],shadow:[.091,.082,.070]},
 {albedo:[.147,.116,.084],shadow:[.095,.071,.047]},
 {albedo:[.109,.121,.126],shadow:[.066,.061,.052]},
 {albedo:[.092,.102,.107],shadow:[.067,.061,.051]},
]
const oxidation=[.26,-.06,-.48]
const seamWeight=Float32Array.from({length:field},(_,i)=>T.MathUtils.clamp((Math.min(i,field-1-i)-1)/7,0,1))

function texture(bytes:Uint8Array<ArrayBuffer>,name:string){
 // These are linear data on both the native renderer and WebGL.
 const map=new T.DataTexture(bytes,atlasWidth,atlasHeight)
 map.name=name
 map.generateMipmaps=true
 map.minFilter=T.LinearMipmapLinearFilter
 map.magFilter=T.LinearFilter
 map.anisotropy=4
 map.needsUpdate=true
 return map
}

export function forgeFinish(){
 const skin=new Uint8Array(atlasWidth*atlasHeight*4)
 const relief=new Uint8Array(skin.length),glow=new Uint8Array(skin.length)
 const convert=(n:number)=>Math.round(T.MathUtils.clamp(n,0,1)*255)
 for(let tile=0;tile<palettes.length;tile++){
  const cut=new Engraving(),{albedo,shadow}=palettes[tile]
  const patina=noiseField(field,field,41,884+tile*47)
  const pitting=noiseField(field*1.73,field,12,1697+tile*63)
  switch(tile){
   case finish.shell:shell(cut,false);break
   case finish.armor:shell(cut,true);break
   case finish.ring:band(cut,false);break
   case finish.lip:band(cut,true);break
   case finish.liner:lining(cut,false);break
   case finish.rib:lining(cut,true);break
   case finish.glass:glass(cut);break
   case finish.service:service(cut);break
   case finish.dock:dock(cut);break
   case finish.beacon:beacon(cut);break
   case finish.windows:windows(cut);break
  }
  // Match the tile edges where courses repeat around the circumference or
  // meet the opposite half at the central joint.
  const fade=(x:number,y:number)=>Math.min(seamWeight[x],seamWeight[y])
  const elevation=(x:number,y:number)=>{
   const weight=fade(x,y)
   return weight ? .37+(cut.height[x+y*field]-.37)*weight : .37
  }
  const x0=tile%4*tileSize,y0=(tile>>2)*tileSize
  for(let j=0;j<tileSize;j++)for(let i=0;i<tileSize;i++){
   const x=Math.min(field-1,Math.max(0,i-tileInset)),y=Math.min(field-1,Math.max(0,j-tileInset))
   const src=x+y*field,dst=((y0+j)*atlasWidth+x0+i)*4
   const large=patina(x,y)-.5
   const pits=pitting(x*1.73,y)-.5
   const grain=hash(x,y,2759+tile*843)-.5
   const brush=hash(x,(y/5)|0,5451+tile*79)-.5
   const corrosion=Math.max(0,pits*.55+large*.73-.17)
   const variation=large*.14+pits*.081+grain*.041+brush*.031
   const weight=fade(x,y)
   const value=.51+(cut.tone[src]+variation-.51)*weight
   const heat=(cut.heat[src]+corrosion*2)*weight
   const nX=(elevation(x-1,y)-elevation(x+1,y))*.78+brush*.036*weight
   const nY=(elevation(x,y-1)-elevation(x,y+1))*.74+grain*.027*weight
   const z=.5/Math.hypot(nX,nY,1)
   relief[dst]=convert(.5+nX*z);relief[dst+1]=convert(.5+nY*z);relief[dst+2]=convert(.5+z)
   for(let c=0;c<3;c++){
    const warm=1+heat*oxidation[c]
    skin[dst+c]=convert(albedo[c]*value*warm)
    glow[dst+c]=convert(.055*shadow[c]*value*value*warm+cut.light[src*3+c]*weight)
   }
   skin[dst+3]=relief[dst+3]=glow[dst+3]=255
  }
 }
 return {
  map:texture(skin,'Heighliner · forged shell and etched plating'),
  normalMap:texture(relief,'Heighliner · relief of welds and inlays'),
  emissiveMap:texture(glow,'Heighliner · embedded light and bounce'),
 }
}
