import {server,report} from './server.mjs'
import {verify,skill,hash,hex,digest} from '../ralphx/journal.mjs'
import {slh_dsa_sha2_128s as slh} from '@noble/post-quantum/slh-dsa.js'
import assert from 'node:assert/strict'
import {once} from 'node:events'
process.env.AI_CHAT_URL='https://example.invalid/chat/completions'
let count=0
const app=server(block=>report(block,async(url,opts)=>{
 assert.equal(url,'https://example.invalid/chat/completions')
 assert.equal(JSON.parse(opts.body).messages.length,2)
 count++;return {ok:true,json:async()=>({choices:[{message:{content:'TEST'}}]})}
}),()=>({height:100,transactions:3,gasUsed:1,gasLimit:10}),true)
app.listen(0,'127.0.0.1');await once(app,'listening')
const origin='http://127.0.0.1:'+app.address().port
const headers={origin,'content-type':'application/json'}
const post=(path,data={})=>fetch(origin+'/'+path,{method:'POST',headers,body:JSON.stringify(data)})
try{
headers['x-session']=(await (await post('session')).json()).session
const pair=slh.keygen(),j={key:hex(pair.publicKey),entries:[]}
async function append(event){
 const i=j.entries.length,head=i?(await verify(j)).head:''
 const sig=hex(slh.sign(await digest(j.key,i,head,event),pair.secretKey))
 j.entries.push({event,sig})
 assert.equal((await post('sync',j)).status,200)
}
await append(['register',Date.now(),'Test'])
assert.equal((await post('report')).status,403)
await append(['grant',Date.now(),hex(await hash(skill)),600])
const old=structuredClone(j)
assert.match(await (await post('report')).text(),/TEST/)
await append(['revoke',Date.now()])
assert.equal((await post('report')).status,403)
assert.equal((await post('sync',old)).status,409)
old.entries[0].event[2]='Other'
assert.equal((await post('sync',old)).status,400)
assert.equal(count,1);console.log('PASS backend gate, mocked AI service, revoke, rollback, tamper')
}finally{app.close()}
