import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {test} from 'node:test'
import {fileURLToPath} from 'node:url'

const helper = fileURLToPath(new URL('../deploy/previous-assets.mjs', import.meta.url))

test('keeps the previous pages and their reachable Vite assets for one release', t => {
  const release = mkdtempSync(fileURLToPath(new URL('.previous-assets-', import.meta.url)))
  t.after(() => rmSync(release, {recursive: true, force: true}))
  const assets = join(release, 'assets')
  mkdirSync(assets)

  const write = (file: string, content = '') => writeFileSync(join(release, file), content)
  const list = () => execFileSync(process.execPath, [helper, release], {encoding: 'utf8'})
    .split('\n').filter(Boolean).sort()

  write('index.html', '<script type="module" src="/space/assets/index-aaaaaaa1.js"></script>')
  write('tour.html', '<link rel="stylesheet" href="/space/assets/tour-bbbbbbb1.css">')
  write('assets/index-aaaaaaa1.js', [
    'const deps = ["assets/bridge-ccccccc1.css"];',
    'import(`./bridge-ccccccc1.js`);',
    'new Worker(new URL(`/space/assets/burn.worker-ddddddd1.js`, import.meta.url));',
    'new URL(`/space/assets/linked-ooooooo1.js`, import.meta.url);',
    'new URL(`../assets/foreign-ppppppp1.js`, import.meta.url);',
    'new URL(`https://test.example/assets/foreign-ppppppp1.js`, import.meta.url);',
    'new URL(`/space/assets/unhashed.js`, import.meta.url);',
  ].join('\n'))
  write('assets/bridge-ccccccc1.js', 'import "./index-aaaaaaa1.js"; export * from "./three-eeeeeee1.js";')
  write('assets/burn.worker-ddddddd1.js', 'import "./orbits-fffffff1.js";')
  write('assets/bridge-ccccccc1.css', '@font-face{src:url(/space/assets/font-ggggggg1.woff2)}')
  write('assets/tour-bbbbbbb1.css', '@import "./layers-hhhhhhh1.css";')
  for (const file of [
    'three-eeeeeee1.js', 'orbits-fffffff1.js', 'font-ggggggg1.woff2', 'layers-hhhhhhh1.css',
    'index-aaaaaaa0.js', 'burn.worker-ddddddd0.js', 'foreign-ppppppp1.js', 'unhashed.js',
  ]) write(`assets/${file}`)
  symlinkSync('foreign-ppppppp1.js', join(assets, 'linked-ooooooo1.js'))

  assert.deepEqual(list(), [
    'bridge-ccccccc1.css', 'bridge-ccccccc1.js', 'burn.worker-ddddddd1.js', 'font-ggggggg1.woff2',
    'index-aaaaaaa1.js', 'layers-hhhhhhh1.css', 'orbits-fffffff1.js', 'three-eeeeeee1.js',
    'tour-bbbbbbb1.css',
  ])

  // The next release's HTML becomes the only starting point. The older
  // files still on disk cannot keep their dependencies alive.
  write('index.html', '<script type="module" src="/space/assets/index-aaaaaaa2.js"></script>')
  write('assets/index-aaaaaaa2.js')
  assert.deepEqual(list(), ['index-aaaaaaa2.js', 'layers-hhhhhhh1.css', 'tour-bbbbbbb1.css'])
})
