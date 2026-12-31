import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {setEarthHeights,setLunarHeights,setWaterMask} from '../src/sim/terrain'

// Headless mission checks must use the same height fields as the browser.
setEarthHeights(gunzipSync(readFileSync('public/maps/etopo.gz')))
setLunarHeights(readFileSync('public/maps/lola.bin'))
setWaterMask(readFileSync('public/maps/coast.bin'))
