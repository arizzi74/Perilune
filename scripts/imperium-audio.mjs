// Run node scripts/imperium-audio.mjs from the repository after npm ci.
// Deterministic sound effects for imperium-film.mjs. Only the flight model,
// local frame records (if available) and FFmpeg's loudness meter are used.
// The renderer can run on a headless CPU before any frames are captured.
import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'
import {existsSync,mkdirSync,readFileSync,writeFileSync} from 'node:fs'
import {register} from 'tsx/esm/api'

const stop=register()
const {smooth,clamp,mix,seeded,TAU}=await import('../src/sim/math.ts')
const {kiteMotion,kiteStroke}=await import('../src/sim/imperial-hulls.ts')
const {Flight}=await import('../src/sim/flight.ts')
const {stagePort}=await import('../src/imperium/approach.ts')
const {worldOf}=await import('../src/imperium/orbits.ts')
const {flashAt}=await import('../src/view/imperial-light.ts')
stop()

const dir='checks/dune/vistas/film',output=dir+'/imperium-fx.wav'
const rate=48000,fps=24,seconds=32,samples=rate*seconds
const random=seeded(88),{sin,cos,exp,sqrt}=Math
const between=(lo,hi)=>mix(lo,hi,random())
const left=new Float32Array(samples),right=new Float32Array(samples)
const bell=(t,at,width)=>exp(-(((t-at)/width)**2))
const windowed=(t,inAt,outAt,fade=.14)=>smooth(t,inAt-fade,inAt+fade)*smooth(t,outAt+fade,outAt-fade)

// Follow the two physical clocks that drive sound-critical movements.
// Wing motion uses the elapsed animation clock, while weather and shell
// bursts follow the planet's local epoch. One film frame spans 2,000 samples.
function events(){
 const f=new Flight('caladan','lighter')
 assert.ok(f.chooseLiner('caladan','arrakis','approach')&&f.guideLiner())
 const advance=dt=>{for(;dt>1e-8;dt-=.25)f.advance(Math.min(dt,.25))}
 const record=i=>{
  const file=dir+'/'+String(i).padStart(4,'0')+'.json'
  if(!existsSync(file))return
  const p=JSON.parse(readFileSync(file,'utf8'))
  assert.ok(p.native&&p.index===i&&p.ship===f.s.vehicle,'Unexpected film frame '+i)
  return p
 }
 advance(7.72)
 let crossing,exit
 for(let i=0;i<120;i++){
  const z=f.liners.pilot.p.z
  const p=record(i)
  if(p)assert.ok(Math.abs(p.position[2]-z)<1,'Heighliner timing changed')
  advance(10.6/120)
  const next=f.liners.pilot.p.z
  const time=limit=>(i+(z-limit)/(z-next))/fps
  if(z>0&&next<=0)crossing=time(0)
  if(z> -12000&&next<= -12000)exit=time(-12000)
 }
 // Use the recorded altitude and pad contact from a finished capture.
 // An incomplete take must never mix two sets of approach dynamics.
 assert.ok(stagePort(f,'arrakis','ornithopter','sunset'))
 f.port.guide()
 advance(37.4)
 // The film was captured during a guidance revision. Preserve its
 // entry pose offline, using metres at frame 672 and the measured
 // vertical rate from the opening frames in simulation seconds.
 f.port.p.y=20.864284
 f.port.u.y=-10.061
 f.d.height=f.port.p.y-f.s.spec.gearHeight
 const motion=[]
 const captured=!!record(767)
 let seat
 for(let i=672;i<768;i++){
  const p=captured?record(i):undefined
  if(captured)assert.ok(p?.primary==='arrakis'&&Math.abs(f.time-p.simTime)<.001,'Missing sunset frame '+i)
  const onGround=p?.landed??f.s.onGround
  if(onGround)seat??=i/fps
  motion.push(p?kiteMotion({
   d:{...f.d,height:p.position[1]-f.s.spec.gearHeight},
   s:{gear:1,burn:f.s.burn,onGround}
  }):kiteMotion(f))
  advance(6.7/96)
 }
 const curve=field=>t=>{
  const frame=clamp((t-28)*fps,0,motion.length-1)
  const i=Math.floor(frame)
  return mix(motion[i][field],(motion[i+1]??motion[i])[field],frame-i)
 }
 const salusa=worldOf('salusa')
 let peak=0,flash
 for(let i=0;i<96;i++){
  const v=flashAt(salusa,24.9+i*4.65/96)
  if(v>peak){peak=v;flash=19+i/fps}
 }
 assert.ok(crossing>2&&crossing<2.1&&exit>4&&exit<4.3)
 assert.ok(peak>.7&&seat>30.8&&seat<31.8)
 return {crossing,exit,flash,seat,captured,fold:curve('fold'),amplitude:curve('amplitude')}
}
const {crossing,exit,flash,seat,captured,fold,amplitude}=events()

