import assert from 'node:assert/strict'
import {test} from 'node:test'
import {createServer} from 'vite'
import {journeys} from '../src/imperium/journeys'

test('Atlas and Start a flight find Odyssey chapters alongside worlds and existing journeys',async t=>{
 const vite=await createServer({
  configFile:false,optimizeDeps:{noDiscovery:true},server:{middlewareMode:true,hmr:false,ws:false,watch:null},appType:'custom'
 })
 t.after(()=>vite.close())
 const {Atlas}=await vite.ssrLoadModule('/src/ui/catalog.ts') as typeof import('../src/ui/catalog')
 const atlas=new Atlas()
 const actions=(query:string,start=false)=>{
  const result={innerHTML:''}
  const target={querySelector:(selector:string)=>selector===(start?'#start-results':'#catalog-results')?result:{}}
  atlas.search(target as unknown as HTMLElement,'earth',query,start)
  return Array.from(result.innerHTML.matchAll(/data-action="([^"]+)"/g),match=>match[1])
 }
 for(const start of [false,true]){
  assert.deepEqual(actions('A Space Odyssey',start),['journey/odyssey','journey/swarm','journey/nova'])
  assert.equal(actions('lunar monolith',start)[0],'journey/odyssey')
  assert.equal(actions('nova',start)[0],'journey/nova')
  assert.equal(actions('Jupiter',start)[0],start?'start/jupiter':'browse/jupiter')
  assert.ok(actions('Jupiter',start).includes('journey/swarm'))
  assert.equal(actions('Io',start).some(action=>action.startsWith('journey/')),false)
  assert.deepEqual(actions('Dune',start).filter(action=>action.startsWith('journey/')),journeys.map(j=>'journey/'+j.id))
 }
 assert.deepEqual(actions('Ix').slice(0,3),['browse/ix','gate-target/ix','journey/vernii'])
 assert.deepEqual(actions('Ix',true).slice(0,2),['imperium-orbit/ix','journey/vernii'])
 assert.equal(actions('Ix gate')[0],'gate-target/ix')
})
