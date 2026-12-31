import { closeSync, openSync, readFileSync, readdirSync, readSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const screenshotName = /^(\d+)(?:[-_\s]+(.+))?\.(png|jpg)$/i
const telemetryName = /^Perilune-(.+)\.csv$/i
const guideName = 'Perilune-pilot-guide.pdf'
const collator = new Intl.Collator('en', { numeric: true, sensitivity: 'base' })

function escapeHtml(value) {
  return value.replace(/[&<>"']/g, character => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[character])
}

function titleFromSlug(slug) {
  const title = slug.replace(/[-_\s]+/g, ' ').trim()
  return title.charAt(0).toUpperCase() + title.slice(1)
}

function relativeUrl(name) {
  return './' + encodeURIComponent(name)
}

function pngSize(path) {
  const header = Buffer.alloc(24)
  const file = openSync(path, 'r')
  try {
    if (readSync(file, header, 0, header.length, 0) !== header.length) return undefined
  } finally {
    closeSync(file)
  }
  if (header.toString('hex', 0, 8) === '89504e470d0a1a0a' && header.toString('ascii', 12, 16) === 'IHDR') {
    return [header.readUInt32BE(16), header.readUInt32BE(20)]
  }
}

function jpegSize(path) {
  const image = readFileSync(path)
  if (image.length < 2 || image.readUInt16BE(0) !== 0xffd8) return undefined

  let offset = 2
  while (offset + 3 < image.length && image[offset] === 0xff) {
    const marker = image[++offset]
    if (marker === 0xff) continue
    offset++
    if (marker === 0xda || marker === 0xd9) break
    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) continue

    const length = image.readUInt16BE(offset)
    if (length < 2 || offset + length > image.length) break
    // The start-of-frame markers carry the dimensions in baseline and progressive JPEGs.
    if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker) && length >= 7) {
      return [image.readUInt16BE(offset + 5), image.readUInt16BE(offset + 3)]
    }
    offset += length
  }
}

const fieldEntry = number => Number(number) >= 355 && Number(number) <= 378
const spacetimeEntry = number => Number(number) >= 381 && Number(number) <= 408
const heighlinerEntry = number => (Number(number) >= 409 && Number(number) <= 438) || (Number(number) >= 493 && Number(number) <= 502)
const imperiumEntry = number => Number(number) >= 439 && Number(number) <= 513

function screenshotCard({ name, number, title, size }) {
  const url = relativeUrl(name)
  const dimensions = size?.every(Boolean) ? ` width="${size[0]}" height="${size[1]}"` : ''
  return `    <li class="shot">
      <a class="card" href="${url}"${title.startsWith('WebGPU Odyssey · ') ? ' data-odyssey' : ''}${title.startsWith('WebGPU Beyond · ') ? ' data-beyond' : ''}${fieldEntry(number) ? ' data-drives' : ''}${spacetimeEntry(number) ? ' data-spacetime' : ''}${heighlinerEntry(number) ? ' data-heighliners' : ''}${imperiumEntry(number) ? ' data-imperium' : ''}>
        <span class="frame"><img src="${url}" alt=""${dimensions} loading="lazy" decoding="async"></span>
        <span class="caption"><span class="number">${number}</span><span class="shot-title">${escapeHtml(title)}</span></span>
      </a>
    </li>`
}

function resourcesDisclosure(resources) {
  if (!resources.length) return ''
  return `      <details class="resources">
        <summary>Resources</summary>
        <ul class="resource-list">
${resources.map(({ name, title, type }) => `          <li><a href="${relativeUrl(name)}"><span>${escapeHtml(title)}</span><span class="file-type">${type}</span></a></li>`).join('\n')}
        </ul>
      </details>`
}