// A two-integrator bandpass excited with pressure noise. Normalising its
// white-noise gain lets a sweep change colour without changing loudness.
// Interpolate the controls at 1.5 kHz and solve the filter at audio rate.
// Q=0 instead turns the excitation into an unsteady rotor or ringing panel.
function voice(start,end,hz,q,gain,pan=0){
 const a=Math.max(0,Math.round(start*rate)),b=Math.min(samples,Math.round(end*rate))
 const value=(p,t)=>typeof p==='function'?p(t):p
 const k=q?1/q:0
 let g=0,l=0,r=0,s1=0,s2=0,phase=random()*TAU
 let i=a
 while(i<b){
  const n=Math.min(32,b-i),t=(i+n)/rate
  const f=value(hz,t),u=Math.tan(Math.PI*f/rate)
  const target=q?u:TAU*f/rate
  const level=value(gain,t)*clamp((b-i-n)/96)*(q?sqrt(3*(1+k*u+u*u)/(k*u)):Math.SQRT2)
  const side=clamp(value(pan,t),-.98,.98)
  const dg=i===a?0:(target-g)/n,dl=(level*sqrt(1-side)-l)/n,dr=(level*sqrt(1+side)-r)/n
  if(i===a)g=target
  for(let j=0;j<n;j++,i++){
   g+=dg
   l+=dl;r+=dr
   let v
   if(q){
    const bp=(s1+g*(random()*2-1-s2))/(1+g*(g+k)),lp=s2+g*bp
    s1=2*bp-s1;s2=2*lp-s2
    v=bp*k
   }else v=sin(phase+=g)
   left[i]+=v*l;right[i]+=v*r
  }
 }
}

// Asymmetric pressure envelopes for impacts. A second, differently
// filtered decay around a strike is the response of the surrounding hull.
function hit(at,hz,q,level,decay,pan=0,attack=.003,fall=0){
 const end=at+attack+decay*7
 const freq=fall?t=>hz*(1+fall*exp(-(t-at)/(decay*.5))):hz
 voice(at,end,freq,q,t=>level*smooth(t,at,at+attack)*exp(-Math.max(0,t-at-attack)/decay),pan)
}
function flecks(a,b,count,level,frequency,side=0){
 for(let i=0;i<count;i++){
  const t=between(a,b),p=clamp(between(-.85,.85)+side,-.93,.93)
  hit(t,frequency*between(.6,1.52),between(1.3,4),level*(.11+.89*random()**3),between(.001,.007),p,.0006)
 }
}
function air(a,b,base,gain,colour=1){
 for(const d of [-1,1]){
  const gust=t=>.74+.13*sin(3.21*t+d)+.09*sin(8.42*t+d*.54)+.06*cos(13.71*t)
  voice(a-.17,b+.17,t=>base*(.4+gust(t)),.91,t=>gain(t)*gust(t)*.67,.81*d)
  voice(a-.17,b+.17,t=>base*4.2*(.49+gust(t)),.72,t=>gain(t)*gust(t)**2*.18*colour,.74*d)
 }
}

