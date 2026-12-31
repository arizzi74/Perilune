import {predictSky,type SkyRequest} from './observer'

onmessage=({data}:{data:SkyRequest})=>postMessage(predictSky(data))
