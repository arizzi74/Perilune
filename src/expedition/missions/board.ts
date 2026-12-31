import {button,group} from '../cards'
import {icon as i,esc,elapsed} from '../../ui/icons'
import {plans,planFor,type Plan} from './plans'
import {badge,photo} from './insignia'
import {type Tracker} from './tracker'
import type {Flight} from '../../sim/flight'
import './missions.css'
const mission=(p:Plan)=>' data-ex="mission/'+p.id+'"'
const artwork=(p:Plan)=>'style="--image:url('+photo(p)+');--accent:'+p.tint+'"'
const plate=(p:Plan)=>'<img loading="lazy" decoding="async" src="'+photo(p)+'" alt="">'
export function signpost(m:Tracker){
 const r=m.run,t=m.target
 const title=t?r!.plan.title+'  ·  '+t.title:r?r.plan.title+(r.status==='failed'?'  ·  Review':'  ·  Complete'):'Guided missions'
 const status=t?'Next objective':r?'Mission report':m.records.length?m.records.length+' of '+plans.length+' complete':plans.length+' flight plans'
 return '<button class="ms-sign" data-ex="mission/'+(r?.plan.id??'')+'">'+
 (r?badge(r.plan):i('Waypoints',24))+'<span><small>'+esc(status)+'</small><b>'+esc(title)+'</b></span>'+
 '<em>'+(t?'Checklist':r?'Flight record':'Choose a flight')+'</em>'+i('ArrowUpRight',18)+'</button>'
}
function listing(m:Tracker){
 const main=m.run?.plan
 return '<div class="ms-top">'+button('tab/home','Explore','ArrowLeft')+'<small>'+m.records.length+' / '+plans.length+' complete</small></div>'+
 '<div class="ex-title"><h2>Guided missions</h2><p>Choose a flight and preview the objectives. Each mission starts a new flight. Checkpoints in your journal keep your progress.</p></div>'+
 (main?signpost(m):'')+
 '<section class="ms-catalog">'+plans.map(p=>{
  const done=m.has(p.id)
  return '<button '+mission(p)+artwork(p)+'>'+plate(p)+'<div>'+badge(p)+'<span><small>'+p.number+' &nbsp; / &nbsp; '+p.level+'</small>'+
   '<strong>'+esc(p.title)+'</strong><em>'+esc(p.vehicle)+'</em></span>'+(done?i('Check',20,'ms-complete'):i('ArrowUpRight',18))+'</div></button>'
 }).join('')+'</section>'
}
function goal(m:Tracker,f:Flight){
 const t=m.target
 if(!t)return ''
 const monitor=!t.action||f.jump||f.ap&&(['return','transfer','land','launch','imperium-land','liner/guide'].includes(t.action)||t.action.startsWith('gate-target/'))||f.s.sortie?.transfer||
  t.action==='port/land'&&f.port?.auto||t.action==='port/vernii'&&f.port?.lift?.moving
 return '<section class="ms-goal"><small>Now  /  '+(m.run!.data.stamps.length+1)+' of '+m.run!.plan.steps.length+'</small>'+
  '<h3>'+esc(t.title)+'</h3><p>'+esc(t.help)+'</p><div class="ex-actions">'+
  button(monitor?'close':'next-objective',monitor?(f.paused?'Back to controls':t.label&&!t.action?t.label:'Watch flight'):t.label||'Continue','ArrowUpRight',true)+
  (monitor?'':button('close','Back to flight','X'))+'</div></section>'
}
export function board(m:Tracker,f:Flight,focus?:string){
 const p=planFor(focus)
 if(!p)return listing(m)
 const r=m.run?.plan===p?m.run:undefined
 const active=r?.status==='flying',failed=r?.status==='failed',saved=m.records.find(item=>item.id===p.id)
 const marks=r?.data.stamps??saved?.stamps
 const done=r?.status==='complete'||(!r&&!!saved)
 const label=active?'Mission in progress':failed?'Flight interrupted':done?'Mission complete':'Mission brief'
 const stats=done&&marks?.length?'Completed in '+elapsed(marks[marks.length-1].time)+(m.durable?' of flight time.':' of flight time. Saved for this session only.'):''
 let actions=''
 if(active)actions=goal(m,f)
 else{
  const fallback=failed?r?.reason+' Choose a fresh flight to try again.':stats||p.brief
  actions='<section class="ms-goal"><small>'+p.level+'  /  '+esc(p.vehicle)+'</small><h3>'+label+'</h3><p>'+esc(fallback)+'</p>'+
   '<div class="ex-actions">'+(saved?button('log-card/'+p.id,'Download flight card','Download',true):'')+
   button('begin/'+p.id,done||failed?'Fly again':'Start new flight','Rocket',!saved)+'</div></section>'
 }
 return '<div class="ms-top">'+button('mission','All missions','ArrowLeft')+'<small>Flight plan  /  '+p.number+'</small></div>'+
 '<div class="ms-brief" '+artwork(p)+'><section><header>'+badge(p)+'<div><small>'+esc(p.vehicle)+'</small><h2>'+esc(p.title)+'</h2></div></header>'+
   '<div class="ms-plate">'+plate(p)+'</div>'+
 (active||failed||done?'<p>'+esc(p.brief)+'</p>':'')+'</section><div>'+actions+
 (active?'<p class="ms-info">Press 1 or open Expedition for the current objective. The flight pauses while you read.</p>'+
    '<div class="ex-actions">'+button('tab/journal','Journal','BookOpen')+button('stand-down','End mission','X')+'</div>':
    '<p class="ms-info">A new mission replaces the current flight. Your journal, checkpoints and completed records stay on this device.'+
    (p.port?' Save a checkpoint after touchdown.':'')+' Open Expedition to see your next objective.</p>'+
    '<div class="ex-actions">'+(r?button('dismiss','Continue free flight','ArrowRight'):'')+
    (saved?button('discard/'+p.id,'Delete record','X'):'')+'</div>')+'</div></div>'+
 group('Objectives',marks?marks.length+' / '+p.steps.length:p.steps.length+' steps')+
 '<div class="ms-steps">'+p.steps.map((t,j)=>{
  const mark=marks?.[j],now=active&&j===marks?.length
  return '<div class="'+(mark?'ms-done':now?'ms-here':'')+'"><b>'+(mark?i('Check',17):String(j+1).padStart(2,'0'))+'</b><span><strong>'+esc(t.title)+'</strong>'+
   '<em>'+esc(mark?elapsed(mark.time)+'  ·  '+mark.reading:t.help)+'</em></span></div>'
 }).join('')+'</div>'
}
