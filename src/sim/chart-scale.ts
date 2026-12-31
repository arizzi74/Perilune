import {V} from './math'

// Logarithmic distance around the origin. On the stellar chart, compress
// the sparsely populated extragalactic range by a further factor of four.
// Continuing along the tangent beyond the last object keeps every screen
// point finite and reversible, even when panning outside the outer ring.
export class LogRadius{
 private boundary:number
 private transition:number
 constructor(private knee:number,private edge:number,outer=Infinity){
  this.boundary=Math.log1p(edge/knee)
  this.transition=Math.log1p(outer/knee)
 }
 project(radius:number){
  const u=radius<=this.edge?Math.log1p(radius/this.knee):this.boundary+(radius-this.edge)/(this.edge+this.knee)
  return u<=this.transition?u:this.transition+(u-this.transition)*.25
 }
 unproject(radius:number){
  const u=radius<=this.transition?radius:this.transition+(radius-this.transition)*4
  return u<=this.boundary?Math.expm1(u)*this.knee:this.edge+(u-this.boundary)*(this.edge+this.knee)
 }
 // In the stellar view preserve right ascension and the full 3D range.
 position(p:V,equatorial=false){
  const q=p.clone()
  if(equatorial){
   q.y=0
   // The poles have no preferred right ascension. Keep their true
   // distance visible at zero RA instead of collapsing them onto Sol.
   if(!q.lengthSq()&&p.y)q.x=1
  }
  return q.setLength(this.project(p.length()))
 }
 offset(q:V){
  return q.clone().setLength(this.unproject(q.length()))
 }
}
