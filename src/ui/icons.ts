import {
 Share2,Shuffle,Activity,ArrowDown,ArrowDownToLine,ArrowLeft,ArrowRight,ArrowUp,ArrowUpFromLine,ArrowUpRight,AudioLines,BookOpen,Camera,Check,
 ChevronDown,ChevronLeft,ChevronRight,ChevronUp,ChevronsRight,ChevronsUp,Crosshair,Earth,Eye,EyeOff,Flame,Globe,Info,
 Keyboard,Layers,Map,Moon,Maximize,MessageSquare,Mic,Minimize,Minus,Move,Navigation,Orbit,Pause,
 Plane,Play,Plus,Power,Radar,Radio,Radius,RotateCcw,RotateCw,Route,Satellite,Scan,
 Send,Settings,Shield,Sun,Target,Telescope,Timer,Volume2,VolumeX,Wind,X,AudioWaveform,
 FlipVertical2,Rocket,Focus,Cloud,BookText,Search,Compass,Music2,LogOut,Footprints,HeartPulse,NotebookPen,SlidersHorizontal,Clapperboard,Waypoints,Download,MicOff,ChartNoAxesCombined,Magnet,SatelliteDish,Gamepad2,Headset,ShipWheel,Video,Images,Aperture,Film,Flag,Trash2,ArrowDownLeft,MapPin,PlayCircle,TriangleAlert,Sparkles,FlaskConical,Wrench,LifeBuoy
} from 'lucide'
const icons={
 Share2,Shuffle,Activity,ArrowDown,ArrowDownToLine,ArrowLeft,ArrowRight,ArrowUp,ArrowUpFromLine,ArrowUpRight,AudioLines,BookOpen,Camera,Check,
 ChevronDown,ChevronLeft,ChevronRight,ChevronUp,ChevronsRight,ChevronsUp,Crosshair,Earth,Eye,EyeOff,Flame,Globe,Info,
 Keyboard,Layers,Map,Moon,Maximize,MessageSquare,Mic,Minimize,Minus,Move,Navigation,Orbit,Pause,
 Plane,Play,Plus,Power,Radar,Radio,Radius,RotateCcw,RotateCw,Route,Satellite,Scan,
 Send,Settings,Shield,Sun,Target,Telescope,Timer,Volume2,VolumeX,Wind,X,AudioWaveform,
 FlipVertical2,Rocket,Focus,Cloud,BookText,Search,Compass,Music2,LogOut,Footprints,HeartPulse,NotebookPen,SlidersHorizontal,Clapperboard,Waypoints,Download,MicOff,ChartNoAxesCombined,Magnet,SatelliteDish,Gamepad2,Headset,ShipWheel,Video,Images,Aperture,Film,Flag,Trash2,ArrowDownLeft,MapPin,PlayCircle,TriangleAlert,Sparkles,FlaskConical,Wrench,LifeBuoy
}
export type Icon=keyof typeof icons
export function icon(name:Icon,size=19,cls=''){
 const stuff=icons[name].map(([tag,attr])=>'<'+tag+' '+Object.entries(attr).map(([k,v])=>k+'="'+v+'"').join(' ')+' />').join('')
 return '<svg class="icon '+cls+'" width="'+size+'" height="'+size+'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+stuff+'</svg>'
}
export function esc(s:string){return s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;')}
export function iconBtn(action:string,name:Icon,title:string,cls='',size=19){
 return '<button class="tool '+cls+'" type="button" title="'+title+'" data-action="'+action+'" aria-label="'+title+'">'+icon(name,size)+'</button>'
}
export const $=<T extends HTMLElement=HTMLElement>(s:string)=>document.querySelector<T>(s)!
export const fmt=(n:number,d=0)=>n.toLocaleString('en-US',{minimumFractionDigits:d,maximumFractionDigits:d})
export function elapsed(sec:number,days=true){
 const d=Math.floor(sec/86400),nums=[Math.floor(sec/3600)%(days?24:1e6),Math.floor(sec/60)%60,Math.floor(sec)%60]
 return (d&&days?d+'d ':'')+nums.map(v=>(''+v).padStart(2,'0')).join(':')
}
export function greatDistance(m:number):[string,string]{
 const ly=m/9.4607304725808e15
 const n=Math.abs(ly)
 const scale=n>=1e9?1e9:n>=1e6?1e6:n>=1e3?1e3:1
 return [fmt(ly/scale,n<1?3:2),scale===1e9?'Gly':scale===1e6?'Mly':scale===1e3?'kly':'ly']
}
export function dist(m:number){
 if(Math.abs(m)>=9.46e14)return greatDistance(m).join(' ')
 if(Math.abs(m)>1.495978707e13)return fmt(m/149597870700,1)+' AU'
 if(Math.abs(m)<1e3)return fmt(m,m<100?1:0)+' m'
 if(Math.abs(m)>1e10)return fmt(m/149597870700,3)+' AU'
 return fmt(m/1e3,m<1e5?1:0)+' km'
}
