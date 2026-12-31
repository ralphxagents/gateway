import {randomBytes} from 'node:crypto'
import {readFileSync,writeFileSync} from 'node:fs'
import {pathToFileURL} from 'node:url'

export async function configure(key,send=fetch){
  if(!/^sk-or-[A-Za-z0-9_-]{20,}$/.test(key))throw Error('Invalid key format')
  const res=await send('https://openrouter.ai/api/v1/key',{
    headers:{Authorization:'Bearer '+key},redirect:'error',signal:AbortSignal.timeout(15000)
  })
  if(!res.ok)throw Error('HTTP '+res.status)
  const {data}=await res.json()
  if(!data||typeof data!=='object'||data.limit_remaining===0)throw Error('Check account limits')
  const token=randomBytes(32).toString('hex')
  writeFileSync('.env',[
    'OPENROUTER_API_KEY='+key,
    'OPENROUTER_MODEL=openai/gpt-4.1-mini',
    'RALPHX_ACCESS_TOKEN='+token,''
  ].join('\n'),{flag:'wx',mode:0o600})
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  try{
    await configure(readFileSync(0,'utf8').trim())
    console.log('PASS OpenRouter key verified. Private .env created.')
  }catch(e){
    const reason=/^(HTTP [0-9]{3}|Invalid key format|Check account limits)$/.test(e.message)?e.message:'Check connection and .env permissions'
    console.error('STOP: '+reason)
    process.exitCode=1
  }
}
