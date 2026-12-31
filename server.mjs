import {analysisHandler} from "./analysis.mjs"
import {fileURLToPath} from "node:url"
import http from 'node:http'
import {randomBytes,timingSafeEqual} from 'node:crypto'
import fs from 'node:fs'
import {verify} from '../ralphx/journal.mjs'
async function rpc(method,params=[]){
 const response=await fetch('https://rpc.xlayer.tech',{method:'POST',
 headers:{'Content-Type':'application/json'},signal:AbortSignal.timeout(12000),
 body:JSON.stringify({jsonrpc:'2.0',id:1,method,params})})
 if(!response.ok)throw Error()
 const {result,error}=await response.json()
 if(error||!result)throw Error()
 return result
}
export async function latest(){
 if(+await rpc('eth_chainId')!==196)throw Error()
 const b=await rpc('eth_getBlockByNumber',['latest',false])
 if(!Array.isArray(b.transactions)||!/^0x[0-9a-f]{64}$/i.test(b.hash)||!(+b.gasLimit>0)||!(+b.gasUsed>=0&&+b.gasUsed<=+b.gasLimit)||!Number.isSafeInteger(+b.number))throw Error()
 return {height:+b.number,transactions:b.transactions.length,gasUsed:+b.gasUsed,gasLimit:+b.gasLimit,hash:b.hash}
}
export async function report(block,send=fetch){
 const res=await send('https://openrouter.ai/api/v1/chat/completions',{method:'POST',
 headers:{Authorization:'Bearer '+process.env.OPENROUTER_API_KEY,'Content-Type':'application/json'},
 body:JSON.stringify({model:process.env.OPENROUTER_MODEL,max_tokens:400,messages:[
 {role:'system',content:'Summarize this X Layer block in English in three concise sentences. Include height, transaction count and gas utilization. Explain limits of a single snapshot. No price advice.'},
 {role:'user',content:JSON.stringify({...block,usagePercent:+(100*block.gasUsed/block.gasLimit).toFixed(2)})}]}),signal:AbortSignal.timeout(30000)})
 if(!res.ok)throw Error()
 const text=(await res.json()).choices?.[0]?.message?.content
 if(typeof text!=='string'||!text.trim())throw Error()
 return text
}
export function server(run=report,read=latest,ready=!!(process.env.OPENROUTER_API_KEY&&process.env.OPENROUTER_MODEL),privateToken){
 if(privateToken!==undefined&&(!/^[a-f0-9]{64}$/.test(privateToken)||privateToken===process.env.OPENROUTER_API_KEY))throw Error('Set a separate random 32-byte hex access token')
 const hosted=privateToken!==undefined
 const analyze=hosted&&analysisHandler(read,run,fileURLToPath(new URL('./.usage/',import.meta.url)))
 let lastCall=0
 let walletHandler
 let journal,session,used=0,running=false
 return http.createServer(async(req,res)=>{
 const host='127.0.0.1:'+req.socket.localPort
 const end=(code,text)=>{res.writeHead(code,{'Content-Type':'text/plain; charset=utf-8','Cache-Control':'no-store'});res.end(text)}
 if(hosted){
 if(req.url==="/agents"){
  try{const mod=await import("./agents.mjs");walletHandler??=mod.agents();return await walletHandler(req,res)}catch{return end(503,"Monitor unavailable")}
 }
 if(req.url==='/analysis'||req.url==='/analysis/status')return analyze(req,res)
 const provided=Buffer.from(req.headers.authorization||'')
 const expected=Buffer.from('Bearer '+privateToken)
 if(provided.length!==expected.length||!timingSafeEqual(provided,expected))return end(401,'Unauthorized')
 if(req.headers.origin)return end(403,'Server clients only')
 }else if(req.headers.host!==host)return end(403,'Local only')
 if(!hosted&&req.method==='GET'&&req.url==='/'){
 res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','X-Frame-Options':'DENY','Cache-Control':'no-store'})
 return res.end(fs.readFileSync('../app/RalphX.html'))}
 if(req.method!=='POST'||(!hosted&&req.headers.origin!=='http://'+host)||req.headers['content-type']!=='application/json')return end(403,'Origin ditolak')
 if(req.url==='/session'){
 if(session)return end(409,'Sesi aktif. Restart server untuk sesi baru.')
 session=randomBytes(32).toString('hex');return end(200,JSON.stringify({session,ready}))}
 if(!session||req.headers['x-session']!==session)return end(403,'Sesi tidak valid')
 try{
 let body='';req.setEncoding('utf8')
 for await(const chunk of req){body+=chunk;if(body.length>500000)return end(413,'Too large')}
 if(req.url==='/sync'){
 const next=JSON.parse(body)
 await verify(next)
 const old=journal?.entries||[]
 if(next.entries.length!==old.length+1||JSON.stringify(next.entries.slice(0,-1))!==JSON.stringify(old)||(journal&&next.key!==journal.key))return end(409,'Riwayat tidak cocok')
 if(next.entries.at(-1).event[1]>Date.now()+5000)return end(400,'Waktu tidak valid')
 journal=next;return end(200,'OK')
 }
 if(req.url!=='/report'||!journal)return end(403,'Belum terdaftar')
 const original=journal,s=await verify(original)
 if(s.expiry<=Date.now()||original!==journal)return end(403,'Izin tidak aktif')
 if(!ready)return end(503,'OpenRouter belum dikonfigurasi')
 if(running||used>=5||(hosted&&Date.now()-lastCall<15000))return end(429,'Sedang diproses atau batas 5 panggilan tercapai')
 running=true
 try{
 const block=await read()
 if(s.expiry<=Date.now()||original!==journal)return end(403,'Izin berubah')
 lastCall=Date.now()
 used++
 const text=await run(block)
 if(original!==journal||s.expiry<=Date.now())return end(403,'Izin berubah')
 return end(200,'Blok '+block.height+' · '+block.transactions+' transaksi\n'+text)
 }catch{return end(502,'RPC atau OpenRouter gagal. Periksa koneksi, model, key dan saldo.')}
 finally{running=false}
 }catch{return end(400,'Bukti tidak valid')}
 })
}
if(import.meta.main)server().listen(4173,'127.0.0.1',()=>console.log('http://127.0.0.1:4173'))
