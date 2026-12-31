import type {Selection} from './chart'
import {GalaxyFilter,matchWorld,starMatches,surveyExamples,systemAt} from './model'
import {stream,SYSTEM_COUNT} from './spatial'
import {DiscoveryLog} from './log'

export const firstSurvey=surveyExamples[0]
// The first few routes are reproducible flight examples. Shuffle then
// resolves addresses all over the disk instead of choosing a static card.
export function survey(filter:GalaxyFilter,log:DiscoveryLog,page=0):Selection[]{
 if(filter==='saved'||filter==='visited')return log.list(filter)
 const rng=stream(500+page,38),points:Selection[]=[]
 for(let i=0;i<9000&&points.length<30;i++){
  const n=page===0&&i<surveyExamples.length?surveyExamples[i]:1+Math.floor(rng()*SYSTEM_COUNT)
  if(!starMatches(n,filter))continue
  const system=systemAt(n),body=matchWorld(system,filter)
  if(body)points.push({system,body})
 }
 return points
}
