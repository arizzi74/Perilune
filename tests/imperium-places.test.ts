import test from 'node:test'
import assert from 'node:assert/strict'
import {imperiumWorlds} from '../src/imperium/worlds'
import {findWorlds} from '../src/imperium/search'
import {searchedDistrict} from '../src/imperium/places'
import {matchingPorts} from '../src/ui/heighliner-search'
import {imperialMatches} from '../src/ui/map-imperium'

function resolves(q:string,id:string){
 assert.equal(findWorlds(q)[0]?.id,id,'Dune directory · '+q)
 assert.equal(imperialMatches(q)[0]?.id,id,'Star charts · '+q)
 assert.equal(matchingPorts(q)[0],id,'Heighliner · '+q)
}

test('Exact names, landing sites and aliases retain priority on every chart',()=>{
 for(const w of imperiumWorlds)for(const label of [w.id,w.name,w.site,...w.aliases])resolves(label,w.id)
 for(const [label,id] of Object.entries({
  'Dune Ix':'ix',Hilacia:'ix',Atreides:'caladan','Cala City':'caladan','House Harkonnen':'giedi','Harko City':'giedi',
  'Vernii machine works':'ix','Vernii viewfinder':'ix','Lift depth console':'ix','Freight lift':'ix',
  'House Taligari':'artisia','Hagal I':'hagal','Hagal V':'perdiccas',
  'Imperial Prison Planet':'salusa','Sculptors’ Paradise':'ecaz','Bene Gesserit':'wallach',
  'Bene Tleilax':'tleilax','Canopus III':'arrakis','Arrakis 2':'arvon','House Ordos':'draconis',
  'Imperial Palace':'kaitain','Emperor’s palace':'kaitain','Imperial Palace on Arrakis':'arrakis'
 }))resolves(label,id)
})

test('Arrakis site queries select the requested landing, other geographic hints only select the world',()=>{
 for(const [query,district] of Object.entries({
  'Arrakeen · Shield Wall':'shield',Arrakeen:'shield','Shield Wall':'shield',
  'New Arrakeen':'palace','New Arrakeen · Imperial Basin':'palace','Imperial Basin':'palace',
  'Arrakis Imperial Palace':'palace','Emperor’s palace on Arrakis':'palace','Arrakeen palace':'palace',
  'Fremen ruins':'ruins','Fremen ruins · Windtrap field':'ruins','Windtrap field':'ruins'
 })){
  resolves(query,'arrakis')
  assert.equal(searchedDistrict(query),district)
 }
 for(const q of ['Sietch Tabr','Carthag','Veterans District']){
  resolves(q,'arrakis')
  assert.equal(searchedDistrict(q),undefined)
  assert.equal(imperialMatches(q)[0].alias,undefined)
 }
})

test('On-screen worlds keep their source and recovery filters',()=>{
 const film=findWorlds('','filmed')
 assert.deepEqual(film.map(w=>w.id).sort(),['arrakis','caladan','enfeil','giedi','kaitain','lankiveil','salusa','wallach'])
 assert.ok(film.every(w=>findWorlds('',w.source).includes(w)))
 assert.deepEqual(findWorlds('','screen').map(w=>w.id),['draconis'])
 assert.equal(findWorlds('Enfiel','filmed')[0].id,'enfeil')
 assert.equal(findWorlds('Ix','filmed').some(w=>w.id==='ix'),false)
 assert.deepEqual(findWorlds('Atreides','found',w=>w.id==='caladan').map(w=>w.id),['caladan'])
})
