import { clamp, seeded, smooth } from '../../sim/math'
import type { Sound } from '../../ui/sound'

type Band = readonly [frequency: number, level: number, resonance: number]
type Cue = readonly [phase: number, frequency: number, level: number, duration: number, bearing: number]
type Profile = {
  pressure: Band
  air: Band
  detector: Band
  flutter: number
  bearing: number
  cues: readonly Cue[]
}

// All the excitation comes from noise. These bands describe cabin
// conduction, airflow and a sonification from the ship's instruments.
const profiles: Record<string, Profile> = {
  aberration: { pressure: [78, .44, .68], air: [960, .32, .91], detector: [2200, .13, 1.1],
    flutter: 6.7, bearing: .43, cues: [[.21, 790, .20, .64, -.75], [.54, 1580, .28, .53, .62], [.83, 480, .21, .71, .14]] },
  bounce: { pressure: [46, .71, .80], air: [247, .29, .75], detector: [1230, .15, 1.7],
    flutter: 2.4, bearing: -.06, cues: [[.36, 98, .36, .96, -.4], [.515, 69, .93, 1.16, 0], [.65, 490, .48, .82, .58], [.84, 1460, .19, .45, -.67]] },
  boundary: { pressure: [72, .46, .75], air: [1290, .21, .81], detector: [2760, .14, 2.2],
    flutter: 5.3, bearing: .40, cues: [[.26, 420, .23, .62, -.7], [.50, 1760, .33, .71, .72], [.75, 1100, .22, .58, .08]] },
  branches: { pressure: [89, .41, .70], air: [660, .23, .76], detector: [1430, .17, 1.9],
    flutter: 7.3, bearing: -.27, cues: [[.30, 580, .24, .38, -.93], [.43, 1120, .35, .59, 0], [.62, 740, .27, .38, .82], [.79, 1810, .21, .32, .54]] },
  branes: { pressure: [93, .64, .77], air: [465, .27, .77], detector: [1670, .11, 1.9],
    flutter: 4.7, bearing: .19, cues: [[.32, 125, .32, .52, -.80], [.49, 393, .42, .94, .37], [.70, 1260, .30, .65, .71]] },
  bridge: { pressure: [64, .60, .75], air: [510, .34, .94], detector: [1210, .12, 1.1],
    flutter: 4.2, bearing: .04, cues: [[.31, 247, .37, .71, -.66], [.52, 94, .75, .91, .12], [.71, 490, .32, .66, .71]] },
  bubbles: { pressure: [91, .46, .76], air: [546, .22, .68], detector: [2040, .16, 2.6],
    flutter: 3.5, bearing: -.31, cues: [[.30, 480, .27, .38, .76], [.424, 1190, .39, .41, .12], [.49, 236, .49, .72, 0], [.77, 790, .26, .64, -.61]] },
  compact: { pressure: [52, .70, .83], air: [330, .25, 1.1], detector: [1110, .095, 1.9],
    flutter: 5.9, bearing: -.22, cues: [[.33, 99, .32, .64, -.76], [.59, 208, .42, .75, 0], [.81, 640, .21, .55, .63]] },
  ergosphere: { pressure: [63, .67, .93], air: [490, .32, .84], detector: [1940, .14, 1.2],
    flutter: 8.2, bearing: .49, cues: [[.21, 129, .28, .72, .78], [.46, 370, .41, .82, -.46], [.58, 890, .28, .51, .58], [.80, 148, .31, .68, -.29]] },
  foam: { pressure: [104, .34, .73], air: [810, .21, .81], detector: [2520, .17, 2.1],
    flutter: 12.7, bearing: .24, cues: [[.23, 1710, .21, .28, -.70], [.40, 2110, .24, .29, .71], [.55, 1160, .28, .40, .19], [.74, 2230, .19, .34, -.53]] },
  hypercube: { pressure: [120, .40, .86], air: [970, .18, 1.02], detector: [2230, .16, 1.8],
    flutter: 10.1, bearing: .34, cues: [[.28, 890, .22, .34, .73], [.48, 390, .35, .34, -.74], [.66, 1680, .25, .35, .68], [.80, 710, .22, .32, -.21]] },
  loop: { pressure: [64, .65, .85], air: [375, .25, .81], detector: [1370, .15, 1.75],
    flutter: 4.8, bearing: .62, cues: [[.29, 256, .33, .74, .82], [.52, 880, .37, .69, -.83], [.73, 313, .31, .75, .75]] },
  metric: { pressure: [81, .53, .77], air: [571, .29, .89], detector: [1910, .12, 1.1],
    flutter: 5.4, bearing: -.09, cues: [[.31, 180, .39, .73, -.67], [.49, 750, .37, .70, .23], [.71, 1260, .21, .56, .54]] },
  strain: { pressure: [62, .68, .69], air: [412, .28, .99], detector: [1690, .15, 1.25],
    flutter: 7.9, bearing: .26, cues: [[.31, 99, .33, .65, -.59], [.48, 599, .45, .70, .48], [.73, 270, .30, .63, -.38]] },
  string: { pressure: [100, .45, .81], air: [920, .24, .74], detector: [2330, .18, 2.1],
    flutter: 13.2, bearing: .16, cues: [[.24, 1640, .20, .39, -.78], [.42, 2230, .31, .47, .46], [.55, 680, .41, .60, -.16], [.74, 1860, .27, .45, .69]] },
  torus: { pressure: [90, .56, .78], air: [640, .21, .85], detector: [1450, .16, 1.2],
    flutter: 6.2, bearing: .39, cues: [[.25, 280, .25, .64, .86], [.44, 790, .28, .61, -.86], [.64, 420, .30, .59, .87], [.83, 1180, .23, .54, -.72]] },
}

