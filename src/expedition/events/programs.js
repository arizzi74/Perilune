export const eventVertex=`varying vec2 uvScreen;
void main(){
 uvScreen=position.xy;
 gl_Position=vec4(position.xy,0.,1.);
}`

// Compile only the active scene's effects. Orbital scenes share one sky.
/** @param {Record<string,string>} sources */
export function eventSources({screen,celestial,clouds,plasma,impact,shower,tide,remnant,plasmaStage,observer}){
 const volume=type=>screen.replace('// MODULE',celestial+'\n#define CLOUD '+type+'\n'+clouds)
  .replace('// SCENE','c=journey(uv);')
 return {
  scenery:screen.replace('// MODULE',celestial).replace('vec3 c=stars(uv);','vec3 c=skyLight(cameraRay(uv));'),
  observer:screen.replace('// MODULE',celestial+'\n'+observer)
    .replace('vec3 c=stars(uv);','vec3 c=skyLight(cameraRay(uv));').replace('// SCENE','c=observerScene(uv,c);'),
  orion:volume(0),eagle:volume(1),crab:volume(2),
  collision:screen.replace('// MODULE',impact).replace('// SCENE','c=worldHit(p,c);'),
  meteors:screen.replace('// MODULE',shower).replace('// SCENE','c=meteorShower(p,c);'),
  disruption:screen.replace('// MODULE',tide).replace('// SCENE','c=disruption(p,c);'),
  supernova:screen.replace('// MODULE',remnant).replace('// SCENE','c=collapse(p,c);'),
  kilonova:screen.replace('// MODULE',remnant).replace('// SCENE','c=merger(p,c);'),
  plasma:screen.replace('// MODULE',plasma.replace(/^uniform .*;$/gm,'')+plasmaStage)
   .replace('// SCENE','c=solarScene(p,c);')
 }
}
