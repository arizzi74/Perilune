// node scripts/liftoff-mix.mjs
// MASTERS can point to the original score WAVs. The shipped score is the fallback.
// CHROMIUM can point to a local Chrome or Chromium executable.
import {execFileSync, spawnSync} from 'node:child_process'
import {existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync} from 'node:fs'
import {homedir} from 'node:os'
import {join, resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
import {build} from 'esbuild'
import {chromium} from 'playwright'
import {fps, take, takes, total} from './liftoff-timeline.mjs'

const root = fileURLToPath(new URL('../', import.meta.url))
const out = join(root, 'checks/liftoff')
const rate = 48000
const duration = total / fps
const shot = id => takes.find(entry => entry.id === id).start / fps

// Schedule the real launch audio against the same physical simulation as the
// picture, with a second bus for air, exhaust reflections and physical details.
async function renderFoley({LaunchPhysics, LaunchAudio, LaunchCamera, Sound, forward, seeded, smooth, superHeavy, frames, rate, fps}) {
 const context = new OfflineAudioContext(2, frames.length * rate / (fps * 2), rate)
 const game = context.createGain()
 const foley = context.createGain()
 game.connect(context.destination)
 foley.connect(context.destination)
 let time = 0
 const proxy = new Proxy(context, {
  get(target, key) {
   if(key === 'currentTime') return time
   if(key === 'state') return 'running'
   if(key === 'destination') return game
   const value = Reflect.get(target, key, target)
   return typeof value === 'function' ? value.bind(target) : value
  }
 })
 window.AudioContext = class {constructor() {return proxy}}
 const sound = new Sound()
 sound.enabled = true
 await sound.unlock()
 const launch = new LaunchAudio(sound)
 const state = new LaunchPhysics(frames[0].epoch)
 const run = {state, started:true, get running() {return state.stage !== 'orbit' && state.stage !== 'failed'}}
 const rig = new LaunchCamera()

 const random = seeded(5627)
 const noise = context.createBuffer(1, rate * 11, rate)
 const samples = noise.getChannelData(0)
 for(let i = 0; i < samples.length; i++) samples[i] = random() * 2 - 1
 const filter = (kind, hz, q = Math.SQRT1_2) => {
  const node = context.createBiquadFilter()
  node.type = kind
  node.frequency.value = hz
  // Web Audio expresses lowpass and highpass Q in dB.
  node.Q.value = kind === 'bandpass' ? q : 20 * Math.log10(q)
  return node
 }
 const path = (high, low, pan, output) => {
  const input = filter('highpass', high)
  const cut = filter('lowpass', low)
  const gain = context.createGain()
  const panner = context.createStereoPanner()
  gain.gain.value = 0
  panner.pan.value = pan
  input.connect(cut).connect(gain).connect(panner).connect(output)
  return {input, level:gain.gain, cut:cut.frequency}
 }
 const bed = (high, low, pan) => {
  const track = path(high, low, pan, foley)
  const source = context.createBufferSource()
  source.buffer = noise
  source.loop = true
  source.connect(track.input)
  source.start(0, random() * noise.duration)
  return track
 }
 const rush = bed(115, 2100, -.54)
 const vents = bed(850, 4950, .35)
 const mass = bed(25, 210, 0)
 const roar = bed(145, 1800, -.12)
 const crackle = bed(820, 5100, .14)
 const reflection = bed(69, 940, .53)
 const airflow = bed(105, 1180, -.31)
 const vibration = bed(40, 390, .08)
 const skin = bed(385, 1730, .29)
 const set = (track, level, tau = .08) => track.level.setTargetAtTime(level, time, tau)
 const pulse = (high, low, level, length, pan = 0, delay = 0, attack = .012) => {
  const t = time + delay
  const track = path(high, low, pan, foley)
  const source = context.createBufferSource()
  source.buffer = noise
  source.connect(track.input)
  track.level.setValueAtTime(0, t)
  track.level.linearRampToValueAtTime(level, t + attack)
  track.level.exponentialRampToValueAtTime(.00005, t + length)
  source.start(t, random() * (noise.duration - length))
  source.stop(t + length)
 }
 const hullImpact = () => {
  pulse(590, 2900, 1.1, .19, -.19, 0, .003)
  pulse(31, 250, 1.8, .54, .12, .023, .009)
  pulse(150, 880, .74, .66, .32, .049, .007)
 }
 // Check distance to the nozzle, the origin used by LaunchAudio's pad delay.
 const nozzle = state.p.clone()
 let previousId = '', previousHeard = -Infinity, previousMach = 0
 let previousHot = false, previousSeparated = false, previousStage = state.stage
 for(const [index, frame] of frames.entries()) {
  time = index / (fps * 2)
  state.advance(frame.time - state.time)
  if(frame.camera !== rig.mode) rig.select(frame.camera)
  rig.zoom = frame.zoom
  rig.yaw = frame.yaw
  rig.tilt = frame.tilt
  rig.update(state, 16 / 9, false)
  launch.frame(run, rig, 1 / (fps * 2))
  const ground = rig.lens === 'tower' || rig.lens === 'range'
  const distance = nozzle.copy(state.booster.p).sub(rig.origin)
   .addScaledVector(forward(state.booster.q), -superHeavy.length / 2).distanceTo(rig.camera.position)
  const heard = state.time - distance / 343
  const spread = (220 / Math.max(distance, 190)) ** 1.21
  const fire = ground ? smooth(heard, -2, -.24) * spread : 0
  const reflectedFire = ground ? smooth(heard - .305, -2, -.24) * spread : 0
  const fizz = 1 - smooth(state.time, -.95, 4.2)
  const wash = smooth(state.time, -4.15, -2.61) * (1 - smooth(state.time, 4, 12))
  const gust = .7 + .19 * Math.sin(time * 2.31) + .11 * Math.sin(time * 5.93)
  set(rush, ground ? .13 * gust + wash * .14 : 0, .19)
  set(vents, ground ? .13 * fizz * gust + wash * .17 : 0, .14)
  set(mass, fire * 3.25, .085)
  set(roar, fire * (1.47 + .23 * gust), .055)
  set(crackle, fire * (.39 + .25 * gust) * (1 - .6 * smooth(state.time, 2, 8)), .065)
  set(reflection, reflectedFire * .62, .18)
  roar.cut.setTargetAtTime(1200 + 760 * Math.min(fire, 1), time, .15)

  const pressure = frame.id === 'sound' ? smooth(state.dynamicPressure, 4200, 33500) : 0
  const tight = rig.lens === 'down' || rig.lens === 'interstage'
  const shudder = .8 + .1 * Math.sin(time * 59) + .1 * Math.sin(time * 83)
  const structure = ground || frame.id === 'separation' ? 0 :
   state.booster.throttle * (tight ? 1.13 : .85) + state.throttle * (frame.id === 'staging' ? .66 : .31)
  set(airflow, pressure * (tight ? 1.07 : .77) * shudder)
  set(vibration, structure * (.48 + .26 * shudder), .065)
  set(skin, pressure * (.30 + .18 * shudder) + (tight ? .11 : .04) * structure, .09)
  game.gain.setTargetAtTime(ground ? 1 : frame.id === 'upper' || frame.id === 'orbit' ? .40 : 1.22, time, .09)

  if(ground && frame.id === 'ignition'){
   for(const [at, pan, level] of [[-1.82,-.26,.63],[-1.53,.21,.76],[-1.24,-.05,.94]]){
    if(previousHeard < at && heard >= at) pulse(92, 4200, level, .36, pan)
   }
  }
  if(frame.id === 'sound' && previousMach < 1 && state.mach >= 1){
   pulse(34, 245, 1.15, .55, -.08)
   pulse(220, 1870, .54, .47, .12, .017)
  }
  if(frame.id === 'staging' && !previousHot && Number.isFinite(state.hotAt)){
   pulse(85, 665, .69, .34, -.18)
  }
  if(frame.id === 'staging' && !previousSeparated && state.separated) hullImpact()
  if(frame.id === 'separation' && previousId === 'staging'){
   // The booster camera keeps a little of the release ringing in its mount.
   pulse(49, 305, 1.08, .73, -.13, 0, .065)
   pulse(205, 970, .54, .51, .28, .025, .04)
  }
  if(frame.id === 'orbit' && previousStage === 'coast' && state.stage === 'insertion'){
   pulse(98, 480, .48, .55, -.12, 0, .055)
  }
  if(frame.id === 'orbit' && previousStage === 'insertion' && state.stage === 'orbit'){
   pulse(70, 260, .32, .58, .08, 0, .025)
  }
  previousId = frame.id
  previousHeard = heard
  previousMach = state.mach
  previousHot = Number.isFinite(state.hotAt)
  previousSeparated = state.separated
  previousStage = state.stage
 }
 const rendered = await context.startRendering()
 const left = rendered.getChannelData(0)
 const right = rendered.getChannelData(1)
 for(let start = 0; start < left.length; start += 16384){
  const interleaved = new Float32Array(2 * Math.min(16384, left.length - start))
  for(let i = 0; i < interleaved.length / 2; i++){
   interleaved[2 * i] = left[start + i]
   interleaved[2 * i + 1] = right[start + i]
  }
  const bytes = new Uint8Array(interleaved.buffer)
  let binary = ''
  for(let i = 0; i < bytes.length; i += 8192) binary += String.fromCharCode(...bytes.subarray(i, i + 8192))
  await window.writeFoley(btoa(binary))
 }
}

function localChromium() {
 if(process.env.CHROMIUM) return process.env.CHROMIUM
 if(existsSync(chromium.executablePath())) return chromium.executablePath()
 const cache = process.env.PLAYWRIGHT_BROWSERS_PATH || join(homedir(), '.cache', 'ms-playwright')
 if(!existsSync(cache)) return undefined
 const platform = process.arch === 'arm64' ? '-arm64' : '64'
 const installed = readdirSync(cache).filter(name => /^chromium-\d+$/.test(name))
 installed.sort((a, b) => Number(b.split('-')[1]) - Number(a.split('-')[1]))
 return installed.flatMap(name => [
  join(cache, name, `chrome-linux${platform}`, 'chrome'),
  join(cache, name, 'chrome-linux', 'chrome')
 ]).find(file => existsSync(file))
}

async function foleyMix(path) {
 const bundle = await build({
  stdin:{
   contents:`
    import {LaunchPhysics, superHeavy} from './src/expedition/ascent/physics.ts'
    import {LaunchAudio} from './src/expedition/ascent/sounds.ts'
    import {LaunchCamera} from './src/expedition/ascent/camera.ts'
    import {Sound} from './src/ui/sound.ts'
    import {forward, seeded, smooth} from './src/sim/math.ts'
    window.renderFoley = settings => (${renderFoley.toString()})({
     ...settings, LaunchPhysics, LaunchAudio, LaunchCamera, Sound, forward, seeded, smooth, superHeavy
    })
   `,
   resolveDir:root
  },
  bundle:true,
  write:false,
  format:'iife',
  define:{'import.meta.env.BASE_URL':'"/space/"'},
  plugins:[{
   name:'raw-shaders',
   setup(builder){
    builder.onResolve({filter:/\?raw$/}, args => ({path:resolve(args.resolveDir, args.path.slice(0, -4)), namespace:'raw-shader'}))
    builder.onLoad({filter:/.*/, namespace:'raw-shader'}, args => ({contents:readFileSync(args.path, 'utf8'), loader:'text'}))
   }
  }]
 })
 const browser = await chromium.launch({
  executablePath:localChromium(),
  headless:true,
  args:['--disable-gpu', '--disable-software-rasterizer', '--disable-webgl']
 })
 try{
  const page = await browser.newPage()
  const buffers = []
  await page.exposeFunction('writeFoley', base64 => {buffers.push(Buffer.from(base64, 'base64'))})
  await page.addScriptTag({content:bundle.outputFiles[0].text})
  const frames = Array.from({length:total * 2}, (_, i) => take(i / 2))
  await page.evaluate(settings => window.renderFoley(settings), {frames, rate, fps})
  const data = Buffer.concat(buffers)
  if(data.length !== duration * rate * 2 * 4) throw Error('Unexpected foley length')
  writeFileSync(path, data)
 }finally{
  await browser.close()
 }
}

const ffmpeg = (args, options = {}) => execFileSync('ffmpeg', ['-nostdin', '-hide_banner', ...args], options)
const meter = 'loudnorm=I=-16:LRA=20:TP=-1.5'
function measure(file) {
 const result = spawnSync('ffmpeg', ['-nostdin', '-hide_banner', '-nostats', '-i', file, '-af',
  meter + ':print_format=json', '-f', 'null', '-'], {encoding:'utf8'})
 if(result.error) throw result.error
 const report = result.stderr.match(/\{[\s\S]*?\}/)
 if(result.status !== 0 || !report) throw Error(result.stderr)
 return JSON.parse(report[0])
}

mkdirSync(out, {recursive:true})
const work = mkdtempSync(join(out, '.mix-'))
try{
 const raw = join(work, 'foley.pcm')
 await foleyMix(raw)
 const original = join(process.env.MASTERS || 'checks/masters', 'Traces.wav')
 const score = existsSync(original) ? original : join(root, 'public/score/traces.mp3')
 const start = shot('staging') + .35
 const from = 26
 const length = duration - start
 const fadeOut = 1.28
 const sound = join(work, 'premaster.wav')
 ffmpeg(['-loglevel','error','-y',
  '-ss',String(from),'-t',String(length),'-i',score,
  '-f','f32le','-ar',String(rate),'-ac','2','-i',raw,
  '-filter_complex',[
   `[0:a]aresample=${rate},volume=1.28,afade=t=in:curve=qsin:d=5.1,afade=t=out:curve=qsin:st=${length-fadeOut}:d=${fadeOut},adelay=${Math.round(start*1000)}:all=1[score]`,
   '[1:a]highpass=f=23,acompressor=threshold=0.42:ratio=3.5:attack=0.6:release=90:detection=peak:link=maximum[effects]',
   `[score][effects]amix=inputs=2:normalize=0:duration=longest,atrim=end_sample=${duration*rate}[mix]`
  ].join(';'),
  '-map','[mix]','-c:a','pcm_f32le',sound])
 const measured = measure(sound)
 console.log(`Premaster ${measured.input_i} LUFS · ${measured.input_tp} dBTP`)
 const final = join(work, 'mix.wav')
 const levels = meter + `:linear=true:measured_I=${measured.input_i}:measured_TP=${measured.input_tp}` +
  `:measured_LRA=${measured.input_lra}:measured_thresh=${measured.input_thresh}:offset=${measured.target_offset}`
 ffmpeg(['-loglevel','error','-y','-i',sound,'-af',levels,'-ar',String(rate),'-c:a','pcm_s24le',final])
 const verified = measure(final)
 const peak = Number(verified.input_tp)
 const integrated = Number(verified.input_i)
 if(!Number.isFinite(peak) || !Number.isFinite(integrated) || peak > -1 || Math.abs(integrated + 16) > .5){
  throw Error(`Master levels missed target (${verified.input_i} LUFS, ${verified.input_tp} dBTP)`)
 }
 const path = join(out, 'mix.wav')
 renameSync(final, path)
 console.log(`Saved ${path} · ${duration} s · stereo 24-bit / 48 kHz · ${verified.input_i} LUFS · ${verified.input_tp} dBTP`)
}finally{
 rmSync(work, {recursive:true, force:true})
}