// Interior machinery on the Spice lighter. A suspended deck vibrates
// more slowly than the pumps attached to either side of the hull.
function lighter(a,b,drive,side){
 const power=t=>windowed(t,a,b,.16)*drive(t)
 const rpm=t=>46+9*power(t)+1.2*sin(3.81*t)+.47*sin(11*t)
 voice(a-.16,b+.16,rpm,0,t=>power(t)*.216)
 voice(a-.16,b+.16,t=>rpm(t)*1.84,1.4,t=>power(t)*.38,t=>side(t)*.4)
 voice(a-.16,b+.16,t=>163+63*power(t),2.1,t=>power(t)*(.29+.041*sin(t*16.31)),side)
 for(const d of [-1,1]){
  const pulse=t=>.68+.13*sin(18.9*t+d)+.17*cos(7.8*t+d)
  voice(a-.16,b+.16,t=>370+168*pulse(t),1.24,t=>power(t)*pulse(t)*.21,d*.62)
 }
}
lighter(0,5,t=>.42+.26*bell(t,1.52,.62)+.35*bell(t,3.31,.86),()=>0)
lighter(10,23,t=>.72+.12*sin(1.49*t)+.35*bell(t,17.42,.85)+.15*windowed(t,19,23),
 t=>.21*windowed(t,10,15)-.22*windowed(t,15,23))

// 00:00. Inside the liner, only vibration transmitted into the craft.
// The narrow band builds against the seam, drops out for an instant,
// then excites the cabin shell at the actual crossing of the gate plane.
const bore=t=>smooth(t,exit+.46,exit-.21)*(.74+.26*smooth(t,.23,1.86))*(1-.82*bell(t,crossing-.05,.071))
const pull=t=>smooth(t,.08,crossing-.09)*smooth(t,crossing,crossing-.064)
voice(0,5,t=>87+78*pull(t),1.8,t=>(.2+.34*pull(t))*bore(t))
for(const d of [-1,1]){
 voice(0,5,t=>245+723*pull(t)**2+15*d,3.8,t=>bore(t)*(.072+.12*pull(t)),d*.69)
 for(const z of [.32,.96,1.48,2.54,3.02,3.62,exit]){
  const at=z+.025*d,gap=z>3.9?.25:.14
  voice(at-.36,at+.41,t=>504+451*smooth(t,at+gap,at-gap),1.88,
   t=>.119*bell(t,at,gap*.71),d*.68)
 }
}
hit(crossing,630,1.6,.68,.054,.03,.012,.51)
hit(crossing+.018,58,1.7,.78,.28,0,.026,1.23)
hit(crossing+.014,45,0,.55,.213,0,.029,.87)
hit(crossing+.079,218,3.4,.32,.16,-.29,.018)
hit(crossing+.22,341,1.2,.23,.26,.56,.05)
hit(exit,118,2.1,.35,.193,.19,.072,.85)

// 00:05 and 00:28. Four pairs of spars rotate 1.26 radians apart.
// Follow the filmed crank on the downstroke and the quieter return,
// with the same amplitude loss as the vanes fold toward the tail.
function kite(a,b,enter,speed){
 const final=a===28
 const weight=t=>windowed(t,a,b,.1)
 const phase=t=>kiteStroke*(enter+speed*(t-a))
 const motion=t=>weight(t)*(final?amplitude(t):1)
 const power=t=>weight(t)*(final?.92*smooth(t,seat+.16,seat-.08):1)
 const stroke=t=>Math.max(0,-cos(phase(t)))**2
 const motor=t=>74+17*power(t)+10*stroke(t)*motion(t)+2.4*sin(11*t)
 voice(a-.1,b+.1,motor,0,t=>power(t)*.18)
 voice(a-.1,b+.1,t=>motor(t)*1.47,1.12,t=>power(t)*.27+motion(t)*stroke(t)*.46)
 voice(a-.1,b+.1,t=>605+208*stroke(t),2.1,t=>motion(t)*(.15+.18*stroke(t)),t=>.21*cos(phase(t)))
 for(const d of [-1,1]){
  const wash=t=>{
   const p=phase(t)+.076*d
   return .18+.66*Math.max(0,-cos(p))**4+.37*Math.max(0,cos(p+1.26))**4
  }
  voice(a-.1,b+.1,t=>913-431*sin(phase(t)),1.28,t=>motion(t)*wash(t)*.42,d*.79)
  voice(a-.1,b+.1,t=>2100+1065*wash(t),1.48,t=>motion(t)*wash(t)*.097,d*.68)
 }
 for(let i=0;i<4;i++){
  const crank=phase(a)+i*1.26
  const next=(Math.PI-crank)%TAU
  for(let t=a+(next+TAU)/(kiteStroke*speed);t<b;t+=TAU/(kiteStroke*speed)){
   const energy=motion(t)*between(.83,1.19)/(i+1)
   if(energy<.015)continue
   hit(t,211+37*i,2.4,.45*energy,.031,.13,.004,1.63)
   hit(t+.013,1439-96*i,4,.196*energy,.016,i%2?-.48:.43,.002)
  }
 }
}
kite(5,10,22.65,6.25/5)
const sand=t=>windowed(t,5,10)*(.213+.38*bell(t,6.32,.34)+.29*bell(t,8.8,.59))
air(5,10,479,sand,1.43)
flecks(5.1,9.95,186,.14,3480)
flecks(6.11,6.55,121,.19,2910,-.17)
flecks(8.17,8.96,136,.17,4240,.28)

