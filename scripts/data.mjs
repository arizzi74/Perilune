// Physical inputs only. Source links and units are listed in public/sources.html.
import fs from 'node:fs'
const load=f=>fs.readFileSync('research/'+f,'utf8')
function write(f,data){fs.writeFileSync('src/sim/'+f+'.json',JSON.stringify(data)+'\n')}
const horizons={}
for(const [k,v] of Object.entries({earth:399,moon:301,jupiter:599,io:501,europa:502,ganymede:503,callisto:504})){
  const [x,y,z,dx,dy,dz]=load(v+'.horizons').split('$$SOE')[1].trim().split('\n')[0].split(',').slice(2,8).map(Number)
  horizons[k]=[x,z,-y,dx,dz,-dy].map(val=>val*1000)
}
write('states',horizons)
const rows=name=>load(name+'.tab').trim().split('\n').map(l=>l.trim().split(/\s+/).map(Number))
// m, Pa, K, kg/m^3
const jupiter=rows('loweratm').map(([,p,t,r,h])=>[Math.round(h*1000),+(1e5*p).toPrecision(6),t,r]).concat(rows('upperatm').map(([,h,p,t,r])=>[Math.round(h*1000),+(p*100).toPrecision(6),t,r])).sort((a,b)=>a[0]-b[0])
const earth=[...load("atmo.html").matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/gi)].map(m=>[...m[1].matchAll(/<td>([^<]+)<\/td>/g)].map(x=>Number(x[1]))).filter(row=>row.length===10&&row.every(Number.isFinite)).slice(0,201).map(([z,,t,,p,,r])=>[1000*z,p,t,r])
if(earth.length!==201||earth[0][3]!==1.225 || earth.at(-1)[0]!==1e6)throw Error('Atmosphere table mismatch '+JSON.stringify(earth.slice(-3)))
earth[0][1]=101325
for(const table of [jupiter,earth]) {
 console.log(table.length,table[0],table.at(-1))
 if(table.some((row,i)=>row.some((x,j)=>!Number.isFinite(x)||(j>0&&x<=0)) ||(i>0&&row[0]<=table[i-1][0])))throw Error('invalid atmosphere')
}
write('profiles',{earth,jupiter})
// HYG v4.1 reduced catalogue. Output is CC BY-SA 4.0.
const stars=[]
for(const line of load('hyg.csv').split('\n').slice(2)){
 const a=line.split(',')
 if(!a[13] || +a[13]>7.38 || !a[23] || !a[24])continue
 const ra=+a[23], dec=+a[24], mag=+a[13], ci=a[16]?+a[16]:0.4
 if([ra,dec,mag,ci].every(Number.isFinite)) stars.push(ra,dec,mag,ci)
}
console.log('stars',stars.length/4)
fs.writeFileSync('public/maps/stars.bin',Buffer.from(new Float32Array(stars).buffer))