type Voice = {
  source: AudioBufferSourceNode
  filter: BiquadFilterNode
  gain: GainNode
  panner?: StereoPannerNode
}

type Bus = {
  id: string
  ctx: AudioContext
  master: GainNode
  output: GainNode
  pressure: Voice
  air: Voice
  detector: Voice
  voices: Set<Voice>
  onStateChange: () => void
}

type Noise = {
  ctx: AudioContext
  pressure: AudioBuffer
  air: AudioBuffer
}

function noiseBuffer(ctx: AudioContext, pressure: boolean) {
  const size = Math.floor(ctx.sampleRate * 3.1)
  const buffer = ctx.createBuffer(1, size, ctx.sampleRate)
  const data = buffer.getChannelData(0)
  const random = seeded(pressure ? 8759 : 143)
  const smoothing = 1 - Math.exp(-2 * Math.PI * (pressure ? 91 : 3700) / ctx.sampleRate)
  const seam = Math.floor(ctx.sampleRate * .023)
  let colored = 0
  for (let i = 0; i < size + seam; i++) {
    const white = random() * 2 - 1
    colored += smoothing * (white - colored)
    const sample = pressure ? 1.14 * colored + .076 * white : .70 * colored + .20 * white
    if (i < size) data[i] = sample
    else {
      const offset = i - size
      const blend = smooth(offset, 0, seam - 1)
      data[offset] = data[offset] * blend + sample * (1 - blend)
    }
  }
  return buffer
}

function makeVoice(ctx: AudioContext, output: GainNode, buffer: AudioBuffer,
  type: BiquadFilterType, [frequency, , resonance]: Band) {
  const source = ctx.createBufferSource()
  const filter = ctx.createBiquadFilter()
  const gain = ctx.createGain()
  const panner = typeof ctx.createStereoPanner === 'function' ? ctx.createStereoPanner() : undefined
  source.buffer = buffer
  filter.type = type
  filter.frequency.value = frequency
  filter.Q.value = resonance
  gain.gain.value = 0
  source.connect(filter).connect(gain)
  if (panner) gain.connect(panner).connect(output)
  else gain.connect(output)
  return { source, filter, gain, panner }
}

function unplug(bus: Bus, voice: Voice) {
  if (!bus.voices.delete(voice)) return
  const { source, filter, gain, panner } = voice
  source.onended = null
  source.disconnect()
  filter.disconnect()
  gain.disconnect()
  panner?.disconnect()
  if (bus.voices.size === 0) {
    bus.output.disconnect()
    bus.ctx.removeEventListener('statechange', bus.onStateChange)
  }
}

function track(bus: Bus, voice: Voice) {
  bus.voices.add(voice)
  voice.source.onended = () => unplug(bus, voice)
}

export class CrossingAudio {
  private bus?: Bus
  private noise?: Noise
  private last?: { phase: number; direction: number }

  constructor(private readonly sound: Sound) {}

