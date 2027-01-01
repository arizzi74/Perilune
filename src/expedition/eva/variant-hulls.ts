import {clamp,mix,type V} from '../../sim/math'
import {type VehicleId} from '../../sim/vehicles'
import {shipExclusion} from '../../sim/imperial-hulls'

// Cross-sections in model coordinates, with -Z toward the nose. The
// clearance added here belongs to the suit or tether, not the equipment.
const seleneSections = [
 [-9.69,.081],[-9.21,1.02],[-8.35,1.31],[-7.43,1.57],[-6.06,1.96],
 [-4.47,2.50],[-2.65,3.04],[-.65,3.63],[1.32,4.17],[2.65,4.58],
 [3.57,4.66],[4.57,4.58],[5.18,4.26],[5.75,3.56],[6.74,3.22],
] as const
const viperSections = [
 [-4.99,-.045,.04,.05],[-4.37,-.033,.42,.18],[-3.72,-.008,.51,.24],
 [-2.04,.06,.75,.39],[-1.21,.07,.87,.43],[-.32,.028,.95,.49],
 [.57,-.01,1.03,.54],[1.55,-.087,1.07,.59],[2.43,-.137,1.02,.58],
 [3.58,-.143,.8,.54],[4.66,-.128,.28,.26],
] as const

function interval<T extends readonly [number,...number[]]>(rows:readonly T[],value:number){
 let i=1
 while(i<rows.length-1&&value>rows[i][0])i++
 const a=rows[i-1],b=rows[i]
 return {a,b,t:clamp((value-a[0])/(b[0]-a[0]))}
}

function ellipse(p:V,x:number,y:number,width:number,height:number){
 const dx=p.x-x,dy=p.y-y
 const scale=Math.hypot(dx/width,dy/height)
 if(scale<1e-8)p.y=y+height
 else if(scale<1){p.x=x+dx/scale;p.y=y+dy/scale}
}

export function projectSelene(p:V,clearance:number){
 if(p.z > 6.74+clearance || p.z < -9.69-clearance)return
 const {a,b,t}=interval(seleneSections,p.z)
 const radius=mix(a[1],b[1],t)+.08+clearance
 ellipse(p,0,0,radius,radius)
}

export function projectViper(p:V,clearance:number){
 if(p.z < -4.99-clearance || p.z > 4.99+clearance)return
 if(p.z<=4.68+clearance){
  const {a,b,t}=interval(viperSections,p.z)
  ellipse(p,0,mix(a[1],b[1],t),mix(a[2],b[2],t)+clearance,mix(a[3],b[3],t)+clearance)
 }
 if(p.z>-2.25-clearance&&p.z<.88+clearance&&p.y>.39){
  const z=clamp((p.z+2.25)/3.13)
  const crown=Math.sin(Math.PI*z)**.64
  ellipse(p,0,.423,.058+.52*crown+clearance,.04+.66*crown+clearance)
 }
 if(p.z>1.3-clearance){
  for(const side of [-1,1])ellipse(p,side*.91,-.165,.57+clearance,.59+clearance)
  if(p.z>3.5-clearance)ellipse(p,0,.72,.44+clearance,.45+clearance)
 }
 const x=Math.abs(p.x)
 if(x>.84-clearance&&x<2.9+clearance){
  const span=clamp((x-.84)/2.06),front=mix(-.64,2.33,span),back=mix(4.03,3.16,span)
  if(p.z>front-clearance&&p.z<back+clearance){
   const middle=mix(-.076,-.424,span),depth=mix(.224,.031,span)+clearance
   if(Math.abs(p.y-middle)<depth)p.y=middle+(p.y<middle?-depth:depth)
  }
 }
 if(p.z>2.6-clearance&&p.z<4.2+clearance&&p.y>.92&&p.y<1.95+clearance&&Math.abs(p.x)<.17+clearance)
  p.x=(p.x<0?-1:1)*(.17+clearance)
}

export function evaShipRadius(id:VehicleId,selene=false){
 return selene&&id==='pl01'?7.91:id==='viper'?5.58:shipExclusion(id)
}
