import {icon as i,iconBtn as btn} from './icons'
import {glyph} from '../expedition/spacetime/layout'
import {Id} from '../sim/world'
import {orbitTools,plungeTools} from './horizon'
import {isGalaxyBody} from '../expedition/galaxy/ids'
import {galaxyThumbnail} from '../expedition/galaxy/portrait'
import './heighliner-entry.css'
import {imperialPortrait} from '../imperium/portraits'
export const thumb=(id:Id)=>isGalaxyBody(id)?galaxyThumbnail(id):import.meta.env.BASE_URL+'thumbs/'+imperialPortrait(id)+'.webp'
const segments=(n:number)=>'<span class="segments">'+('<i></i>'.repeat(n))+'</span>'
export function layout(){
 return `
  <div id="shading"></div>
  <div id="viewport" aria-label="Flight controls">
   <div id="map-panel" hidden></div>
   <div id="hud">
    <button id="habitat" class="glass" hidden data-action="expedition/crew">${i('HeartPulse',16)}<span></span>${i('ChevronRight',13)}</button>
    ${orbitTools()}${plungeTools()}
    <canvas id="pilot" hidden aria-hidden="true"></canvas>
    <button id="sight" data-action="route" aria-label="Open target navigation" hidden>
      <span class="corners"><b></b><b></b><b></b><b></b></span>
      <span class="tag"><span id="sight-name">Moon</span><small id="sight-dist"></small></span>
    </button>
    <div id="polar-spot" hidden aria-hidden="true"><span></span></div>
    <div id="weather-strip" class="glass" hidden>
      <div id="polar-tools" class="glass" hidden>
        <button id="polar-band" data-action="polar-band" title="Toggle false-color auroras">${i('Magnet',16)}<span></span></button>
        <button id="polar-side" data-action="polar-side" title="Switch magnetic hemisphere">${i('FlipVertical2',16)}<span></span></button>
        <button id="polar-pick" data-action="polar-pick" title="Cycle moon footprints">${i('Crosshair',15)}<span></span></button>
      </div>
      <button data-action="camera" id="weather-info" title="Weather camera">${i('Cloud',21)}
       <span><strong id="weather-name"></strong><small id="weather-mode">Daylight view</small></span>${i('ChevronDown',15)}
      </button>
      <button data-action="wind" id="wind" title="Cycle time-lapse speed" aria-label="Cycle cloud speed">${i('Wind',17)}<span id="weather-rate">3,600×</span></button>
      <button data-action="recenter" title="Recenter weather view" aria-label="Recenter weather view">${i('Scan',17)}</button>
      <button data-action="view/chase" aria-label="Leave weather view" title="Return to ship">${i('X',18)}</button>
    </div>
    <div id="nose" hidden><span></span></div>
    <aside id="data-expanded" class="glass" hidden></aside>
    <aside id="approach" class="glass" hidden></aside>
    <div class="pilot-stick" id="stick" aria-label="Drag to pitch and yaw"><i></i><b></b></div>
    <div id="rolls"><button data-hold="KeyQ" aria-label="Roll left">${i('RotateCcw',18)}</button><button data-hold="KeyE" aria-label="Roll right">${i('RotateCw',18)}</button></div>
    <div id="touch-thrust"><button data-hold="Space" aria-label="Hold for main engine">${i('ChevronsUp',25)}<small id="touch-power">Thrust</small></button></div>
    <button id="carrier-tools" class="glass" data-action="craft" hidden>${i('Rocket',16)}<span id="carrier-label">Flight pod</span>${i('ChevronRight',13)}</button>
    <button id="clock-link" class="glass" data-action="clocks" hidden>${i('Timer',16)}Compare clocks${i('ChevronRight',13)}</button>
    <div id="flight-program" hidden>
     <div class="guiding"><span class="a-icon">${i('Navigation',19)}</span><div><small id="program-info">Autopilot</small><span id="program-stage"></span></div>
     <button id="ice-look" data-action="ice-sky" title="Look up through the ice clouds" aria-label="View Mann’s frozen sky" hidden>${i('Cloud',16)}<span>Sky</span></button>
     <button id="entry-record" class="tool" data-action="record" title="Review entry data" aria-label="Review entry data" hidden>${i('Activity',18)}</button>
     <button id="practice-start" data-action="practice-resume" hidden>${i('Play',16)}Resume</button>
     <button id="stop-ap" class="tool" data-action="abort" title="Disengage autopilot" aria-label="Disengage autopilot">${i('X',17)}</button></div>
     <div class="guide-bar"><div></div></div>
    </div>
    <div id="controls">
     <section id="metrics">
      <button id="data-btn" data-action="telemetry" aria-label="Expand flight data">
       <div><small id="speed-label">Orbital speed</small><div class="big"><span id="speed">7.66</span> <em id="speed-unit">km/s</em></div></div>
       <div><small id="alt-label">Altitude</small><div class="big"><span id="alt">420.0</span> <em id="alt-unit">km</em></div></div>
       ${i('ChevronUp',15,'details-arrow')}
      </button>
      <div id="systems">
       <label class="bar-block" title="Drag to set the throttle">
        <small><em id="power-label">Throttle</em> <span id="power-text">0%</span></small>
        <span class="track" id="throttle-bar">${segments(26)}<span class="notch"></span><input id="throttle" type="range" min="0" max="100" step="1" value="0" aria-label="Engine throttle"></span>
       </label>
       <button class="bar-block" data-action="telemetry" title="Propellant and available delta-v">
        <small>Propellant <span id="fuel-text">100%</span></small>
        <span class="track" id="fuel-bar">${segments(26)}</span>
       </button>
      </div>
      <div class="hintline">
       <button data-hold="Space" data-key="Space"><kbd>Space</kbd> <span id="hold-power">Thrust</span></button>
       <button data-action="cut" data-key="KeyX"><kbd>X</kbd> Cut</button>
       <button data-action="help">${i('Keyboard',18)} Controls</button>
      </div>
     </section>
     <section id="instrument">
      <div class="instrument-row">
       <div class="ic-stack">
       ${btn('stabilize','Focus','Stabilize rotation (SAS)','gauge-btn',18)}
       ${btn('gear','ArrowDownToLine','Landing gear (G)','gauge-btn',18)}
       <button class="tool gauge-btn" id="pod-key" title="Flight pod" aria-label="Flight pod" data-action="craft" hidden>${i('Rocket',18)}</button>
       </div>
       <button class="nav-globe" data-action="attitude" aria-label="Attitude control"><canvas id="ball"></canvas></button>
       <div class="ic-stack">
       ${btn('camera','Camera','Change camera (C)','gauge-btn',18)}
       ${btn('shield','Shield','Thermal protection','gauge-btn',18)}
       <button class="tool gauge-btn" id="vehicle-key" title="Vehicle systems" aria-label="Vehicle systems" data-action="craft" hidden>${i('Plane',18)}</button>
       </div>
      </div>
      <button id="attitude" data-action="attitude"><span class="ringdot"></span><span id="attitude-mode">Prograde</span>${i('ChevronDown',14)}</button>
     </section>
     <section id="command">
      <button id="target" data-action="route">
       <img id="target-img" src="${thumb('moon')}" alt="">
       <div><small id="target-kind">Target</small><strong id="target-name">Moon</strong></div>
       ${i('ChevronDown',16)}
       <span id="distance"></span>
      </button>
      <div id="course-buttons">
       <button class="primary" data-action="route">${i('Navigation',17)}<span id="route-label">Autopilot</span></button>
       <button class="secondary" data-action="warp">${i('ChevronsRight',20)}<span id="jump-label">Jump</span></button>
      </div>
      <div class="flight-shortcuts">
       <div id="radio">
        <button id="talk" data-action="talk" aria-pressed="false" aria-label="Start voice mode" title="Start voice mode (V)">
         ${i('Mic',18)}<span id="talk-text">Voice mode</span>
         <span class="waves">${[3,5,11,8,5,13,22,10,6,13,15,7,10,4,8,6,11,5,3].map((w,n)=>'<i style="height:'+w+'px;--n:'+n+'"></i>').join('')}</span>
        </button>
        <button id="type" data-action="computer" title="Type a command (Enter)" aria-label="Flight computer">${i('MessageSquare',17)}</button>
       </div>
       <button id="hxRoutes" data-action="heighliner" type="button" aria-label="Heighliner routes" aria-haspopup="dialog" aria-keyshortcuts="," title="Heighliner routes (comma)">
        ${i('Orbit',17)}<span class="heighliner-label">Heighliners</span><span class="heighliner-label-short">Gates</span>
       </button>
      </div>
     </section>
    </div>
   </div>
   <header id="top">
    <div class="brand-set">
     <button id="nav-stop" class="voice-exit" data-action="talk" aria-pressed="false" aria-label="Stop voice mode">${i('Mic',15)} Stop<span> voice</span></button>
     <button id="home" data-action="scenario" aria-label="Select starting orbit"><img src="${import.meta.env.BASE_URL}mark.svg" alt=""><b>Perilune</b></button>
     <span class="rule"></span>
     <button id="location" data-action="roam" title="Free roam and nearby destinations (Home)">
      <span class="dot"></span><span><span class="roam-link">Free roam</span><span id="location-name">Earth orbit</span></span> ${i('ChevronDown',15)}
     </button>
    </div>
    <nav id="view-switch" aria-label="View">
     <button class="chosen" data-action="flight" aria-label="Flight">${i('Scan',17)}<span>Flight</span></button>
     <button data-action="map" aria-label="Map">${i('Orbit',18)}<span>Map</span></button>
     <button data-action="atlas" aria-label="Star atlas" title="Star atlas">${i('Telescope',18)}<span>Atlas</span></button>
     <button data-action="beyond" aria-label="Intergalactic atlas" title="Intergalactic atlas (Backquote)">${i('Waypoints',18)}<span>Beyond</span></button>
     <button data-action="spacetime" aria-label="Spacetime" title="Spacetime journeys (Backslash)">${glyph(19)}<span>Spacetime</span></button>
     <button data-action="expedition" aria-label="Expedition" title="Expedition (1)">${i('Compass',18)}<span>Expedition</span></button>
    </nav>
    <div class="top-tools">
     <div class="clock">
      <button id="pause" data-action="pause" aria-label="Pause" title="Pause (P)">${i('Pause',16)}</button>
      <button id="tempo" data-action="time" title="Simulation speed"><span id="rate">1×</span>${i('ChevronDown',13)}</button>
     </div>
     <span class="rule"></span>
     ${btn('hangar','Rocket','Vehicle hangar (0)','no-narrow hangar-key',19)}
     ${btn('sound','Volume2','Toggle sound','no-narrow',19)}
     ${btn('settings','Settings','Settings', '',19)}
     ${btn('full','Maximize','Fullscreen (F)','no-narrow',18)}
    </div>
   </header>
   <div id="met"><span>MET</span><time id="elapsed">00:00:00</time></div>
   <button id="voice-stop" class="voice-exit" hidden data-action="talk" aria-label="Stop voice mode">${i('Mic',15)} Stop voice ${i('X',14)}</button>
   <div id="toast" role="status" hidden></div>
   <div id="captions" aria-live="polite" hidden></div>
   <div id="scrim" hidden></div>
   <section id="panel" class="glass" role="dialog" aria-modal="true" aria-label="Instruments" hidden></section>
   <button id="restore" data-action="hud" title="Show instruments (H)" aria-label="Show instruments">${i('Eye',20)}</button>
  </div>
 `
}
