// The Arrakis chart brings architecture from different eras together in
// one navigable basin. Coordinates are metres on the local tangent plane.
export const districts=[
 {id:'shield',name:'Arrakeen · Shield Wall',label:'Shield Wall',x:0,description:'Spice rides the wind across the erg. Beyond the Shield Wall, even the rhythm of a footfall can bring a worm.'},
 {id:'palace',name:'New Arrakeen · Imperial Basin',label:'New Arrakeen',x:-6530,description:'A palace spreads its weight across the sky. Palms and reflecting pools mark a court that can afford to spend water in the open.'},
 {id:'ruins',name:'Fremen ruins · Windtrap field',label:'Fremen ruins',x:6530,description:'Sand has swallowed half the old windtraps. Through the gaps in the rock, the low sun reaches the buried courts.'}
] as const
export type District=typeof districts[number]
export type DistrictId=District['id']
export const districtFor=(id:unknown,choice:unknown):District=>
 (id==='arrakis'&&districts.find(d=>d.id===choice))||districts[0]
export const nearestDistrict=(id:unknown,x:number):District=>
 id!=='arrakis'||Math.abs(x)<=3265?districts[0]:x<0?districts[1]:districts[2]
export const padX=(id:unknown,x:number)=>x-nearestDistrict(id,x).x
