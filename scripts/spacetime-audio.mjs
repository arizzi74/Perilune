// Run with the local Vite server on port 5178.
// Render the seven picture edits through the game's own cabin audio graph.
import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { pilot } from './browser.mjs'
import { shots } from './spacetime-edits.mjs'

const sampleRate = 48000
const duration = 20
const frames = sampleRate * duration

const { browser, p, base, errors } = await pilot({ local: true, width: 240, height: 160 })
let raw
try {
  const localOrigin = new URL(base).origin
  await p.route('**/*', route => {
    const request = route.request()
    if (new URL(request.url()).origin !== localOrigin) return route.abort('aborted')
    if (['image', 'stylesheet', 'font', 'media'].includes(request.resourceType()))
      return route.fulfill({ status: 204 })
    return route.continue()
  })
  const response = await p.goto(new URL('sources.html', base).href, { waitUntil: 'domcontentloaded' })
  assert.equal(response.status(), 200)

  raw = await p.evaluate(async ({ shots, sampleRate, frames }) => {
    const { CrossingAudio } = await import('/space/src/expedition/spacetime/audio.ts')
    const preRoll = .75
    const crossfade = .42
    const preRollFrames = preRoll * sampleRate
    const offline = new OfflineAudioContext(2, frames + preRollFrames, sampleRate)
    let time = 0

    // Schedule against the same graph as live playback, advancing its clock
    // before each frame update while the offline context queues the render.
    const ctx = new Proxy(offline, {
      get(context, key) {
        if (key === 'currentTime') return time
        if (key === 'state') return 'running'
        const value = Reflect.get(context, key, context)
        return typeof value === 'function' ? value.bind(context) : value
      }
    })
    const level = .57
    const blendIn = Float32Array.from({ length: 64 }, (_, step) => level * Math.sin(Math.PI * step / 126))
    const blendOut = Float32Array.from(blendIn).reverse()

    for (const [index, shot] of shots.entries()) {
      const first = index === 0
      const last = index === shots.length - 1
      const begin = preRoll + shot.begin
      const end = preRoll + shot.end
      const master = ctx.createGain()
      master.gain.value = first ? level : 0
      master.connect(ctx.destination)
      if (!first) master.gain.setValueCurveAtTime(blendIn, begin - crossfade / 2, crossfade)
      if (!last) master.gain.setValueCurveAtTime(blendOut, end - crossfade / 2, crossfade)
      const audio = new CrossingAudio({ ctx, master, enabled: true, spatial: true })
      const shotLength = end - begin
      const phaseSpeed = (shot.phaseOut - shot.phaseIn) / shotLength
      const tickRate = 100
      const firstTick = Math.ceil((begin - crossfade / 2 - .36) * tickRate)
      const stopTick = Math.ceil((end + (last ? 0 : crossfade / 2)) * tickRate)
      for (let tick = firstTick; tick < stopTick; ++tick) {
        time = tick / tickRate
        const elapsed = time - begin
        const heading = .12 * Math.sin(Math.PI * elapsed / shotLength)
        audio.update(shot.id, shot.phaseIn + elapsed * phaseSpeed, 20 * phaseSpeed, heading)
      }
      time = stopTick / tickRate
      audio.stop()
    }

    const rendered = await offline.startRendering()
    const encode = channel => {
      const samples = rendered.getChannelData(channel)
      const bytes = new Uint8Array(samples.buffer, 4 * preRollFrames, 4 * frames)
      let text = ''
      for (let start = 0; start < bytes.length; start += 16384)
        text += String.fromCharCode(...bytes.subarray(start, start + 16384))
      return btoa(text)
    }
    return [encode(0), encode(1)]
  }, { shots, sampleRate, frames })
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
}

const channels = raw.map(encoded => Buffer.from(encoded, 'base64'))
assert.ok(channels.every(channel => channel.length === frames * 4))
const bytesPerFrame = 6
const pcm = Buffer.alloc(44 + frames * bytesPerFrame)
pcm.write('RIFF', 0)
pcm.writeUInt32LE(pcm.length - 8, 4)
pcm.write('WAVEfmt ', 8)
pcm.writeUInt32LE(16, 16)
pcm.writeUInt16LE(1, 20)
pcm.writeUInt16LE(2, 22)
pcm.writeUInt32LE(sampleRate, 24)
pcm.writeUInt32LE(sampleRate * bytesPerFrame, 28)
pcm.writeUInt16LE(bytesPerFrame, 32)
pcm.writeUInt16LE(24, 34)
pcm.write('data', 36)
pcm.writeUInt32LE(frames * bytesPerFrame, 40)

const bodyGain = 7.6
const knee = .42
const ceiling = .80
const fade = (framesIn, seconds) => Math.sin(Math.PI / 2 * Math.min(1, framesIn / (seconds * sampleRate))) ** 2
const db = value => (20 * Math.log10(value)).toFixed(1)
let peak = 0
let leftPrevious = 0
let rightPrevious = 0
let editStep = 0
const levels = shots.map(() => ({ sum: 0, count: 0, peak: 0 }))
const editFrames = shots.slice(1).map(shot => shot.begin * sampleRate)
let shotIndex = 0
for (let frame = 0; frame < frames; ++frame) {
  if (frame === editFrames[shotIndex]) ++shotIndex
  const volume = bodyGain * fade(frame, .20) * fade(frames - 1 - frame, .54)
  let left = channels[0].readFloatLE(frame * 4) * volume
  let right = channels[1].readFloatLE(frame * 4) * volume
  assert.ok(Number.isFinite(left) && Number.isFinite(right))
  const stereoPeak = Math.max(Math.abs(left), Math.abs(right))
  if (stereoPeak > knee) {
    const compressed = knee + (ceiling - knee) * Math.tanh((stereoPeak - knee) / (ceiling - knee))
    const linkedGain = compressed / stereoPeak
    left *= linkedGain
    right *= linkedGain
  }

  const offset = 44 + frame * bytesPerFrame
  pcm.writeIntLE(Math.round(left * 8388607), offset, 3)
  pcm.writeIntLE(Math.round(right * 8388607), offset + 3, 3)
  const framePeak = Math.max(Math.abs(left), Math.abs(right))
  peak = Math.max(peak, framePeak)
  const level = levels[shotIndex]
  level.sum += left * left + right * right
  level.count += 2
  level.peak = Math.max(level.peak, framePeak)
  if (editFrames.some(edit => Math.abs(frame - edit) <= 64))
    editStep = Math.max(editStep, Math.abs(left - leftPrevious), Math.abs(right - rightPrevious))
  leftPrevious = left
  rightPrevious = right
}

assert.ok(peak <= ceiling && editStep < .25, 'Invalid peak or edit discontinuity')
assert.ok(pcm.subarray(44, 50).every(value => value === 0), 'Opening fade must reach silence')
assert.ok(pcm.subarray(-6).every(value => value === 0), 'Closing fade must reach silence')
for (const [index, level] of levels.entries()) {
  const rms = Math.sqrt(level.sum / level.count)
  assert.ok(rms > .04, 'Weak audio in ' + shots[index].id)
  console.log(shots[index].id.padEnd(10), db(rms), 'dBFS RMS', db(level.peak), 'dBFS peak')
}

const directory = new URL('../checks/paths/film/', import.meta.url)
await mkdir(directory, { recursive: true })
await writeFile(new URL('stereo.wav', directory), pcm)
console.log(duration.toFixed(1) + ' s, 48 kHz, stereo PCM24, ' + db(peak) + ' dBFS peak')
