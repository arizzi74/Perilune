// Deliberately narrow. Neither a transcript nor a model output can supply
// an origin, path, additional headers, redirects or credentials policy.
export class OpenAIError extends Error{
 constructor(message,status=0){super(message);this.name='OpenAIError';this.status=status}
}
function rejection(status,live){
 const service=live?'GPT-Live':'Luna'
 switch(status){
  case 401:return 'OpenAI rejected this key. Check your API key in Settings.'
  case 403:case 404:return 'Your OpenAI project may not have access to '+service+'. Check model access and key permissions.'
  case 429:return 'OpenAI usage limit reached. Check the project’s quota or try again later.'
  case 400:case 422:return 'OpenAI could not start this '+service+' request. Check model access.'
  default:return service+' is unavailable. Try again or use local commands.'
 }
}
export const safeIssue=error=>error instanceof OpenAIError?error.message:'Connection interrupted. You can still type local commands.'
const cancelled=()=>new DOMException('Request cancelled','AbortError')

/**
 * @param {'live/sessions'|'responses'} endpoint
 * @param {string|undefined} key
 * @param {object} data
 * @param {AbortSignal} [signal]
 */
export async function openAI(endpoint,key,data,signal){
 if(endpoint!=='responses'&&endpoint!=='live/sessions')throw new OpenAIError('Unsupported request.')
 if(!key||!/^sk-[!-~]{8,}$/.test(key)||key.length>1024)throw new OpenAIError('Add a valid OpenAI API key in Settings.')
 if(signal?.aborted)throw cancelled()
 const controller=new AbortController()
 const cancel=()=>controller.abort()
 signal?.addEventListener('abort',cancel,{once:true})
 const live=endpoint==='live/sessions'
 const timer=setTimeout(cancel,live?20000:16000)
 try{
  const result=await fetch('https://api.openai.com/v1/'+endpoint,{
   method:'POST',mode:'cors',credentials:'omit',cache:'no-store',redirect:'error',referrerPolicy:'no-referrer',
   signal:controller.signal,headers:{Authorization:'Bearer '+key,'Content-Type':'application/json'},
   body:JSON.stringify(data)
  })
  if(!result.ok)throw new OpenAIError(rejection(result.status,live),result.status)
  const json=await result.json()
  if(controller.signal.aborted)throw cancelled()
  return json
 }catch(err){
  if(signal?.aborted)throw cancelled()
  if(err instanceof OpenAIError)throw err
  if(controller.signal.aborted)throw new OpenAIError('OpenAI timed out. Use local commands or try again.')
  // Never show raw errors, which may contain response text or credentials.
  throw new OpenAIError('Could not reach OpenAI. Check your connection or use local commands.')
 }finally{
  clearTimeout(timer)
  signal?.removeEventListener('abort',cancel)
 }
}
