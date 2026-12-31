import assert from 'node:assert/strict'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {mkdtempSync,rmSync} from 'node:fs'
import {createServer} from 'node:http'
import {once} from 'node:events'
import {agents} from './agents.mjs'
import {openStore} from './store.mjs'
import {scan,wei} from './chain.mjs'
import {tick} from './monitor.mjs'
const address='0x'+'b'.repeat(40)
const first={height:100,balance:'0',nonce:1}
const dir=mkdtempSync(join(tmpdir(),'rx-monitor-'))
const app=createServer(agents(dir,async()=>first,async stats=>{
 assert(!JSON.stringify(stats).includes(address))
 assert.equal(stats.alerts,1)
 return 'One alert'
}))
app.listen(0,'127.0.0.1');await once(app,'listening')
const url='http://127.0.0.1:'+app.address().port
const post=(op,body={},char='a')=>fetch(url,{method:'POST',headers:{origin:'https://ralphxagents.com','X-Workspace':char.repeat(64),'Content-Type':'application/json'},body:JSON.stringify({op,...body})})
const db=openStore(dir)
try{
 const input={address,threshold:'100',hours:1,name:'Test'}
 assert.equal((await post('create',input)).status,503)
 await tick(db)
 assert.equal((await post('create',{...input,threshold:'-2'})).status,400)
 const {agents:[agent]}=await (await post('create',input)).json()
 const {id}=agent
 assert.equal((await post('remove',{id},'b')).status,404)
 const rpc=async(m,p)=>{
  if(m==='eth_chainId')return '0xc4'
  if(m==='eth_blockNumber')return '0x70'
  if(m==='eth_getBalance')return '0x0'
  if(m==='eth_getTransactionCount')return +p[1]<105?'0x1':'0x4'
  if(m==='eth_getBlockByNumber'){
   assert.equal(+p[0],105)
   return {hash:'block',number:p[0],timestamp:'0x100',transactions:['100','99.999999999999999999','500'].map(hash=>({hash,value:'0x'+wei(hash).toString(16),from:address,to:'receiver'}))}
  }
  return {blockHash:'block',transactionHash:p[0],status:p[0]==='500'?'0x0':'0x1'}
 }
 await tick(db,async()=>{throw Error()})
 await tick(db,a=>scan(a,rpc))
 const saved=(await (await post('list')).json()).agents[0]
 assert.equal(saved.alerts,1)
 assert.equal(saved.transfers,2)
 assert.equal(saved.last.height,108)
 assert.equal(saved.volume,wei('199.999999999999999999').toString())
 assert.equal((await post('summary',{id})).status,200)
 assert.equal((await post('summary',{id})).status,429)
 await post('stop',{id})
 assert.equal((await post('summary',{id})).status,409)
 let reads=0
 await tick(db,()=>reads++)
 assert.equal(reads,0)
 assert.equal((await (await post('remove',{id})).json()).agents.length,0)
 console.log('PASS offline worker, failed transfer exclusion, precision, retry, workspace isolation, AI quota, stop and remove')
}finally{app.close();db.close();rmSync(dir,{recursive:true})}
