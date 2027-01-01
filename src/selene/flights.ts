// Both are flyable starts, accessible from the same itinerary as the
// existing journeys and from shareable ?journey= links.
export const sorties=[
 {id:'moonbase',place:'Moon',label:'Lunar approach',title:'Selene Terminal',image:'explore/moonbase.webp',
  description:'Ride the braking burn into a lunar crater and touch down on Pad 10B. Take control or explore on foot.',
  tags:'ad astra moon base spaceport lander landing descent pl-01'},
 {id:'viper',place:'Galactica',label:'Launch tube',title:'Viper Mark VIIb',image:'explore/viper.webp',
  description:'Launch from the starboard pod. Fly on inertia, then guide the fighter back to the carrier.',
  tags:'battlestar catapult pilot recovery fighter intercept bsg mark 7'}
] as const
export const sortieFor=(id:string)=>sorties.find(j=>j.id===id)
export function searchSorties(query:string){
 const terms=query.trim().toLowerCase().split(/\s+/)
 return sorties.filter(j=>{
  const haystack=Object.values(j).join(' ').toLowerCase()
  return terms.every(t=>haystack.includes(t))
 })
}
