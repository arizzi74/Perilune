import {studio} from './studio.mjs'
import assert from 'node:assert/strict'
const {browser,p,shot,errors}=await studio({width:+process.env.W||996,height:+process.env.H||618,quality:process.env.Q||'high'})
try{
 for(const [from,to,mode,reduced] of [['earth','cygnus','chase',false],['cygnus','kepler16b','chase',false],['lich','io','cockpit',false],['io','quasar','chase',true],['quasar','cygnus','chase',false]]){
  await p.emulateMedia({reducedMotion:reduced?'reduce':'no-preference'})
  const result=await p.evaluate(([from,to,mode])=>{
   const g=window.view,f=window.flight
   f.reset(from);g.draw(f,1);g.rig.change(mode);g.draw(f,1)
   return f.navigate('warp',to)
  },[from,to,mode])
  await p.waitForTimeout(300)
  console.log(from,'to',to,result)
  for(const t of from==='earth'?[.04,.48,.97,1.26,1.56,1.82,1.945,2.4,2.75,3.55]:[1.13,2.34,3.55]){
   const [id,age,prop,alt,pixels,modeNow]=await p.evaluate(t=>{
    const f=window.flight,g=window.view
    const dt=t-f.clock
    while(f.clock<t-1e-10)f.advance(Math.min(.05,t-f.clock))
    g.draw(f,dt);window.hud.update(true)
    if(f.jump?.target==='cygnus'&&f.s.primary==='quasar'){
     const star=g.sky.stellar
     if(!star.paths||!star.portal||star.portal===star.paths)throw Error('Missing secondary lens table')
     if(star.uniforms.paths.value!==star.paths.texture)throw Error('Stale lens map on departure')
    }
    return [f.d.id,f.jump?.age??null,f.s.prop,f.d.alt,g.fold?.width,g.rig.mode]
   },t)
   console.log(id,age,alt,modeNow)
   assert.equal(id,t<1.9113?from:to)
   assert.equal(mode,modeNow)
   assert.equal(prop,54000)
   if(t>3.45){assert.equal(age,null);assert.equal(pixels,0)}
   await shot((process.env.TAG||'join')+'-'+from+'-'+Math.round(t*1000))
  }
 }
 assert.deepEqual(errors,[])
}finally{await browser.close()}
