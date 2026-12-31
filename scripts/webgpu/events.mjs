import {eventSources,eventVertex} from '../../src/expedition/events/programs.js'

export function addEvents(add,source,literal,embedded){
 const events=file=>source('expedition/events/'+file)
 const environment=file=>source('expedition/environment/'+file)
 const backdrops=eventSources({
  screen:events('backdrop.frag'),observer:events('observer.frag'),
  celestial:environment('celestial.frag'),clouds:environment('nebula.frag'),
  plasma:events('solar.frag'),plasmaStage:events('plasma-stage.frag'),
  impact:events('impact.frag'),shower:events('meteors.frag'),
  tide:events('disruption.frag'),remnant:events('remnant.frag')
 })
 for(const [name,fragment] of Object.entries(backdrops))add('event-'+name,eventVertex,fragment)
 add('event-planet',literal('expedition/events/orrery','vertex'),events('planet.frag'))
 embedded('event-belt-map','expedition/environment/belt-map','',true)
}
