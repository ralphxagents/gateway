import {analysisHandler} from './analysis.mjs'
import {verify,skill,hash,hex,digest} from '../ralphx/journal.mjs'
import {slh_dsa_sha2_128s as slh} from '@noble/post-quantum/slh-dsa.js'
import assert from 'node:assert/strict'
import {createServer} from 'node:http'
import {once} from 'node:events'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
const dir=mkdtempSync(join(tmpdir(),'rx-'))
let count=0
const app=createServer(analysisHandler(()=>({height:196}),()=>{count++;return 'mock'},dir))
app.listen(0,'127.0.0.1');await once(app,'listening')
const url='http://127.0.0.1:'+app.address().port+'/analysis'
const headers={origin:'https://ralphxagents.com','content-type':'application/json'}
const post=data=>fetch(url,{method:'POST',headers,body:JSON.stringify(data)})
try{
 assert.equal((await fetch(url)).status,403)
 assert.equal((await fetch(url,{method:'OPTIONS',headers})).status,204)
 const pair=slh.keygen(),journal={key:hex(pair.publicKey),entries:[]}
 let head=''
 async function add(event){
  const sig=hex(slh.sign(await digest(journal.key,journal.entries.length,head,event),pair.secretKey))
  journal.entries.push({event,sig})
  head=(await verify(journal)).head
 }
 await add(['register',Date.now(),'Block Reader'])
 await add(['grant',Date.now(),hex(await hash(skill)),600])
 const issued=Date.now()
 const signature=hex(slh.sign(await hash(['RalphX/analysis/v1',196,head,issued]),pair.secretKey))
 const data={journal,issued,signature}
 assert.equal((await post({...data,issued:issued-1})).status,403)
 assert.equal((await post(data)).status,200)
 assert.equal((await post(data)).status,429)
 await add(['revoke',Date.now()])
 assert.equal((await post(data)).status,403)
 assert.equal(count,1)
 console.log('PASS analysis CORS, intent, grant, quota and revoke')
}finally{app.close();rmSync(dir,{recursive:true})}
