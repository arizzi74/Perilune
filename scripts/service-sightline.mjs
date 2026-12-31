// Browser side of the EVA test. Trace the actual suit-to-airlock cable
// across one full swing while the pilot holds the working position.
import {Raycaster,Vector3} from 'three'

export function panelVisible(ev,panel,f){
 const {gear,suit,look}=ev,line=gear.line.mesh
 const controls=[new Vector3(0,0,.138)]
 for(let i=0;i<5;i++){
  const x=-.245+i*.121
  controls.push(new Vector3(x,.061,.184),new Vector3(x,-.104,.141))
 }
 const cast=new Raycaster(),eye=suit.p.clone().applyQuaternion(f.s.q)
 for(let i=0;i<16;i++){
  gear.pose(undefined,f.s.q,suit,look.q,f.clock+i*2*Math.PI/(.84*16),false,undefined,[panel.system])
  gear.group.updateMatrixWorld(true)
  line.geometry.computeBoundingSphere()
  for(const control of controls){
   const delta=panel.hardware.localToWorld(control.clone()).sub(eye)
   cast.near=.04
   cast.far=delta.length()
   cast.set(eye,delta.normalize())
   if(cast.intersectObject(line,false).length)return false
  }
 }
 return true
}
