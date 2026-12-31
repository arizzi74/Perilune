// Teaching model of transmission through a thin, isothermal annulus in front of a
// uniform star. Opacity templates are deliberately broad and unitless. No claim
// of line-by-line chemistry, real observations or a telescope sensitivity model.
import {clamp} from '../../sim/math'
import {detailStream} from '../galaxy/spatial'

export const bands=[
 {key:'water',name:'Water',symbol:'H₂O',tone:'#80dffe',center:1.40,edge:[1.28,1.58],info:'Water vapor can come from the evaporation of oceans, ice or hydrated rocks. It does not settle the question of liquid water at ground level.'},
 {key:'oxygen',name:'Oxygen',symbol:'O₂',tone:'#c7b3ff',center:.76,edge:[.70,.82],info:'Starlight can break apart carbon dioxide or water. Losing hydrogen can leave an oxygen-rich atmosphere on a dry world.'},
 {key:'methane',name:'Methane',symbol:'CH₄',tone:'#82efbc',center:3.32,edge:[3.10,3.62],info:'Microbes produce methane on Earth. Reactions between water and rock can make the same gas. Cold giant planets can retain it in abundance.'},
 {key:'carbon',name:'Carbon dioxide',symbol:'CO₂',tone:'#ffc573',center:4.28,edge:[4.06,4.52],info:'Carbon dioxide absorbs infrared radiation. The strength of a band alone cannot tell you the surface pressure, temperature or cloud altitude.'},
 {key:'monoxide',name:'Carbon monoxide',symbol:'CO',tone:'#ff9f91',center:4.70,edge:[4.54,4.98],info:'Carbon monoxide together with oxygen can point to the breakdown of CO₂ by ultraviolet light. That process needs no biology.'}
] as const
export type Species=typeof bands[number]['key']
export type Mix=Record<Species,number>
export type Target={
 id:string,name:string,label:string,host:string,temp:number,gravity:number,molar:number,
 radius:number,starRadius:number,starTemp:number,companion?:{radius:number,temperature:number},
 cloud:number,mix:Mix
}
export type Channel={x:number,baseline:number,model:number,observed:number,sigma:number}
export const stacks=[1,4,16,64] as const
export const channelCount=231
export const indexAt=(micron:number)=>clamp(Math.round((micron-.6)*50),0,channelCount-1)
export function idSeed(id:string){
 let n=1
 for(const c of id)n=(n*127+c.charCodeAt(0))%100_000_000_000
 return n
}
// Strengths at the reference level are optical depth multipliers. Individual
// molecular bands are smoothed to a 20 nm channel grid.
function absorption(x:number,gas:Mix){
 function g(center:number,sigma:number){return Math.exp(-.5*((x-center)/sigma)**2)}
 return .045*(x/.8)**-4+
 gas.water*(.07*g(.94,.025)+.12*g(1.14,.026)+g(1.4,.046)+1.55*g(1.9,.088)+6.8*g(2.72,.126)+1.3*g(5.25,.148))+
 gas.oxygen*(g(.76,.011)+.08*g(1.26,.014))+
 gas.methane*(.04*g(1.66,.038)+.09*g(2.3,.047)+g(3.32,.068))+
 gas.carbon*(.002*g(2.02,.024)+.021*g(2.77,.062)+g(4.28,.060))+
 gas.monoxide*(.045*g(2.34,.028)+g(4.7,.053))
}
export function primaryLight(t:Target,x:number){
 const b=t.companion
 if(!b)return 1
 // Ratio of blackbody spectral radiances at a common wavelength.
 const ratio=Math.expm1(14387.77/(t.starTemp*x))/Math.expm1(14387.77/(b.temperature*x))
 return 1/(1+(b.radius/t.starRadius)**2*ratio)
}
export function scaleHeight(t:Target){
 // M in g/mol, H in metres. A vacuum has no absorbing limb.
 return t.molar>0?8314.462618*t.temp/(t.gravity*t.molar):0
}
export function spectrum(t:Target,count:number,clear=false):Channel[]{
 const n=stacks.find(k=>k===count)??1
 const rng=detailStream(idSeed(t.id),754)
 const H=scaleHeight(t)
 const depth=(r:number)=>1e6*Math.min(1,(r/t.starRadius)**2)
 const bare=depth(t.radius)
 const values:Channel[]=[]
 for(let j=0;j<channelCount;j++){
  const x=(30+j)/50,light=primaryLight(t,x)
  // A grey cloud deck limits the lowest altitude probed. Bound the annulus
  // where thin-atmosphere and constant gravity assumptions become unreliable.
  const height=Math.min(.1*t.radius,H*Math.max(clear?0:t.cloud,Math.log1p(absorption(x,t.mix))))
  const model=light*(depth(t.radius+height)-bare)
  const one=.46*(1+.11*(x-1.6)**2)
  values.push({x,baseline:bare*light,model,observed:model,sigma:one/Math.sqrt(n)})
 }
 // A 4-transit result retains the same first spectrum as a 1-transit result.
 // Replotting a visit or switching the cloud model never rerolls the noise.
 for(let k=0;k<n;k++)for(const p of values){
  const z=Math.sqrt(-2*Math.log1p(-rng()))*Math.cos(2*Math.PI*rng())
  p.observed+=z*p.sigma/Math.sqrt(n)
 }
 return values
}
export function identify(values:Channel[]){
 return bands.map(b=>{
  const sample=(x:number)=>values[indexAt(x)],line=sample(b.center),a=sample(b.edge[0]),b2=sample(b.edge[1])
  const w=(line.x-a.x)/(b2.x-a.x)
  const contrast=line.observed-((1-w)*a.observed+w*b2.observed)
  const uncertainty=Math.hypot(line.sigma,(1-w)*a.sigma,w*b2.sigma)
  const z=contrast/uncertainty
  return {...b,contrast,uncertainty,z,flag:z>=4}
 })
}
export function interpret(t:Target,readings:ReturnType<typeof identify>){
 const has=(v:Species)=>readings.some(b=>b.key===v&&b.flag)
 if(t.radius>=t.starRadius)return 'The planet hides the entire stellar disk at mid-transit. No annular spectrum can be recovered in this geometry.'
 if(t.molar===0)return 'The simulation assigns no significant atmosphere here. A flat trace can also result from high clouds or inadequate precision.'
 if(has('oxygen')&&has('monoxide'))return 'Oxygen with carbon monoxide can arise from UV splitting of CO₂. Check stellar activity and water loss before interpreting oxygen.'
 if(has('oxygen')&&has('methane'))return 'Possible biosignature to investigate. Oxygen and methane react, so their coexistence invites a search for replenishment. Test chemical and geological sources before proposing life.'
 if(has('oxygen'))return 'The oxygen band is a lead. Water loss or the breakdown of CO₂ could also explain it. Check carbon monoxide and methane.'
 if(has('methane'))return 'Methane has geological and atmospheric sources. The selected bands give no reliable evidence of biological activity.'
 if(has('water'))return 'The water band is consistent with vapor in the modeled atmosphere. More evidence is needed to infer oceans or habitability.'
 if(has('carbon')||has('monoxide'))return 'A carbon-bearing gas is plausible. This scan does not constrain conditions at the surface.'
 return 'No strong match in these five bands. Stack more visits, then compare with a model without clouds. Clouds can hide real features.'
}
