import {test} from 'node:test'
import assert from 'node:assert/strict'
import {openAI,safeIssue} from '../src/ai/openai.mjs'
import {plan} from '../src/ai/planner.mjs'

const key=['sk','fixture','not','a','credential'].join('-')
const encode=(value:object)=>Response.json({output:[{type:'message',content:[{type:'output_text',text:JSON.stringify({target:null,mode:null,amount:null,radiusRs:null,inclination:null,inclinationSource:null,message:'',...value})}]}]})
const request='Why would I want to use less propellant?'

test('Client API routes have fixed origins, no cookies, no cache and no redirects',async t=>{
 const seen:string[]=[]
 const mock=t.mock.method(globalThis,'fetch',async(url:string,options:RequestInit)=>{
  seen.push(url)
  assert.equal(options.method,'POST')
  assert.equal(options.redirect,'error')
  assert.equal(options.cache,'no-store')
  assert.equal(options.credentials,'omit')
  assert.equal(options.referrerPolicy,'no-referrer')
  assert.equal(options.mode,'cors')
  const h=new Headers(options.headers)
  assert.equal(h.get('Authorization'),'Bearer '+key)
  assert.equal(h.get('Content-Type'),'application/json')
  assert.equal(h.has('cookie'),false)
  assert.equal(String(options.body).includes(key),false)
  return Response.json({received:true})
 })
 for(const id of ['live/sessions','responses'] as const)assert.ok((await openAI(id,key,{})).received)
 assert.deepEqual(seen,['https://api.openai.com/v1/live/sessions','https://api.openai.com/v1/responses'])
 for(const path of ['//example.com','responses?url=','../responses','sessions',''])await assert.rejects(openAI(path as 'responses',key,{}))
 for(const invalid of ['',undefined,'test',key+'\r\nAuthorization: x'])await assert.rejects(openAI('responses',invalid,{}))
 assert.equal(mock.mock.callCount(),2)
})

test('Luna receives allowed telemetry and the last six conversation entries with storage disabled',async t=>{
 let sent:any
 t.mock.method(globalThis,'fetch',async(_url:string,options:RequestInit)=>{
  sent=JSON.parse(String(options.body))
  return encode({action:'answer',message:'Save fuel for a later burn.'})
 })
 const hist=Array.from({length:10},(_,i)=>({role:'user',content:'turn '+i,secret:'never send'}))
 const order=await plan(request,{primary:'earth',vehicle:'pl01',altitudeKm:415,private:'never send'},hist,undefined,key)
 assert.equal(order.message,'Save fuel for a later burn.')
 assert.equal(sent.store,false)
 assert.equal(sent.model,'gpt-6-luna')
 assert.equal(sent.text.format.type,'json_schema')
 assert.equal(sent.text.format.strict,true)
 assert.equal(sent.text.format.schema.additionalProperties,false)
 assert.equal(sent.input.length,7)
 assert.deepEqual(sent.input[0],{role:'user',content:'turn 4'})
 assert.deepEqual(sent.input.at(-1),{role:'user',content:request})
 assert.ok(sent.instructions.includes('"altitudeKm":415'))
 assert.doesNotMatch(JSON.stringify(sent),/never send/)
})

test('Closed command vocabulary rejects unknown operations and malformed model replies',async t=>{
 const responses=[encode({action:'fetch',target:'https://example.com'}),encode({action:'orbit',target:'unknown'}),Response.json({output:[]}),Response.json({output:[{type:'message',content:[{type:'output_text',text:'not JSON'}]}]})]
 t.mock.method(globalThis,'fetch',async()=>responses.shift()!)
 for(let i=0;i<4;i++)await assert.rejects(plan(request,{},[],undefined,key))
})

test('Browser cancellation and upstream errors never repeat sensitive text',async t=>{
 const responses=[400,401,403,404,429,500]
 const fetch=t.mock.method(globalThis,'fetch',async(_url:string,options:RequestInit)=>{
  if(responses.length)return new Response('private response body '+key,{status:responses.shift()})
  return new Promise((_res,reject)=>options.signal!.addEventListener('abort',()=>reject(Error(key)),{once:true}))
 })
 for(let i=0;i<6;i++)await assert.rejects(openAI('live/sessions',key,{}),error=>{
  const text=safeIssue(error)
  return !text.includes(key)&&!text.includes('private response body')&&text.length>20
 })
 const c=new AbortController()
 const pending=openAI('responses',key,{},c.signal)
 c.abort()
 await assert.rejects(pending,{name:'AbortError'})
 await assert.rejects(openAI('responses',key,{},c.signal),{name:'AbortError'})
 assert.equal(fetch.mock.callCount(),7)
 assert.ok(!safeIssue(Error(key)).includes(key))
})