  update(id: string, u: number, signedRate: number, yaw: number) {
    const { ctx, master, enabled, spatial } = this.sound
    const speed = Number.isFinite(signedRate) ? clamp(Math.abs(signedRate), 0, 4) : 0
    if (!enabled || !ctx || ctx.state !== 'running' || !master || !speed || !Number.isFinite(u)) {
      this.stop()
      return
    }

    const profile = Object.hasOwn(profiles, id) ? profiles[id] : profiles.bridge
    const phase = clamp(u)
    const direction = Math.sign(signedRate)
    const heading = Number.isFinite(yaw) ? yaw : 0
    if (this.bus?.id !== id || this.bus.ctx !== ctx || this.bus.master !== master) {
      this.stop()
      this.bus = this.start(ctx, master, id, profile)
    }

    const bus = this.bus
    const now = ctx.currentTime
    const progress = 20 * phase
    const energy = smooth(phase, 0, .12) * (1 - smooth(phase, .90, 1))
    const speedLevel = .48 + .52 * Math.sqrt(Math.min(1, speed))
    const approach = Math.tanh((.53 - phase) * 7) * direction
    const doppler = 1 + .21 * approach * Math.sqrt(speed / 4)
    const flutter = Math.sin(progress * profile.flutter + .61 * Math.sin(progress * 3.1))
    const incident = profile.bearing + .64 * Math.sin(phase * 5.6)
    const mixBand = (voice: Voice, band: Band, angle: number, color: number, level: number) => {
      voice.filter.frequency.setTargetAtTime(band[0] * color, now, .077)
      voice.gain.gain.setTargetAtTime(band[1] * level, now, .092)
      voice.panner?.pan.setTargetAtTime(spatial ? .82 * Math.sin(angle - heading) : 0, now, .073)
    }
    const gain = bus.output.gain
    gain.cancelScheduledValues(now + .08)
    gain.setTargetAtTime(.72 * energy * speedLevel, now, .064)
    gain.setTargetAtTime(0, now + .27, .11)
    mixBand(bus.pressure, profile.pressure, incident * .39, doppler * (.95 + .17 * energy),
      .69 + .17 * flutter + .27 * Math.exp(-(((phase - .51) / .16) ** 2)))
    mixBand(bus.air, profile.air, incident + .55, doppler * (.85 + .15 * speed + .08 * flutter),
      (.76 + .16 * flutter) * (.79 + .21 * Math.cos(incident + .55 - heading)))
    mixBand(bus.detector, profile.detector, incident - .57, doppler * (1 + .08 * flutter),
      .53 + .40 * Math.max(0, flutter))

    const previous = this.last
    this.last = { phase, direction }
    if (!previous || previous.direction !== direction || Math.abs(phase - previous.phase) > .14) return
    for (const cue of profile.cues) {
      if ((cue[0] - previous.phase) * direction > 0 && (phase - cue[0]) * direction >= 0)
        this.cue(bus, cue, speed, direction, spatial ? heading : undefined)
    }
  }

  stop() {
    this.last = undefined
    const bus = this.bus
    this.bus = undefined
    if (!bus) return
    const now = bus.ctx.currentTime
    const running = bus.ctx.state === 'running'
    const stopAfter = running ? .11 : 0
    bus.output.gain.cancelScheduledValues(now)
    bus.output.gain.setTargetAtTime(0, now, .012)
    for (const voice of bus.voices) {
      voice.source.stop(now + stopAfter)
      if (!running) unplug(bus, voice)
    }
  }

  private start(ctx: AudioContext, master: GainNode, id: string, profile: Profile) {
    if (this.noise?.ctx !== ctx) {
      this.noise = { ctx, pressure: noiseBuffer(ctx, true), air: noiseBuffer(ctx, false) }
    }
    const output = ctx.createGain()
    output.gain.value = 0
    output.connect(master)
    const pressure = makeVoice(ctx, output, this.noise.pressure, 'lowpass', profile.pressure)
    const air = makeVoice(ctx, output, this.noise.air, 'bandpass', profile.air)
    const detector = makeVoice(ctx, output, this.noise.air, 'bandpass', profile.detector)
    const voices = new Set<Voice>()
    const bus: Bus = { id, ctx, master, output, pressure, air, detector, voices, onStateChange: () => {
      if (ctx.state === 'running') return
      if (this.bus === bus) {
        this.bus = undefined
        this.last = undefined
      }
      for (const voice of voices) {
        voice.source.stop(ctx.currentTime)
        unplug(bus, voice)
      }
    } }
    ctx.addEventListener('statechange', bus.onStateChange)
    for (const [voice, offset] of [[pressure, .23], [air, .82], [detector, 1.76]] as const) {
      track(bus, voice)
      voice.source.loop = true
      voice.source.start(ctx.currentTime, offset)
    }
    return bus
  }

  private cue(bus: Bus, cue: Cue, speed: number, direction: number, heading?: number) {
    const [phase, frequency, level, length, bearing] = cue
    const time = bus.ctx.currentTime + .004
    const duration = length / (.83 + .17 * Math.max(1, speed))
    const attack = duration * (direction < 0 ? .62 : .12)
    const texture = frequency < 180 ? this.noise!.pressure : this.noise!.air
    const voice = makeVoice(bus.ctx, bus.output, texture, 'bandpass', [frequency, level, frequency < 180 ? .84 : 1.25])
    const shift = .13 + .10 * Math.sqrt(speed / 4)
    voice.filter.frequency.setValueAtTime(frequency * (1 + direction * shift), time)
    voice.filter.frequency.exponentialRampToValueAtTime(frequency * (1 - direction * shift), time + duration)
    if (voice.panner && heading !== undefined) {
      voice.panner.pan.setValueAtTime(.82 * Math.sin(bearing - heading - .19 * direction), time)
      voice.panner.pan.linearRampToValueAtTime(.82 * Math.sin(bearing - heading + .19 * direction), time + duration)
    }
    voice.gain.gain.setValueAtTime(0, time)
    voice.gain.gain.linearRampToValueAtTime(level, time + attack)
    voice.gain.gain.exponentialRampToValueAtTime(.0001, time + duration - .008)
    voice.gain.gain.linearRampToValueAtTime(0, time + duration)
    track(bus, voice)
    voice.source.start(time, .35 + 1.18 * phase)
    voice.source.stop(time + duration + .005)
  }
}
