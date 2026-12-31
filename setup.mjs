import {randomBytes} from 'node:crypto'
import {readFileSync,writeFileSync} from 'node:fs'
import {pathToFileURL} from 'node:url'

export function configure(key,endpoint=process.env.AI_CHAT_URL,model=process.env.AI_MODEL){
  const url=new URL(endpoint)
  if(url.protocol!=='https:'||url.username||url.password||url.search||url.hash||!url.pathname.endsWith('/chat/completions'))
    throw Error('Invalid chat endpoint')
  if(!model||!key||[key,model,endpoint].some(v=>/[\s#'"\\]/.test(v)))throw Error('Invalid settings')
  writeFileSync('.env',[
    'AI_CHAT_URL='+url.href,
    'AI_API_KEY='+key,
    'AI_MODEL='+model,
    'RALPHX_ACCESS_TOKEN='+randomBytes(32).toString('hex'),''
  ].join('\n'),{flag:'wx',mode:0o600})
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  try{
    configure(readFileSync(0,'utf8').trim())
    console.log('Private .env created. Credentials have not been tested.')
  }catch{
    console.error('Check the HTTPS chat endpoint, model, key and .env permissions.')
    process.exitCode=1
  }
}
