import {createHash,randomUUID} from 'node:crypto'
import {openStore,clock,atomic,dir} from './store.mjs'
import {snapshot,wei} from './chain.mjs'
import {reserve} from './analysis.mjs'

export async function summarize(stats,send=fetch){
 const r=await send('https://openrouter.ai/api/v1/chat/completions',{method:'POST',
  headers:{Authorization:'Bearer '+process.env.OPENROUTER_API_KEY,'Content-Type':'application/json'},
  body:JSON.stringify({model:process.env.OPENROUTER_MODEL,max_tokens:260,messages:[
   {role:'system',content:'Summarize only these observed X Layer wallet metrics in English in at most 3 short sentences. Values in wei, 1 OKB = 10^18 wei. Distinguish balance change from successful outgoing top-level native OKB transfers. Mention threshold hits. No attribution, speculation or advice.'},
   {role:'user',content:JSON.stringify(stats)}]}),signal:AbortSignal.timeout(30000)})
 if(!r.ok)throw Error()
 const text=(await r.json()).choices?.[0]?.message?.content
 if(typeof text!=='string'||!text.trim())throw Error()
 return text
}

export function agents(folder=dir,read=snapshot,ai=summarize){
 const db=openStore(folder)
 const list=owner=>db.prepare('SELECT data FROM agents WHERE owner=? ORDER BY updated DESC').all(owner).map(x=>JSON.parse(x.data))
 const online=()=>Date.now()-clock(db)<180000
 let loading=0
 return async(req,res)=>{
  const end=(n,body={})=>{res.writeHead(n,{'Content-Type':'application/json','Cache-Control':'private, no-store','Vary':'Origin'});res.end(JSON.stringify(body))}
  const origin=req.headers.origin
  if(!['https://ralphxagents.com','https://www.ralphxagents.com','https://app.ralphxagents.com'].includes(origin))return end(403)
  res.setHeader('Access-Control-Allow-Origin',origin)
  res.setHeader('Access-Control-Allow-Methods','POST, OPTIONS')
  res.setHeader('Access-Control-Allow-Headers','Content-Type, X-Workspace')
  if(req.method==='OPTIONS')return end(204)
  const key=req.headers['x-workspace']
  if(req.method!=='POST'||req.headers['content-type']!=='application/json'||!/^[a-f0-9]{64}$/.test(key))return end(403)
  const owner=createHash('sha256').update(key).digest('hex')
  try{
   let raw=''
   for await(const chunk of req){raw+=chunk;if(raw.length>2048)return end(413)}
   let input
   try{input=JSON.parse(raw)}catch{return end(400)}
   if(!input||typeof input!=='object')return end(400)
   const {op,id,address,threshold,hours,name}=input
   const view=()=>end(200,{online:online(),agents:list(owner)})
   if(op==='list')return view()
   if(op==='create'){
    if(!online())return end(503)
    if(typeof address!=='string'||!/^0x[a-f0-9]{40}$/.test(address)||typeof name!=='string'||!/^[a-zA-Z0-9 ._-]{1,32}$/.test(name)||![1,6,24].includes(hours))return end(400)
    try{if(wei(threshold)<=0n)return end(400)}catch{return end(400)}
    const full=()=>list(owner).length>=3||db.prepare('SELECT count(*) AS count FROM agents WHERE expires>?').get(Date.now()).count>=12
    if(full()||loading>=2)return end(429)
    loading++
    let first
    try{first=await read(address)}finally{loading--}
    const created=Date.now(),expires=created+hours*3600000
    const a={id:randomUUID(),name,address,threshold,created,expires,checked:created,first,last:first,history:[],samples:[first.balance],volume:'0',alerts:0,transfers:0}
    const ok=atomic(db,()=>{
     if(full())return false
     db.prepare('INSERT INTO agents VALUES(?,?,?,?,?)').run(a.id,owner,expires,created,JSON.stringify(a))
     return true
    })
    return ok?view():end(429)
   }
   const a=list(owner).find(x=>x.id===id)
   if(!a)return end(404)
   if(op==='remove'){db.prepare('DELETE FROM agents WHERE id=? AND owner=?').run(id,owner);return view()}
   if(op==='stop'){
    a.expires=Math.min(a.expires,Date.now());a.stopped=true
    db.prepare('UPDATE agents SET expires=?,data=? WHERE id=? AND owner=?').run(a.expires,JSON.stringify(a),id,owner)
    return view()
   }
   if(op==='summary'){
    if(!online()||a.stopped||a.expires<=Date.now()||a.issue)return end(409)
    if(!reserve(folder,'wallet-'+a.id))return end(429)
    const summary=await ai({fromBlock:a.first.height,toBlock:a.last.height,startWei:a.first.balance,endWei:a.last.balance,
     sentWei:a.volume,transfers:a.transfers,thresholdWei:wei(a.threshold).toString(),alerts:a.alerts})
    const current=list(owner).find(x=>x.id===id)
    if(!current||current.expires<=Date.now())return end(409)
    current.report={summary,height:a.last.height}
    db.prepare('UPDATE agents SET data=? WHERE id=? AND owner=?').run(JSON.stringify(current),id,owner)
    return view()
   }
   return end(400)
  }catch{return end(502)}
 }
}