// 00:10. Broad, slowly breaking surf beneath the right-hand lighter.
// Wider, finer droplets roll over the cabin after each pressure swell.
const sea=t=>windowed(t,10,15)
air(10,15,227,t=>sea(t)*(.29+.085*cos(2.81*t)))
for(const [at,side] of [[10.53,-.42],[12.38,.26],[13.93,-.21]]){
 const foam=t=>bell(t,at,t<at?.31:.64)*sea(t)
 voice(at-.69,at+1.3,146,.92,t=>.27*foam(t),side)
 voice(at-.69,at+1.3,t=>698+637*foam(t),.67,t=>.25*foam(t),side)
 voice(at-.24,at+1.07,3450,.87,t=>.083*foam(t-.21),-side)
 flecks(at-.045,at+.53,92,.107,2290,-side)
}

// 00:15. The shell phases follow the three world-space ink bursts.
// Low reports reach the cabin after the blooms. Broken echoes return
// from unequal lengths of the arena wall, with a much drier tail.
const arena=t=>windowed(t,15,19)
air(15,19,307,t=>arena(t)*.26,.56)
voice(14.86,19.14,t=>61+29*bell(t,16.9,.97),1.39,t=>arena(t)*.323)
for(const [phase,round,delay,side,strength] of [[1.31,3,2.62,.45,.72],[4.96,4,.84,-.63,1],
 [6.51,4,2.86,.68,.64],[1.31,4,.36,.33,.84]]){
 const at=15+(8*round-phase-26)*4/5.8+delay
 hit(at,128,1.3,.81*strength,.117,side*.54,.008,1.54)
 hit(at+.014,71,.97,.71*strength,.21,side*.27,.022,.59)
 hit(at+.018,688,1.18,.34*strength,.068,side)
 for(const offset of [.067,.134,.247,.39]){
  hit(at+offset,between(160,396),1.41,.39*strength*exp(-offset*4),.15,-side,.015)
 }
 flecks(at+.06,at+.37,48,.23*strength,1416,side*.4)
}

// 00:19. Rain and hail on the canopy. The pressure wave lags the
// brightest rendered flash, with the roll spreading into both channels.
const storm=t=>windowed(t,19,23)
air(19,23,327,t=>storm(t)*(.48+.26*bell(t,20.44,.39)),1.44)
for(const d of [-1,1]){
 voice(18.86,23.14,2135,.85,t=>storm(t)*(.106+.022*sin(7.1*t+d)),d*.9)
 voice(18.86,23.14,5150,.71,t=>storm(t)*(.041+.014*sin(3.1*t-d)),d*.74)
}
flecks(18.97,23.06,1640,.217,2540)
for(let i=0;i<113;i++){
 const at=between(19.05,22.97),side=between(-.86,.86)
 hit(at,between(715,2108),8,between(.026,.157),.011,side,.001,.49)
}
const thunder=flash+.63
hit(thunder,291,1.14,.62,.094,-.51,.007,1.61)
hit(thunder+.028,87,1.5,.84,.231,-.23,.019,.88)
hit(thunder+.087,51,1.1,.52,.368,.1,.049,.65)
for(let i=0;i<11;i++){
 const at=thunder+between(.064,1.27)
 hit(at,between(59,189),1.4,.44*exp(-(at-thunder)*1.3),between(.13,.35),between(-.69,.67),.038,.87)
}

