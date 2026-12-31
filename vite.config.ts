import {defineConfig} from 'vite'
import {flightPrograms} from './scripts/webgpu/plugin.mjs'
import {flightOffline} from './scripts/pwa-build.mjs'
// Emit the identical, cacheable ephemeris module for flight and planning.
// This preserves Float64 round trips without carrying a second copy into
// every on-demand forecast worker.
const ephemeris={name:'orbits',test:/solar-vectors\.json$/}
export default defineConfig({
  plugins:[flightPrograms(),flightOffline()],
  worker:{format:'es',rolldownOptions:{output:{codeSplitting:{groups:[ephemeris]}}}},
  base:process.env.PERILUNE_BASE||'/space/',
  build:{
    target:'es2022',chunkSizeWarningLimit:650,
    rolldownOptions:{
      input:{index:'index.html',tour:'tour.html'},
      output:{codeSplitting:{groups:[ephemeris,{name:'shaders',test:/\.(?:frag|vert)\?raw$/},{name:'three',test:/node_modules[\\/]three[\\/]/}]}}
    }
  },
  server:{
    port:5178,strictPort:true,
    fs:{deny:['.env','.env.*','.apikey','**/.git/**','**/research/**','**/raw/**','**/checks/**','**/server/**','**/deploy/**']}
  }
})
