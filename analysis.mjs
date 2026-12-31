import {mkdirSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {slh_dsa_sha2_128s as slh} from '@noble/post-quantum/slh-dsa.js'
import {verify,hash,bytes} from '../ralphx/journal.mjs'

function claim(path){
 try{writeFileSync(path,'',{flag:'wx',mode:0o600});return true}
 catch(e){if(e.code==='EEXIST')return false;throw e}
}
export function reserve(dir,head){
 const now=Date.now()
 const day=join(dir,new Date(now).toISOString().slice(0,10))
 mkdirSync(day,{recursive:true,mode:0o700})
 if(!claim(join(day,'minute-'+Math.floor(now/60000))))return false
 if(!claim(join(dir,'grant-'+head)))return false
 for(let i=0;i<5;i++)if(claim(join(day,'call-'+i)))return true
 return false
}

export function analysisHandler(read,run,dir){
 let running=false
 return async(req,res)=>{
  const end=(status,body={})=>{
   res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'private, no-store','Vary':'Origin'})
   res.end(JSON.stringify(body))
  }
  const origin=req.headers.origin
  if(!['https://ralphxagents.com','https://www.ralphxagents.com'].includes(origin))return end(403)
  res.setHeader('Access-Control-Allow-Origin',origin)
  res.setHeader('Access-Control-Allow-Methods','POST, OPTIONS')
  res.setHeader('Access-Control-Allow-Headers','Content-Type')
  if(req.method==='OPTIONS')return end(204)
  if(req.method!=='POST'||req.headers['content-type']!=='application/json')return end(400)
  if(req.url==='/analysis/status')return end(200,{enabled:true})
  if(running)return end(429)
  let data='',state
  try{
   req.setEncoding('utf8')
   for await(const chunk of req){
    data+=chunk
    if(data.length>500000)return end(413)
   }
   const {journal,issued,signature}=JSON.parse(data)
   if(!Number.isSafeInteger(issued)||Math.abs(Date.now()-issued)>60000)return end(403)
   state=await verify(journal)
   if(state.status!=='GRANTED'||state.expiry<=Date.now()||journal.entries.at(-1).event[1]>issued)return end(403)
   const intent=await hash(['RalphX/analysis/v1',196,state.head,issued])
   if(!slh.verify(bytes(signature,7856),intent,bytes(journal.key,32)))return end(403)
  }catch{return end(400)}
  if(running)return end(429)
  running=true
  try{
   if(!reserve(dir,state.head))return end(429)
   const block=await read()
   if(res.destroyed||state.expiry<=Date.now())return end(403)
   const summary=await run(block)
   if(res.destroyed||state.expiry<=Date.now())return end(403)
   return end(200,{height:block.height,hash:block.hash,summary})
  }catch{return end(502)}
  finally{running=false}
 }
}
