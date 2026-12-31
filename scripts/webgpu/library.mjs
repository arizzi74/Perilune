import {readFileSync,readdirSync} from 'node:fs'
import {join} from 'node:path'
import {signature} from '../../src/webgpu/signature.js'
import {addTerrain} from './terrain.mjs'
import {addEvents} from './events.mjs'
import {externalWorldSource,planetSources,solarSource,stellarSource} from '../../src/view/programs.js'

// Build from the same GLSL as the compatibility path. The source identifiers
// include the preprocessor definitions, so a change can never silently bind
// an old shader layout. Additional effects can be registered independently.
export function flightShaders(root,watch=()=>{}){
 const catalog=new Map()
 const source=file=>{
  const path=join(root,'src',file)
  watch(path)
  return readFileSync(path,'utf8')
 }
 const view=file=>source('view/'+file)
 const effect=file=>source('expedition/'+file)
 const add=(name,vertex,fragment,defines={},points=false)=>{
  const attributes={}
  if(/\binstanceMatrix\b/.test(vertex))attributes.instanceMatrix='mat4'
  if(/\binstanceColor\b/.test(vertex))attributes.instanceColor='vec3'
  const id=signature(vertex,fragment,defines,points)
  if(Array.from(catalog.values()).some(record=>record.id===id)||catalog.has(name))throw Error('Duplicate shader '+name)
  // Color transfer and tone mapping run once after the floating-point
  // spacecraft pass. These Three chunks are empty when targeting HDR.
  const includes={tonemapping_fragment:'',colorspace_fragment:''}
  catalog.set(name,{id,vertex,fragment,defines:{...defines,PERILUNE_NATIVE:1},attributes,points,includes})
 }
 const screen=view('screen.vert')
 const bend=effect('optics/limb.glsl'),optics=effect('optics/atmosphere.glsl')
 const solar=solarSource({bend,optics,skySource:view('sky.frag'),plasma:effect('events/solar.frag')})
 add('solar',screen,solar)
 add('monolith-shell',screen,source('odyssey/swarm-shell.frag'))
 add('monolith-flight',source('odyssey/swarm-flight.vert'),source('odyssey/swarm-flight.frag'))
 add('jovian-nova',screen,source('odyssey/nova.frag'))
 add('jump',view('fold.vert'),view('fold.frag'))
 add('heighliner',view('fold.vert'),view('heighliner.frag'))
 add('heighliner-lights',view('heighliner-lights.vert'),view('heighliner-lights.frag'))
 // One lazy program per crossing. Keep the vertex and assembled fragment
 // identical to PassagePlate so both renderers share the same ray math.
 for(const file of readdirSync(join(root,'src/expedition/spacetime/scenes')).sort()){
  if(!file.endsWith('.glsl'))continue
  const src=['sky.glsl','scenes/'+file,'film.glsl'].map(f=>effect('spacetime/'+f)).join('\n')
  add('spacetime-'+file.slice(0,-5),view('fold.vert'),src)
 }
 add('deep-field',screen,view('deep-field.frag'))
 add('deep-galaxy',screen,view('deep-galaxy.frag'))
 add('galaxy-interior',screen,view('host-band.frag'))
 add('catalogue',bend+optics+view('stars.vert'),view('stars.frag'),{},true)
 add('magnetosphere',screen,effect('optics/aurora.frag'))
 add('polar',screen,effect('optics/polar.frag'))
 const {chartedFrag,planetFrag}=planetSources({
  bend,occultation:view('occultation.frag'),planetSource:view('planet.frag'),worlds:view('worlds.frag'),
  ringSource:view('rings.frag'),weather:view('weather.frag'),exo:view('remote-planet.frag'),
  jovianAtmosphere:view('jovian.frag'),terrestrialSource:view('terrestrial.frag'),
  coastalAir:view('coastal-air.frag'),frontier:view('frontier.frag')
 })
 const names=['earth','moon','giant','distant','frontier','charted']
 for(const [WORLD,VOLUME,RINGED=0,ROCK_MESH=0] of [
  [0,0],[0,1],[1,0],[2,0],[2,1],[2,0,1],[2,1,1],[3,0],[3,1],[4,0],[4,1],[5,0],[5,0,0,1]
 ]){
  const label=names[WORLD]+(VOLUME?'-air':'')+(RINGED?'-rings':'')+(ROCK_MESH?'-rock':'')
  add(label,ROCK_MESH?view('planetoid.vert'):screen,WORLD===5?chartedFrag:planetFrag,{WORLD,VOLUME,RINGED,ROCK_MESH})
 }
 add('imperial-front',screen,view('imperial-front.frag'))
 add('imperial-vault',view('imperial-vault.vert'),view('imperial-vault.frag'))
 add('imperial-beam',view('imperial-vault.vert'),view('imperial-beam.frag'))
 add('imperial-ground',view('imperial-ground.vert'),view('imperial-ground.frag'))
 add('imperium',screen,view('imperium.frag'),{WORLD:6,VOLUME:0,RINGED:0,ROCK_MESH:0})
 add('charted-external',screen,externalWorldSource(chartedFrag,view('external-weather.glsl')),
  {WORLD:5,VOLUME:0,RINGED:0,ROCK_MESH:0})
 const stars={stellar:view('stellar.frag'),kerr:effect('gravity/kerr.frag'),lens:view('black-hole.frag'),
  golden:view('gargantua.frag'),caustics:view('gargantua-fall.frag'),pulsar:view('pulsar.frag')}
 for(const REGION of [1,2,3,4,5,6]){
  const black=[2,4,5].includes(REGION)
  for(const trace of black?[false,true]:[false]){
   for(const CHARTED of REGION===6?[0,1]:[0]){
    const label='star-'+REGION+(trace?'-spin':CHARTED?'-chart':'')
    add(label,screen,stellarSource(stars,trace,black,REGION===5,REGION===3),{REGION,CHARTED})
   }
  }
 }
 add('star-6-external',screen,stellarSource(stars,false,false,false,false),{REGION:6,CHARTED:0,EXTERNAL:1})

 // Several small programs live next to their mesh definitions. Extract only
 // literal shader strings from those modules, without running application code.
 function literal(path,key,index=0){
  const content=source(path+'.ts')
  const expression=new RegExp('(?<![.\\w])'+key+'\\s*[:=]\\s*\x60([^\x60]*)\x60','g')
  const text=[...content.matchAll(expression)][index]?.[1]
  if(!text||text.includes('${'))throw Error('Expected shader literal '+path+' '+key)
  return text.replaceAll('\\n','\n')
 }
 const embedded=(name,path,stem='',points=false,defines={})=>{
  const vert=stem==='#'?'vertexShader':stem?stem+'Vertex':'vertex'
  const frag=stem==='#'?'fragmentShader':stem?stem+'Fragment':'fragment'
  add(name,literal(path,vert),literal(path,frag),defines,points)
 }
 embedded('plumes','view/plumes','',true)
 const quad=literal('view/tesseract','quadVertex')
 for(const layer of ['beam','pane','fiber','spark','sky','echo','film']){
  const stem='tesseract-'+layer
  add(stem,['sky','echo','film'].includes(layer)?quad:view(stem+'.vert'),view(stem+'.frag'))
  if(layer==='beam')add(stem+'-projected',view(stem+'.vert'),view(stem+'.frag'),{HYPERCUBE:1})
 }
 embedded('navigation-table','expedition/eva/plot','#')
 const dive='expedition/surface/'
 const ocean=dive+'ocean-shaders',shared=literal(ocean,'shared'),encoded=literal(ocean,'encode')
 const modules=source(ocean+'.ts').split('export function ').slice(2)
 for(const [index,name] of ['water-sky','water-boundary','water-suspension','water-crystals'].entries()){
  const piece=modules[index]
  const parts=piece.matchAll(/const (?:vertex|fragment)Shader=(shared\+)?`([^`]*)`(\+encode\+`\}`)?/g)
  const [vertex,fragment]=[...parts].map(m=>(m[1]?shared:'')+m[2]+(m[3]?encoded+'}':''))
  if(!vertex||!fragment)throw Error('Missing water shader '+name)
  add(name,vertex,fragment,{},index>=2)
 }
 embedded('bubbles',dive+'ocean','#',true)
 embedded('shoal',dive+'pelagic','#')
 embedded('manta',dive+'pelagic','#',false,{RAY:1})
 embedded('exhaust','view/shuttle','exhaust')
 embedded('shock','view/effects','plasma')
 embedded('sparks','view/effects','sparks')
 embedded('jets','view/jets','#')
 embedded('raptor','view/starship-drive','exhaust')
 embedded('raptor-glow','view/starship-drive','glow')
 embedded('raptor-jet','view/starship-drive','#')
 for(const DRIVE of [0,1])embedded(DRIVE?'carrier-drive':'carrier-glow','view/battlestar','#',false,{DRIVE})
 embedded('vapour','view/sea-spray','#')
 embedded('blast','view/ground-plume','sheet')
 embedded('grain','view/ground-plume','grain')
 embedded('drift','view/spindrift','ribbon')
 embedded('snow','view/spindrift','grain',true)
 embedded('engine','expedition/fleet/hardware')
 add('fragments',effect('gravity/fragments.vert'),effect('gravity/fragments.frag'))
 add('ice',effect('environment/ice.vert'),effect('environment/ice.frag'),{ICE_MESH:1})
 add('ice-dust',effect('environment/ice.vert'),effect('environment/ice.frag'),{},true)
 add('regolith',literal('expedition/environment/stone','vertex'),effect('environment/regolith.frag'))
 embedded('knot','expedition/environment/knots','',true)
 embedded('jet-dust','expedition/environment/jets','',true)
 add('neighbours',literal('expedition/environment/galactic-sky','starVert'),view('stars.frag'),{},true)
 const launch='expedition/ascent/'
 for(const [tag,src,stem] of [
   ['launch-flame','stack-plume','gas'],['launch-glow','stack-plume','corona'],['vent','stack-gas','vent'],
   ['deflect','stack-gas','deflect'],['mist','stack-gas','#'],['flash','pad-light','#'],
   ['spray','pad-steam','#'],['trail','trail','']
 ])embedded(tag,launch+src,stem)
 for(const high of [0,1]){
  const tag=high?'high':'low'
  embedded('plume-'+tag,launch+'stack-plume','volume',false,{STEPS:high?9:5})
  add('coast-'+tag,literal(launch+'pad-land','vertexShader'),effect('ascent/pad-coast.glsl'),{COAST_DETAIL:high})
  add('steam-'+tag,literal(launch+'pad-steam','shapes'),effect('ascent/pad-steam.glsl'),{PAD_DETAIL:high})
 }
 addTerrain(add,source,literal,embedded)
 addEvents(add,source,literal,embedded)
 const chart='expedition/galaxy/field'
 const full=literal(chart,'screen')
 add('galaxy-arms',full,effect('galaxy/clouds.frag'))
 add('galaxy-disk',full,effect('galaxy/disk.frag'))
 add('galaxy-stars',literal(chart,'points'),literal(chart,'glow'),{},true)
 embedded('stone-shadow','expedition/environment/encounters','shadow')
 return catalog
}