// 00:23. The courier uses a narrower charge resonance. Bearing noise
// on the two annular races moves in opposite directions, under steam
// escaping from the pressure stacks on either side of the valley.
const ix=t=>windowed(t,23,28)*(.65+.26*bell(t,24.15,.52)+.23*bell(t,26.98,.97))
const charge=t=>.51+.39*bell(t,24.07,.75)+.24*bell(t,26.8,.61)+.046*sin(8.65*t)
voice(22.86,28.14,t=>92+136*charge(t)+3*cos(18*t),0,t=>ix(t)*.119)
voice(22.86,28.14,t=>60+61*charge(t),1.37,t=>ix(t)*.39)
voice(22.86,28.14,t=>432+708*charge(t),2.1,t=>ix(t)*.19,t=>-.28*cos(t*2.7))
for(const d of [-1,1]){
 const bearing=t=>d*.69*sin((t-23)*(d>0?1.08:1.55)+d)
 const load=t=>.86+.095*cos(37*t+d)+.054*sin(56.4*t)
 voice(22.86,28.14,t=>326+157*charge(t)+58*d,6,t=>.173*load(t)*ix(t),bearing)
 voice(22.86,28.14,t=>(1030+989*charge(t))*load(t),3,t=>.096*ix(t)*charge(t),bearing)
}
air(23,28,291,t=>ix(t)*.29)
for(const [at,direction] of [[23.87,-1],[25.29,1],[27.36,-1]]){
 const plume=t=>windowed(t,23,28)*bell(t,at,t<at?.21:.48)
 const sweep=t=>direction*(.9-1.6*smooth(t,at-.39,at+.39))
 voice(at-.63,at+1.12,t=>502+1200*smooth(t,at+.37,at-.31),.69,t=>.32*plume(t),sweep)
 voice(at-.63,at+1.12,4238,.86,t=>.135*plume(t),sweep)
 hit(at-.14,209,1.4,.271,.11,direction*.48,.018,1.8)
}

// 00:28. Hydraulic pressure bleeds off as the vanes stow. The last
// two pad locks have the cockpit audio's 54 and 125 ms offsets.
kite(28,seat,37.4,6.7/4)
air(28,32,354,t=>smooth(t,27.87,28.09)*(.111+.27*smooth(t,seat+.16,28.2)))
const hydraulic=t=>smooth(fold(t),0,.19)*smooth(fold(t),1,.7)
voice(28,seat,t=>471+512*hydraulic(t),7.1,t=>.191*hydraulic(t),-.29)
voice(28,seat,t=>786+411*hydraulic(t),1.15,t=>.169*hydraulic(t),.27)
voice(28,seat,t=>154+107*hydraulic(t),3.2,t=>.23*hydraulic(t))
for(const [i,level] of [.71,.81,.883,.951].entries()){
 let t=28
 while(t<seat&&fold(t)<level)t+=.001
 const sign=i%2?1:-1
 hit(t,253+i*25,1.61,.341,.041,sign*.43,.003,1.1)
 hit(t+.023,1215,3.8,.216,.019,-sign*.29)
}
hit(seat,123,1.6,.91,.086,-.09,.007,.32)
hit(seat+.017,54,1.1,.69,.128,0,.027,.41)
hit(seat+.054,593,1.6,.49,.032,-.41,.006)
hit(seat+.125,418,1.6,.54,.041,.38,.006)
hit(seat+.175,1703,.87,.16,.093,.65,.031,.61)

// Short diffuse returns inside the cabin. Feed four unequal delay lines
// through an orthogonal matrix. High frequencies decay faster on each pass.
// Remove subsonic movement and taper both ends before measuring loudness.
function cabin(){
 const lines=[401,631,983,1489].map(n=>new Float32Array(n))
 const hp=exp(-TAU*26/rate),lp=exp(-TAU*11200/rate)
 let a=0,b=0,c=0,d=0,dcL=0,dcR=0,cutL=0,cutR=0,side=0
 const [A,B,C,D]=lines
 for(let i=0;i<samples;i++){
  const l=left[i],r=right[i]
  a+=.39*(A[i%A.length]-a);b+=.39*(B[i%B.length]-b)
  c+=.39*(C[i%C.length]-c);d+=.39*(D[i%D.length]-d)
  A[i%A.length]=l+.31*(a+b+c+d)
  B[i%B.length]=r+.31*(a-b+c-d)
  C[i%C.length]=r+.31*(a+b-c-d)
  D[i%D.length]=l+.31*(a-b-c+d)
  const p=l+.17*(a+c)+.093*(b-d),q=r+.17*(b+d)+.093*(c-a)
  dcL+=(1-hp)*(p-dcL);dcR+=(1-hp)*(q-dcR)
  cutL+=(1-lp)*(p-dcL-cutL);cutR+=(1-lp)*(q-dcR-cutR)
  const fade=smooth(i,0,.123*rate)*smooth(i,samples-1,samples-.49*rate)
  // Give the rain and mechanical detail width. Keep low vibration
  // near centre and preserve exactly the same folded-down signal.
  side+=.023*(cutL-cutR-side)
  const width=.096*(cutL-cutR-side)
  left[i]=(cutL+width)*fade;right[i]=(cutR-width)*fade
 }
}
cabin()