function galleryPage(screenshots, resources) {
  const nativeShots = screenshots.filter(entry => /\bWebGPU\b/i.test(entry.title)).length
  const driveShots = screenshots.filter(entry => fieldEntry(entry.number)).length
  const dawnShots = screenshots.filter(entry => entry.title.startsWith('WebGPU Odyssey · ')).length
  const beyondShots = screenshots.filter(entry => entry.title.startsWith('WebGPU Beyond · ')).length
  const spacetimeShots = screenshots.filter(entry => spacetimeEntry(entry.number)).length
  const heighlinerShots = screenshots.filter(entry => heighlinerEntry(entry.number)).length
  const imperiumShots = screenshots.filter(entry => imperiumEntry(entry.number)).length
  const films = resources.filter(entry => entry.type === 'MP4')
  const highlights = films.map(f => `<a href="${relativeUrl(f.name)}">Play ${escapeHtml(f.title)} · ${f.seconds} s</a>`).join('')
  const filters = [['odyssey', 'A second sun', dawnShots], ['imperium', 'Worlds of Dune', imperiumShots], ['heighliners', 'Heighliners', heighlinerShots], ['spacetime', 'Spacetime', spacetimeShots], ['drives', 'Field drives', driveShots], ['beyond', 'Beyond', beyondShots], ['native', 'WebGPU', nativeShots]]
    .filter(([, , n]) => n)
    .map(([id, label, n]) => `<button hidden id="${id}" aria-pressed="false" aria-controls="screenshots">${label} · ${n} frames</button>`).join('')
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Perilune · Flight gallery</title>
<style>
  :root {
    color-scheme: dark;
    --base: #070e18;
    --panel: #0c1826;
    --line: #2b3c50;
    --ice: #a9efff;
    --text: #eff7ff;
    --muted: #a9bacc;
    --edge: clamp(1rem, 4vw, 4.5rem);
    --mono: ui-monospace, "Cascadia Mono", "SFMono-Regular", Consolas, monospace;
    font: 16px/1.5 system-ui, sans-serif;
    background: var(--base);
    color: var(--text);
  }
  * { box-sizing: border-box; }
  [hidden] { display: none !important; }
  body {
    min-height: 100vh;
    margin: 0;
    background: radial-gradient(ellipse 75rem 29rem at 18% 0, #162e47, transparent 82%);
  }
  h1, h2, p { margin: 0; }
  a { color: inherit; }
  button, input { font: inherit; color: inherit; }
  button, summary { cursor: pointer; }
  :focus-visible { outline: 2px solid var(--ice); outline-offset: 3px; }
  .shell { max-width: 100rem; padding-inline: var(--edge); margin-inline: auto; }
  .masthead { padding-block: clamp(2.5rem, 6vw, 5rem) clamp(1.75rem, 4vw, 3.2rem); }
  .brand {
    display: flex;
    gap: .75rem;
    align-items: center;
    color: var(--ice);
    font: 650 .82rem/1.3 var(--mono);
    letter-spacing: .24em;
    text-transform: uppercase;
  }
  .brand::before { content: ""; width: 1.5rem; border-top: 1px solid currentColor; }
  h1 {
    margin: .4rem 0 0 -.055em;
    font-size: clamp(2.75rem, 7vw, 6.25rem);
    font-weight: 580;
    letter-spacing: -.065em;
    line-height: 1.05;
  }
  main { padding-bottom: clamp(2rem, 5vw, 5rem); }
  .toolbar {
    display: grid;
    grid-template-columns: minmax(0, 22rem) 1fr auto;
    align-items: center;
    gap: .65rem 1rem;
    border-block-start: 1px solid var(--line);
    padding-block: .9rem 1.1rem;
  }
  .search { grid-column: 1; position: relative; }
  .search::before, .search::after {
    content: "";
    position: absolute;
    pointer-events: none;
    color: var(--muted);
  }
  .search::before { border: 1.5px solid; border-radius: 50%; width: .68rem; height: .68rem; top: .88rem; left: .95rem; }
  .search::after { border-top: 1.5px solid; width: .36rem; top: 1.53rem; left: 1.47rem; transform: rotate(45deg); }
  .visually-hidden {
    position: absolute;
    width: 1px;
    height: 1px;
    padding: 0;
    margin: -1px;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
  }
  #search {
    background: #0a1623;
    border: 1px solid var(--line);
    border-radius: .5rem;
    width: 100%;
    min-height: 2.75rem;
    padding: .5rem .75rem .5rem 2.5rem;
  }
  #search::placeholder { color: var(--muted); opacity: 1; }
  #count {
    grid-column: 2;
    color: var(--muted);
    font: .78rem/1.4 var(--mono);
  }
  .search[hidden] + #count { grid-column: 1 / 3; }
  .resources { grid-column: 3; position: relative; justify-self: end; }
  .resources summary, .viewer-controls a, .viewer-controls button, .close, .highlights > * {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: .65rem;
    min-height: 2.75rem;
    padding: .45rem .8rem;
    border: 1px solid var(--line);
    border-radius: .5rem;
    background: var(--panel);
    color: var(--text);
    font-size: .88rem;
    font-weight: 550;
    text-decoration: none;
  }
  .highlights { display: flex; flex-wrap: wrap; gap: .6rem; margin-top: 1.4rem; }
  .highlights:empty { display: none; }
  .highlights > *:hover, .highlights [aria-pressed="true"] { border-color: var(--ice); color: var(--ice); }
  .highlights > a::before { content: ''; width: 0; border-block: .34rem solid transparent; border-left: .52rem solid var(--ice); }
  .resources summary::-webkit-details-marker { display: none; }
  .resources summary::after {
    content: "";
    width: .45rem;
    height: .45rem;
    border-right: 1px solid var(--ice);
    border-bottom: 1px solid var(--ice);
    transform: translateY(-.1rem) rotate(45deg);
  }
  .resources[open] summary::after { transform: translateY(.1rem) rotate(225deg); }
  .resource-list {
    position: absolute;
    z-index: 1;
    top: calc(100% + .5rem);
    right: 0;
    width: min(21rem, calc(100vw - 2 * var(--edge)));
    max-height: 52vh;
    overflow: auto;
    border: 1px solid var(--line);
    border-radius: .65rem;
    background: #101f30;
    box-shadow: 0 1rem 2.5rem #0008;
    margin: 0;
    padding: .35rem;
    list-style: none;
  }
  .resource-list a {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: .8rem;
    padding: .6rem .65rem;
    border-radius: .35rem;
    text-decoration: none;
    overflow-wrap: anywhere;
  }
  .resource-list a:focus-visible { outline-offset: -2px; }
  .file-type, .number { color: var(--ice); font: .75rem/1.3 var(--mono); }
  .grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(min(100%, 18rem), 1fr));
    gap: clamp(.85rem, 1.6vw, 1.5rem);
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .shot { display: flex; min-width: 0; }
  .card {
    display: flex;
    flex-direction: column;
    width: 100%;
    min-width: 0;
    overflow: hidden;
    background: var(--panel);
    border: 1px solid var(--line);
    border-radius: .65rem;
    text-decoration: none;
  }
  .card:focus-visible { outline-offset: -2px; }
  .frame { display: block; aspect-ratio: 16/9; overflow: hidden; background: #050b12; }
  .frame img { display: block; width: 100%; height: 100%; object-fit: contain; }
  .caption {
    display: flex;
    flex: 1;
    gap: .75rem;
    align-items: baseline;
    min-height: 3rem;
    padding: .72rem .85rem;
    border-top: 1px solid var(--line);
  }
  .number { min-width: 2.15em; }
  .shot-title { font-size: .95rem; font-weight: 570; overflow-wrap: anywhere; }
  #empty { padding: 1rem 0; color: var(--muted); }
  #viewer {
    width: min(94vw, 78rem);
    max-width: none;
    max-height: 94vh;
    max-height: 94dvh;
    padding: 0;
    border: 1px solid var(--line);
    border-radius: .8rem;
    background: var(--panel);
    color: var(--text);
    box-shadow: 0 1.5rem 5rem #000a;
  }
  #viewer::backdrop { background: #02070ee8; }
  .viewer-bar, .viewer-controls {
    display: flex;
    align-items: center;
    justify-content: space-between;
    flex-wrap: wrap;
    gap: .6rem;
    padding: .65rem .85rem;
  }
  .viewer-bar { flex-wrap: nowrap; }
  .viewer-bar h2 { min-width: 0; font-size: clamp(1rem, 3vw, 1.25rem); overflow-wrap: anywhere; }
  .viewer-frame { height: min(65vh, 48rem); height: min(65dvh, 48rem); background: #03070d; }
  #viewer-image { display: block; width: 100%; height: 100%; object-fit: contain; }
  .viewer-steps { display: flex; align-items: center; gap: .4rem; }
  .viewer-controls button[aria-disabled="true"] { color: var(--muted); opacity: .65; cursor: default; }
  #viewer-position { min-width: 4.25rem; text-align: center; color: var(--muted); font: .72rem var(--mono); }
  @media (hover: hover) {
    .card:hover, .resources summary:hover, .viewer-controls a:hover, .viewer-controls button:not([aria-disabled="true"]):hover, .close:hover {
      border-color: #63839c;
      background: #172a3d;
      color: var(--ice);
    }
    .resource-list a:hover { background: #1b3045; color: var(--ice); }
  }
  @media (max-width: 36rem) {
    .toolbar { grid-template-columns: minmax(0, 1fr) auto; }
    .search { grid-column: 1 / -1; }
    #count, .search[hidden] + #count { grid-column: 1; }
    .resources { grid-column: 2; }
  }
  @media (max-height: 32rem) {
    .viewer-frame { height: 54vh; height: 54dvh; }
  }
</style>
</head>
<body>
  <header class="shell masthead">
    <p class="brand">Perilune</p>
    <h1>Flight gallery</h1>
    ${highlights || filters ? `<div class="highlights">${highlights}${filters}</div>` : ''}
  </header>
  <main class="shell">
    <div class="toolbar">
      <div class="search" role="search" hidden>
        <label class="visually-hidden" for="search">Search by title or number</label>
        <input id="search" type="search" placeholder="Search by title or number" autocomplete="off" spellcheck="false" aria-controls="screenshots">
      </div>
      <p id="count" role="status">${screenshots.length} ${screenshots.length === 1 ? 'screenshot' : 'screenshots'}</p>
${resourcesDisclosure(resources)}
    </div>
    <p id="empty"${screenshots.length ? ' hidden' : ''}>${screenshots.length ? 'No screenshots match your search.' : 'No screenshots available.'}</p>
    <ul class="grid" id="screenshots" aria-label="Screenshots" role="list">
${screenshots.map(screenshotCard).join('\n')}
    </ul>
  </main>
  <dialog id="viewer" aria-labelledby="viewer-title">
    <div class="viewer-bar">
      <h2 id="viewer-title"></h2>
      <form method="dialog"><button class="close" autofocus>Close</button></form>
    </div>
    <div class="viewer-frame"><img id="viewer-image" alt=""></div>
    <div class="viewer-controls">
      <div class="viewer-steps">
        <button id="previous" type="button" aria-keyshortcuts="ArrowLeft">Previous</button>
        <p id="viewer-position" role="status"></p>
        <button id="next" type="button" aria-keyshortcuts="ArrowRight">Next</button>
      </div>
      <a id="original">Open original</a>
    </div>
  </dialog>
  <script>
    const search = document.querySelector('#search');
    const count = document.querySelector('#count');
    const empty = document.querySelector('#empty');
    const gallery = document.querySelector('#screenshots');
    const native = document.querySelector('#native');
    const beyond = document.querySelector('#beyond');
    const drives = document.querySelector('#drives');
    const spacetime = document.querySelector('#spacetime');
    const odyssey = document.querySelector('#odyssey');
    const imperium = document.querySelector('#imperium');
    const heighliners = document.querySelector('#heighliners');
    const active = control => control?.getAttribute('aria-pressed') === 'true';
    const cards = Array.from(gallery.querySelectorAll('.card'));
    const normalise = text => text.toLowerCase().normalize('NFKD').replace(/\\p{Mark}+/gu, '').replace(/[^\\p{Letter}\\p{Number}]+/gu, ' ').trim();
    const numberKey = text => text.replace(/^0+(?=\\d)/, '');
    const searchEntries = cards.map(card => ({
      title: normalise(card.querySelector('.shot-title').textContent),
      number: numberKey(card.querySelector('.number').textContent),
    }));
    let visible = cards;

    function filter() {
      const terms = normalise(search.value).split(' ').filter(Boolean).map(text => ({ text, number: numberKey(text) }));
      visible = cards.filter((card, index) => {
        const { title, number } = searchEntries[index];
        const outsideSubset = (active(native) && !title.split(' ').includes('webgpu'))
          || (active(beyond) && !card.hasAttribute('data-beyond'))
          || (active(drives) && !card.hasAttribute('data-drives'))
          || (active(spacetime) && !card.hasAttribute('data-spacetime'))
          || (active(odyssey) && !card.hasAttribute('data-odyssey'))
          || (active(imperium) && !card.hasAttribute('data-imperium'))
          || (active(heighliners) && !card.hasAttribute('data-heighliners'));
        if (outsideSubset) {
          card.parentElement.hidden = true;
          return false;
        }
        const match = terms.every(term => title.includes(term.text) || number === term.number);
        card.parentElement.hidden = !match;
        return match;
      });
      count.textContent = visible.length + (visible.length === 1 ? ' screenshot' : ' screenshots');
      empty.hidden = visible.length > 0;
    }

    if (cards.length) {
      const subsets = [odyssey, imperium, heighliners, spacetime, native, beyond, drives].filter(Boolean);
      for (const control of subsets) {
        control.hidden = false;
        control.addEventListener('click', () => {
          const enable = !active(control);
          for (const other of subsets) other.setAttribute('aria-pressed', String(enable && control === other));
          filter();
        });
      }
      search.closest('.search').hidden = false;
      search.addEventListener('input', filter);
      if (search.value) filter();
    }

    const viewer = document.querySelector('#viewer');
    const viewerTitle = document.querySelector('#viewer-title');
    const viewerImage = document.querySelector('#viewer-image');
    const viewerFrame = viewerImage.parentElement;
    const viewerPosition = document.querySelector('#viewer-position');
    const original = document.querySelector('#original');
    const previous = document.querySelector('#previous');
    const next = document.querySelector('#next');
    let activeIndex = -1;
    let origin;
    let swipe;

    function showScreenshot(index) {
      if (index < 0 || index >= visible.length) return;
      activeIndex = index;
      const card = visible[index];
      const title = card.querySelector('.shot-title').textContent;
      const url = card.getAttribute('href');
      viewerTitle.textContent = title;
      viewerImage.alt = title;
      viewerImage.src = url;
      original.href = url;
      viewerPosition.textContent = (index + 1) + ' / ' + visible.length;
      previous.setAttribute('aria-disabled', index === 0);
      next.setAttribute('aria-disabled', index === visible.length - 1);
    }

    if (typeof viewer.showModal === 'function') {
      gallery.addEventListener('click', event => {
        if (event.defaultPrevented || event.button || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
        const card = event.target.closest('.card');
        if (!card) return;
        event.preventDefault();
        origin = card;
        showScreenshot(visible.indexOf(card));
        viewer.showModal();
      });
      previous.addEventListener('click', () => showScreenshot(activeIndex - 1));
      next.addEventListener('click', () => showScreenshot(activeIndex + 1));
      // Passive listeners leave vertical scrolling and pinch zoom to the browser.
      viewer.addEventListener('touchstart', event => {
        swipe = undefined;
        if (event.touches.length !== 1 || !viewerFrame.contains(event.target) || (window.visualViewport?.scale ?? 1) > 1.05) return;
        const touch = event.touches[0];
        swipe = { id: touch.identifier, x: touch.clientX, y: touch.clientY };
      }, { passive: true });
      viewer.addEventListener('touchmove', event => {
        if (!swipe) return;
        const touch = event.touches[0];
        const vertical = Math.abs(touch.clientY - swipe.y);
        if (event.touches.length !== 1 || (vertical > 24 && vertical > Math.abs(touch.clientX - swipe.x))) swipe = undefined;
      }, { passive: true });
      viewer.addEventListener('touchend', event => {
        const start = swipe;
        swipe = undefined;
        const touch = event.changedTouches[0];
        if (!start || event.touches.length || touch.identifier !== start.id) return;
        const horizontal = touch.clientX - start.x;
        const vertical = touch.clientY - start.y;
        if (Math.abs(horizontal) >= 54 && Math.abs(horizontal) > Math.abs(vertical) * 1.5) {
          showScreenshot(activeIndex + (horizontal < 0 ? 1 : -1));
        }
      }, { passive: true });
      viewer.addEventListener('touchcancel', () => { swipe = undefined; }, { passive: true });
      viewer.addEventListener('keydown', event => {
        if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
        if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
          event.preventDefault();
          showScreenshot(activeIndex + (event.key === 'ArrowLeft' ? -1 : 1));
        }
      });
      viewer.addEventListener('close', () => {
        swipe = undefined;
        viewerImage.removeAttribute('src');
        origin?.focus({ preventScroll: true });
      });
    }
  </script>
</body>
</html>
`
}

function generate(input, output) {
  const screenshots = []
  const resources = []
  let guide

  for (const entry of readdirSync(input, { withFileTypes: true })) {
    if (!entry.isFile()) continue
    const { name } = entry
    const screenshot = name.match(screenshotName)
    const telemetry = name.match(telemetryName)

    if (screenshot) {
      const [, number, slug, extension] = screenshot
      const path = join(input, name)
      const size = extension.toLowerCase() === 'png' ? pngSize(path) : jpegSize(path)
      screenshots.push({ name, number, title: titleFromSlug(slug ?? '').replace(/^WebGPU (Beyond|Odyssey) series /, 'WebGPU $1 · ').replace(/Enterprise D\b/g, 'Enterprise-D') || `Screenshot ${number}`, size })
    } else if (telemetry) {
      resources.push({ name, title: titleFromSlug(telemetry[1]), type: 'CSV' })
    } else if (name === guideName) {
      guide = { name, title: 'Pilot guide', type: 'PDF' }
    } else if (name === 'Perilune-Spacetime-chart.pdf') {
      resources.push({ name, title: 'Spacetime flight chart · 16 pilot links', type: 'PDF' })
    } else if (name === 'Perilune-Imperium-field-guide.pdf') {
      resources.push({ name, title: 'Worlds of Dune · 240 destinations', type: 'PDF' })
    } else if (name === 'Perilune-Heighliners-chart.pdf') {
      resources.push({ name, title: 'Heighliner flight chart · 248 stations', type: 'PDF' })
    } else if (name === 'Perilune-hull-audit.pdf') {
      resources.push({ name, title: 'Hull inspection report', type: 'PDF' })
    } else if (name === 'Perilune-fleet-inspection.html') {
      resources.push({ name, title: 'Interactive fleet inspection', type: 'HTML' })
    } else if (name === 'Perilune-Maximum-warp.mp4') {
      resources.push({ name, title: 'Maximum warp', type: 'MP4', seconds: 14 })
    } else if (name === 'Perilune-Maximum-warp.en.vtt') {
      resources.push({ name, title: 'Maximum warp captions', type: 'VTT' })
    } else if (name === 'Perilune-Lyra-comparison.mp4') {
      resources.push({ name, title: 'Lyra before and after', type: 'MP4', seconds: 7 })
    } else if (name === 'Perilune-Field-drives.mp4') {
      resources.push({ name, title: 'Field drives', type: 'MP4', seconds: 14 })
    } else if (name === 'Perilune-Field-drives.en.vtt') {
      resources.push({ name, title: 'Field drives captions', type: 'VTT' })
    } else if (name === 'Perilune-Second-Sun.pdf') {
      resources.push({ name, title: 'A second sun · Flight card', type: 'PDF' })
    } else if (name === 'Perilune-Second-Sun.mp4') {
      resources.push({ name, title: 'A second sun', type: 'MP4', seconds: 96 })
    } else if (name === 'Perilune-Second-Sun.en.vtt') {
      resources.push({ name, title: 'A second sun captions', type: 'VTT' })
    } else if (name === 'Perilune-Spacetime.mp4') {
      resources.push({ name, title: 'Spacetime', type: 'MP4', seconds: 20 })
    } else if (name === 'Perilune-Spacetime.en.vtt') {
      resources.push({ name, title: 'Spacetime captions', type: 'VTT' })
    } else if (name === 'Perilune-Wormsign.mp4') {
      resources.push({ name, title: 'Wormsign', type: 'MP4', seconds: 31 })
    } else if (name === 'Perilune-Wormsign.en.vtt') {
      resources.push({ name, title: 'Wormsign captions', type: 'VTT' })
    } else if (name === 'Perilune-Open-Flight.mp4') {
      resources.push({ name, title: 'Open Flight', type: 'MP4', seconds: 13.5 })
    } else if (name === 'Perilune-Open-Flight.en.vtt') {
      resources.push({ name, title: 'Open Flight captions', type: 'VTT' })
    } else if (name === 'Perilune-Kite.mp4') {
      resources.push({ name, title: 'Kite liftoff', type: 'MP4', seconds: 6 })
    } else if (name === 'Perilune-Imperium.mp4') {
      resources.push({ name, title: 'Worlds of Dune', type: 'MP4', seconds: 32 })
    } else if (name === 'Perilune-Imperium.en.vtt') {
      resources.push({ name, title: 'Worlds of Dune captions', type: 'VTT' })
    } else if (name === 'Perilune-Heighliners.mp4') {
      resources.push({ name, title: 'Heighliners', type: 'MP4', seconds: 20 })
    } else if (name === 'Perilune-Heighliners.en.vtt') {
      resources.push({ name, title: 'Heighliners captions', type: 'VTT' })
    } else if (name === 'Perilune-Spacetime-pilot.mp4') {
      resources.push({ name, title: 'Manual flight', type: 'MP4', seconds: 6 })
    } else if (name === 'Perilune-Spacetime-pilot.en.vtt') {
      resources.push({ name, title: 'Manual flight captions', type: 'VTT' })
    } else if (name === 'Aurora-WebGPU-comparison.mp4') {
      resources.push({ name, title: 'Aurora before and after', type: 'MP4', seconds: 6 })
    } else if (name === 'Perilune-Beyond.mp4') {
      resources.push({ name, title: 'Beyond', type: 'MP4', seconds: 42 })
    } else if (name === 'Perilune-Beyond.en.vtt') {
      resources.push({ name, title: 'Beyond captions', type: 'VTT' })
    } else if (name === 'Perilune-WebGPU.mp4') {
      resources.push({ name, title: 'Passage', type: 'MP4', seconds: 18 })
    } else if (name === 'Perilune-WebGPU.en.vtt') {
      resources.push({ name, title: 'Passage captions', type: 'VTT' })
    }
  }

  screenshots.sort((left, right) => collator.compare(left.number, right.number) || collator.compare(left.name, right.name))
  resources.sort((left, right) => collator.compare(left.title, right.title))
  if (guide) resources.unshift(guide)
  writeFileSync(output, galleryPage(screenshots, resources))
}

const [, , input, output, ...extra] = process.argv
if (!input || !output || extra.length) {
  console.error('Usage: node scripts/gallery-index.mjs /path/to/Perilune /output/index.html')
  process.exitCode = 1
} else {
  try {
    generate(input, output)
  } catch (error) {
    console.error(`Could not generate the flight gallery: ${error.message}`)
    process.exitCode = 1
  }
}
