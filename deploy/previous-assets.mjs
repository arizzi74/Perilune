import {lstatSync, readFileSync} from 'node:fs'
import {join} from 'node:path'

const previous = process.argv[2]
const assets = join(previous, 'assets')
const stat = path => lstatSync(path, {throwIfNoEntry: false})

// Vite emits quoted URLs in HTML and JS, and may leave CSS url() unquoted.
// Match only flat asset names with Vite's eight-character hash.
const reference = /(?:["'`]|\(\s*)(?:(?:\/space\/|\/|\.\/)?assets\/|\.\/)?([A-Za-z0-9][A-Za-z0-9._-]*-[A-Za-z0-9_-]{8}\.(?:js|css|bin|woff2?))(?=["'`]|\s*\))/g

if (stat(assets)?.isDirectory()) {
  // Start at the HTML entry points so files carried over by earlier
  // releases cannot extend the retention window on their own.
  const pending = ['index.html', 'tour.html'].map(file => join(previous, file))
  const reachable = new Set()
  while (pending.length > 0) {
    const source = pending.pop()
    if (!stat(source)?.isFile()) continue
    for (const [, name] of readFileSync(source, 'utf8').matchAll(reference)) {
      const asset = join(assets, name)
      if (reachable.has(name) || !stat(asset)?.isFile()) continue
      reachable.add(name)
      if (/\.(?:js|css)$/.test(name)) pending.push(asset)
    }
  }
  for (const name of reachable) console.log(name)
}