// Meter the full stereo program twice. A single trim leaves the transient
// envelope intact and allows extra headroom for true peaks after AAC.
function meter(pcm,format){
 const p=spawnSync('ffmpeg',['-hide_banner','-nostats','-threads','1','-filter_threads','1',
  '-f',format,'-ar',String(rate),'-ac','2','-i','pipe:0','-af','ebur128=peak=true','-f','null','-'],
  {input:pcm,encoding:'utf8'})
 if(p.error)throw p.error
 assert.equal(p.status,0,p.stderr.slice(-600))
 const summary=p.stderr.split('Summary:').at(-1)
 const loudness=Number(summary.match(/I:\s*([-.\d]+) LUFS/)?.[1])
 const peak=Number(summary.match(/Peak:\s*([-.\d]+) dBFS/)?.[1])
 const range=Number(summary.match(/LRA:\s*([.\d]+) LU/)?.[1])
 assert.ok([loudness,peak,range].every(Number.isFinite),summary)
 return {loudness,peak,range}
}
const float=Buffer.alloc(samples*8)
for(let i=0;i<samples;i++){
 assert.ok(Number.isFinite(left[i]+right[i]))
 float.writeFloatLE(left[i],8*i);float.writeFloatLE(right[i],8*i+4)
}
const initial=meter(float,'f32le')
const trim=10**(Math.min(-19.5-initial.loudness,-3.5-initial.peak)/20)
const wav=Buffer.alloc(44+samples*6)
wav.write('RIFF',0);wav.writeUInt32LE(wav.length-8,4)
wav.write('WAVEfmt ',8);wav.writeUInt32LE(16,16);wav.writeUInt16LE(1,20)
wav.writeUInt16LE(2,22);wav.writeUInt32LE(rate,24);wav.writeUInt32LE(rate*6,28)
wav.writeUInt16LE(6,32);wav.writeUInt16LE(24,34);wav.write('data',36);wav.writeUInt32LE(samples*6,40)
const quantize=x=>x===0?0:Math.round(x*trim*8388607+random()-random())
for(let i=0;i<samples;i++){
 wav.writeIntLE(quantize(left[i]),44+6*i,3)
 wav.writeIntLE(quantize(right[i]),47+6*i,3)
}
const cuts=[0,5,10,15,19,23,28,32]
const db=v=>10*Math.log10(v)
for(let j=1;j<cuts.length;j++){
 const a=cuts[j-1]*rate,b=cuts[j]*rate
 let l=0,r=0,sum=0
 for(let i=a;i<b;i++){
  l+=left[i]**2;r+=right[i]**2;sum+=left[i]*right[i]
 }
 const rms=db(trim**2*(l+r)/(2*(b-a))),balance=db(l/r),corr=sum/sqrt(l*r)
 console.log(cuts[j-1]+'–'+cuts[j]+' s',rms.toFixed(1)+' dBFS RMS',balance.toFixed(1)+' dB L/R',corr.toFixed(2)+' correlation')
 assert.ok(rms> -34&&rms< -13&&Math.abs(balance)<2.1&&corr>.1&&corr<.98)
}
const final=meter(wav.subarray(44),'s24le')
console.log('Stereo 48 kHz 24-bit PCM',initial,'→',final)
console.log(captured?'Recorded sunset':'Simulated sunset', {crossing,exit,flash,thunder,seat})
assert.ok(final.peak<=-3.3&&final.loudness<=-18&&final.loudness>=-24)
assert.equal(wav.readIntLE(44,3)|wav.readIntLE(wav.length-3,3),0)
mkdirSync(dir,{recursive:true})
writeFileSync(output,wav)
console.log(output,wav.length,'bytes')
