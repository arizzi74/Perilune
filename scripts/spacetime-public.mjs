// Exercise the public Spacetime controls with the real input devices and renderer.
// Run with TEST_BASE to stage or --local for the running Vite server on port 5178.
// WEBGL=1 selects WebGL 2 and MOBILE=1 uses Chromium's native touch input.
// Add --photo to check a downloaded PNG or --jump to fly the selected Earth–Moon jump.
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {pilot} from './browser.mjs'
import sharp from 'sharp'

const flags = process.argv.slice(2)
assert.ok(flags.every(flag => ['--local', '--photo', '--jump', '--axis'].includes(flag)),
  'Usage: node scripts/spacetime-public.mjs [--local] [--photo] [--jump] [--axis]')
const mobile = process.env.MOBILE === '1'
const webgl = process.env.WEBGL === '1'
assert.ok(!mobile || process.env.TEST_ENGINE !== 'webkit', 'MOBILE=1 needs Chromium for native held touch input')

process.env.OPTICS = webgl ? 'cinema' : 'ultra'
process.env.SILENT = '1'
const {p, browser, context, base, errors} = await pilot({
  width: mobile ? 390 : 980, height: mobile ? 844 : 600,
  touch: mobile, quality: 'low', local: flags.includes('--local'),
})
p.setDefaultTimeout(280000)
p.setDefaultNavigationTimeout(280000)

const renderer = webgl ? 'webgl' : 'webgpu'
const panel = '#spacetime[open]'
const throttle = `${panel} .stx-pilot-data strong`
const course = `${panel} .stx-percent`
const direction = `${panel} .stx-pointer`
const location = '#location-name'
const control = action => `${panel} [data-st="${action}"]`
const read = selector => p.locator(selector).textContent()
const waitText = (selector, text) => p.waitForFunction(({selector, text}) =>
  document.querySelector(selector)?.textContent?.trim() === text, {selector, text}, {polling: 100})

async function press(selector) {
  const target = p.locator(selector).filter({visible: true}).first()
  await target.waitFor()
  // The software renderer can delay Playwright's frame-based stability checks.
  if (mobile) await target.tap({force: true})
  else await target.click({force: true})
}

async function heldKey(key, observe) {
  await p.keyboard.down(key)
  try { await observe() }
  finally { await p.keyboard.up(key) }
}

async function heldTouch(touch, selector, across, observe) {
  const target = p.locator(selector)
  await target.waitFor()
  const box = await target.boundingBox()
  assert.ok(box, `No touch target at ${selector}`)
  const point = {x: box.x + box.width * across, y: box.y + box.height * .5}
  await touch.send('Input.dispatchTouchEvent', {type: 'touchStart', touchPoints: [point]})
  try { await observe() }
  finally { await touch.send('Input.dispatchTouchEvent', {type: 'touchEnd', touchPoints: []}) }
}

async function expectJourney(id, title, piloting = false) {
  const mode = piloting ? '.stx-pilot' : ':not(.stx-pilot)'
  const scene = p.locator(`${panel}${mode}[data-journey="${id}"][data-renderer="${renderer}"][data-ready="true"]`)
  await scene.waitFor()
  assert.equal(await scene.locator('#stx-title').textContent(), title)
}

async function exerciseHelm() {
  const touch = mobile ? await context.newCDPSession(p) : null
  try {
    await waitText(throttle, '0%')
    const pointer = p.locator(direction)
    const initialHeading = await pointer.evaluate(node => node.style.transform)
    const watchSteering = () => p.waitForFunction(({selector, initialHeading}) => {
      const heading = document.querySelector(selector)?.style.transform
      return heading && heading !== initialHeading
    }, {selector: direction, initialHeading}, {polling: 100})
    if (touch) await heldTouch(touch, `${panel} .stx-stick`, .77, watchSteering)
    else {
      await p.locator(`${panel} .stx-sky`).focus()
      await heldKey('l', watchSteering)
    }
    await press(control('center'))

    const initialProgress = Number.parseInt(await read(course), 10)
    assert.ok(Number.isFinite(initialProgress), 'Missing initial course progress')
    const watchThrust = async () => {
      if (touch) await p.locator(`${panel} .stx-boost.stx-pressed`).waitFor()
      await waitText(throttle, '+100%')
      await p.waitForFunction(({selector, initialProgress}) =>
        Number.parseInt(document.querySelector(selector)?.textContent, 10) >= initialProgress + 2,
      {selector: course, initialProgress}, {polling: 100})
    }
    if (touch) await heldTouch(touch, `${panel} .stx-boost`, .50, watchThrust)
    else await heldKey('Space', watchThrust)
    await waitText(throttle, '0%')
    if (touch) await p.locator(`${panel} .stx-boost.stx-pressed`).waitFor({state: 'detached'})
    console.log('Steering, held thrust, course progress and release OK.')
  } finally {
    await touch?.detach()
  }
}

