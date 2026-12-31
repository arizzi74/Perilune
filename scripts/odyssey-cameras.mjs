// Pass through View.cameraEffect after stageMoon. Transmit at 3.0 s.
// Coordinates in the three shots are metres in the actual landmark frame.
export function lunarFilm(cam,f,view,t){
 const g=view.ground
 g.update(f,view.maps.tileFiltering)
 const slab=g.group.getObjectByName('Lunar monolith')
 if(!slab?.visible)throw Error('Stage the lunar landing before photographing the monolith')
 const vec=(x,y,z)=>cam.position.clone().set(x,y,z)
 const mix=(a,b,u)=>a+(b-a)*u
 // Carry some dolly speed through each edit.
 const travel=u=>{u=Math.max(0,Math.min(1,u));return .58*u+.42*u*u*(3-2*u)}
 let eye,aim,lens,bank
 if(t<4){
  // Drop over the polar plain. The lander slides left against the near
  // motionless glass and the sliver of Earth above the far rim.
  const u=travel(t/4)
  eye=vec(mix(98,60.5,u),mix(20.2,7.4,u),mix(145,102,u))
  aim=vec(mix(-5.65,-8.4,u),mix(17.25,16.45,u),0)
  lens=mix(41,43,u)
  bank=.011*(1-u)
 }else if(t<8.5){
  // Skim the umbra, rise at the face and catch the real Sun on the
  // right-hand bevel as the four orbital traces emerge from the slit.
  const u=travel((t-4)/4.5)
  eye=vec(mix(15.45,.05,u),mix(3.95,5.6,u),mix(48.2,32.4,u))
  aim=vec(mix(1.65,-1.02,u),mix(18.9,11.25,u),mix(2.15,3.62,u))
  lens=mix(63.5,56,u)
  bank=.012-.022*u
 }else{
  // Spiral in on the live occultation centre, including its initial
  // upward release. Finish on a 65%-of-frame disk for a planetary cut.
  const u=travel((t-8.5)/5.5)
  const center=slab.getObjectByName('Signal · four satellites').position
  const theta=mix(-.46,.122,u),tilt=mix(-.22,.164,u)
  lens=mix(47.5,35,u)
  const end=1.94*Math.hypot(1,1/(.65*Math.tan(17.5*Math.PI/180)))
  const radius=end*Math.pow(17.85/end,1-u),arm=radius*Math.cos(tilt)
  eye=vec(Math.sin(theta)*arm,radius*Math.sin(tilt),Math.cos(theta)*arm).add(center)
  aim=vec(-1.04*(1-u),.48*(1-u),0).add(center)
  bank=-.021*(1-u)
 }
 const toGround=p=>p.applyQuaternion(slab.quaternion).add(slab.position)
 toGround(eye);toGround(aim)
 const terrain=g.group,up=vec(0,1,0).applyQuaternion(terrain.quaternion)
 const origin=terrain.position.clone().negate().applyQuaternion(terrain.quaternion.clone().invert())
 // Test the full boom on the same triangles that support the gear. Preserve
 // the intended look point if a ridge requires more ground clearance.
 for(let i=1;i<=16;i++){
  const u=i/16
  const floor=g.surfaceHeight(mix(origin.x,eye.x,u),mix(origin.z,eye.z,u))
  eye.y=Math.max(eye.y,origin.y+(floor+2.32-origin.y)/u)
 }
 const world=p=>p.applyQuaternion(terrain.quaternion).add(terrain.position)
 const saved=cam.up.clone()
 cam.position.copy(world(eye));cam.up.copy(up)
 cam.lookAt(world(aim));cam.up.copy(saved)
 cam.rotateZ(bank)
 cam.near=.19;cam.far=230000;cam.fov=lens
 cam.updateProjectionMatrix();cam.updateMatrixWorld()
}

export const mode=t=>t>=23.5&&t<29.5||t>=70&&t<75?'cockpit':'chase'

// All optical moves use the local flight camera, relative to the real
// vessel. No substitutions for the ship, moons, sky or light sources.
export function compose(cam,f,view,t){
 if(t<14)return lunarFilm(cam,f,view,t)
 const turn=(a,b)=>{const u=Math.max(0,Math.min(1,(t-a)/(b-a)));return u*u*(3-2*u)}
 const track=(a,b)=>.67*(t-a)/(b-a)+.33*turn(a,b)
 if(t>=82){
  const u=track(82,96)
  cam.fov*=1.078-.101*u
  cam.rotateY(-.066+.081*u)
  cam.rotateX(.031-.063*u)
  cam.updateProjectionMatrix();cam.updateMatrixWorld()
  return
 }
 if(mode(t)==='cockpit'){
  const u=t<29.5?track(23.5,29.5):1-track(70,75)
  cam.fov*=1.03-.19*u
  cam.rotateY(.071+.096*u);cam.rotateX(.085-.071*u)
  cam.updateProjectionMatrix();cam.updateMatrixWorld()
  return
 }
 // Default exterior formation as the near stream folds into the shell
 // and again through peak light, shell crossing and fragments.
 if(t>=39.5&&t<47.5||t>=58.25&&t<70)return
 const dir=f.s.p.clone().normalize().negate(),axis=f.d.b.pole
 const right=dir.clone().cross(axis).normalize(),up=right.clone().cross(dir).normalize()
 let lens=42,x=0,y=0,roll=0,shipX=-3.6,shipY=-.16,shipScale=.21
 if(t<23.5){
  const u=turn(14,22.95)
  // Match cut on the disc. The hull enters at left just as the first
  // monolith divides, and we drift towards the bridge.
  lens=42-6*u
  x=-.108*u;y=-.018*u
  roll=.17*u
  shipX=-1.52+1.01*Math.pow(u,.82)
  shipY=-.24-.24*u
  shipScale=.24+.255*u
 }else if(t<39.5){
  // Track the migrating edge of the swarm at telescopic magnification.
  const u=track(29.5,39.5)
  x=-.102+.242*u;y=.098-.118*u
  lens=13.8-4.1*u
  roll=.062-.265*u
 }else if(t<58.25){
  const u=track(47.5,58.25)
  lens=32.4-5.8*u+8.3*turn(55.2,58.25)
  roll=-.058+.074*u
  x=.016*(1-u)
 }else{
  const u=track(75,82)
  x=.096-.052*u;y=.051-.041*u
  lens=22.3+12.7*u;roll=.08+.112*u
 }
 const aim=dir.addScaledVector(right,x).addScaledVector(up,y).normalize()
 const prior=cam.up.clone()
 cam.position.setScalar(0)
 cam.up.copy(up);cam.lookAt(aim);cam.up.copy(prior);cam.rotateZ(roll)
 const h=Math.tan(lens*Math.PI/360)
 const span=Math.max(f.s.spec.length,f.s.spec.beam)
 const range=span/(2*h*shipScale)
 cam.position.set(-shipX*h*cam.aspect,-shipY*h,1).multiplyScalar(range).applyQuaternion(cam.quaternion)
 cam.fov=lens;cam.near=Math.max(.08,range*.018)
 cam.updateProjectionMatrix();cam.updateMatrixWorld()
}
