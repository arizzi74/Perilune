import {districts,type DistrictId} from './districts'
import type {ImperiumId,ImperiumWorld} from './worlds'

// Geographic search hints, kept separate from historical planet aliases.
// A city, house, or landmark can help find its world without suggesting
// that the simulation has a landing pad at that particular location.
const hints:Partial<Record<ImperiumId,readonly string[]>>={
 arrakis:[...districts.flatMap(d=>[d.label,d.name]),'Palace','Arrakeen palace','Arrakis palace','Imperial Palace on Arrakis',
  'Sietch Tabr','Carthag','Arrakis Basin','Old Arrakeen','Veterans District','Arrakeen Keep','Imperial Keep',
  'Fremen','Sandworm','Shai-Hulud','Spice','Melange','Canopus III','III Canopus','Canopus 3'],
 caladan:['Atreides','House Atreides','Atreides homeworld','Cala City','Cala Spaceport','Delta Pavonis III','Delta Pavonis 3'],
 giedi:['Harko City','Harko Arena','Harkonnen arena','House Harkonnen','Harkonnen homeworld','Barony','Ysai','Gammu Keep'],
 ix:['Ixian','Ixian workshops','House Vernius','Hilacia','Alkalurops IX','Alkalurops 9',
  'Vernii machine works','Vernii viewfinder','Freight lift','Lift depth console'],
 salusa:['Sardaukar','House Corrino','Imperial Prison Planet','Gamma Waiping III','Gamma Waiping 3'],
 kaitain:['Imperial capital','Imperial court','House Corrino','Emperor’s palace'],
 tleilax:['Bene Tleilax','Bene Tleilaxu'],
 richese:['House Richese','Eridani A IV','Eridani A 4'],
 wallach:['Bene Gesserit','Sisterhood','Laoujin IX','Laoujin 9'],
 lankiveil:['House Harkonnen','Whale fur'],
 chapterhouse:['Bene Gesserit','Sisterhood','Apple orchards'],
 junction:['Spacing Guild','Guild headquarters'],
 ecaz:['Sculptors’ Paradise','Sculptor’s Paradise','Alpha Centauri B IV','Alpha Centauri B 4'],
 ginaz:['Swordmasters of Ginaz','House Ginaz'],
 buzzell:['Soostone','Bene Gesserit exile'],
 rossak:['Sorceresses of Rossak','Sisterhood'],
 poritrin:['Holtzman','Zensunni','Epsilon Alangue III','Epsilon Alangue 3'],
 enfeil:['Rain coast','Black sand beach'],
 corrin:['Battle of Corrin'],
 tupile:['Sanctuary planet'],
 hagal:['Hagal I','Theta Shaowei II','II Theta Shaowei','Theta Shaowei 2'],
 grumman:['House Moritani','Niushe II','Niushe 2'],
 gamont:['Niushe III','Niushe 3'],
 chusuk:['Theta Shalish IV','Theta Shalish 4'],
 lampadas:['Bene Gesserit school'],
 artisia:['House Taligari','Taligari Senate'],
 zanovar:['House Taligari'],
 draconis:['House Ordos'],
 arvon:['Arrakis 2','Mouse Moon','Second Moon of Arrakis'],
 krelln:['Arrakis 1','First Moon of Arrakis']
}

export function imperialTerms(w:ImperiumWorld):readonly string[]{
 return [w.site,...w.site.split(' · '),...hints[w.id as ImperiumId]??[]]
}

export function placeKey(text:string){
 return text.normalize('NFKD').toLowerCase().replace(/[\u0300-\u036f'’]/g,'').replace(/[^a-z0-9]+/g,' ').trim()
}

export function imperialQuery(text:string){
 const q=placeKey(text).replace(/^(dune|imperium) /,'').replace(/^the /,'')
 // The unqualified Imperial Palace is on Kaitain. An Arrakis qualifier
 // or an explicit mention of Arrakeen points to the new city's court.
 if(/\bpalace\b/.test(q)&&/\b(arrakis|rakis|arrakeen|dune)\b/.test(q))return 'arrakis palace'
 if(/\bpalace\b/.test(q)&&/\bkaitain\b/.test(q))return 'imperial palace'
 if(/\b(arrakis|rakis|dune)\b/.test(q)){
  const district=q.match(/\b(shield wall|new arrakeen|arrakeen|imperial basin|fremen ruins|windtrap field|imperial keep)\b/)
  if(district)return district[0]
 }
 return q
}

export function searchedDistrict(text:string):DistrictId|undefined{
 const q=imperialQuery(text)
 if(/\b(ruins|windtraps?|wind trap)\b/.test(q))return 'ruins'
 if(/\b(new arrakeen|imperial basin|palace|imperial keep|arrakeen keep)\b/.test(q))return 'palace'
 if(/\b(arrakeen|shield wall)\b/.test(q))return 'shield'
}