async function checkPhoto() {
  const [download] = await Promise.all([p.waitForEvent('download'), press(control('photo'))])
  assert.match(download.suggestedFilename(), /^Perilune-bridge-\d+\.png$/)
  assert.equal(await download.failure(), null)
  const png = await readFile(await download.path())
  assert.equal(png.toString('hex', 0, 8), '89504e470d0a1a0a')
  assert.ok(png.readUInt32BE(16) > 0 && png.readUInt32BE(20) > 0)
  const {channels}=await sharp(png).stats()
  assert.ok(channels.slice(0,3).some(c=>c.stdev>6),'Empty photo')
  console.log('Spacetime PNG download OK.')
}

async function openCatalog() {
  await press(control('index'))
  await p.locator(`${panel} .stx-board[role="dialog"]`).waitFor()
  assert.equal(await p.locator(`${panel} .stx-card`).count(), 16)
}

try {
  const url = new URL(base)
  for (const [key, value] of Object.entries({
    vehicle: 'lyra', renderer: webgl ? 'cinema' : 'webgpu', quality: 'low',
    spacetime: 'bridge', pilot: '1', at: '.42',
  })) url.searchParams.set(key, value)
  const response = await p.goto(url.href, {waitUntil: 'domcontentloaded'})
  assert.equal(response?.status(), 200)
  await p.locator('#boot').waitFor({state: 'detached'})
  await expectJourney('bridge', 'Through the wormhole', true)
  console.log(response.url(), webgl ? 'WebGL 2' : 'WebGPU', mobile ? 'mobile touch' : 'desktop keyboard')
  await exerciseHelm()

  await press(control('pilot'))
  await expectJourney('bridge', 'Through the wormhole')
  await p.locator(`${panel} .stx-instruments`).waitFor({state: 'hidden'})
  await press(control('apply'))
  await p.locator(`${control('apply')}[aria-pressed="true"]`).waitFor()
  assert.equal((await read(control('apply'))).trim(), 'Used for jumps')
  if (flags.includes('--photo')) await checkPhoto()

  await press(control('leave'))
  await p.locator('#spacetime').waitFor({state: 'detached'})
  await waitText(location, 'Earth orbit')
  const elapsed = await read('#elapsed')
  await p.waitForFunction(elapsed => document.querySelector('#elapsed')?.textContent !== elapsed, elapsed, {polling: 100})
  if (flags.includes('--jump')) {
    await press('#course-buttons [data-action="warp"]')
    await waitText(location, 'Jump in progress')
    await waitText(location, 'Moon orbit')
    console.log('Earth–Moon jump completed with the selected visual.')
  }

  await press('#view-switch [data-action="spacetime"]')
  await expectJourney('bridge', 'Through the wormhole')
  await openCatalog()
  await p.locator(`${control('open/bridge')}[aria-current="true"] .stx-fitted`).waitFor()
  await press(control('open/hypercube'))
  await expectJourney('hypercube', 'The fourth axis')
  if(flags.includes('--axis')){
    await press(control('pilot'))
    await expectJourney('hypercube','The fourth axis',true)
    const axis=p.locator(panel+' .stx-axis input')
    await axis.waitFor()
    const progress=await read(course)
    const moved=()=>p.waitForFunction(()=>Number(document.querySelector('.stx-axis input').value)>5,null,{polling:100})
    if(mobile){
      const box=await axis.boundingBox()
      assert.ok(box)
      await p.touchscreen.tap(box.x+.82*box.width,box.y+.5*box.height)
      await moved()
    }else{
      await p.locator(panel+' .stx-sky').focus()
      await heldKey('BracketRight',moved)
    }
    assert.equal(await read(course),progress)
    await press(panel+' .stx-deck [data-st="center"]')
    await waitText(panel+' .stx-axis output','0')
    await press(control('pilot'))
    console.log('The fourth-axis control moves and recenters without advancing the course.')
  }
  await openCatalog()
  await p.locator(`${control('open/hypercube')}[aria-current="true"]`).waitFor()
  await press(control('open/foam'))
  await expectJourney('foam', 'Quantum foam')
  await press(control('leave'))
  await p.locator('#spacetime').waitFor({state: 'detached'})
  await waitText(location, flags.includes('--jump') ? 'Moon orbit' : 'Earth orbit')
  assert.deepEqual(errors, [])
  console.log('Guided mode, jump selection, navigation, and the 16-journey catalog OK.')
} finally {
  await browser.close()
}
