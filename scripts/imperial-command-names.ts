// The voice service ships plain JavaScript with no simulator dependencies.
// Rebuild its small index after naming a new world or landing site.
import {writeFileSync} from 'node:fs'
import {imperiumWorlds} from '../src/imperium/worlds'

const rows=imperiumWorlds.map(({id,name,site,aliases})=>JSON.stringify([id,name,site,...aliases]))
writeFileSync(new URL('../src/shared/imperial-names.mjs',import.meta.url),
 '// Generated with npx tsx scripts/imperial-command-names.ts from the flight atlas.\n'+
 'export const imperialNames=[\n '+rows.join(',\n ')+'\n]\n')
