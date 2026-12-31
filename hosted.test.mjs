import {server} from './server.mjs'
import {randomBytes} from 'node:crypto'
import {once} from 'node:events'
import assert from 'node:assert/strict'
const token=randomBytes(32).toString('hex')
assert.throws(()=>server(undefined,undefined,true,''))
const app=server(()=>{throw Error('Unexpected inference')},undefined,true,token)
app.listen(0,'127.0.0.1')
await once(app,'listening')
try{
 const url='http://127.0.0.1:'+app.address().port
 const auth={authorization:'Bearer '+token}
 const post=(path,headers)=>fetch(url+path,{method:'POST',headers:{'content-type':'application/json',...headers},body:'{}'})
 assert.equal((await post('/session',{})).status,401)
 assert.equal((await post('/session',{...auth,origin:'https://example.org'})).status,403)
 const {session}=await (await post('/session',auth)).json()
 assert.equal(session.length,64)
 assert.equal((await post('/report',auth)).status,403)
 assert.equal((await post('/report',{...auth,'x-session':session})).status,403)
 console.log('PASS private authentication, origin and missing grant checks')
}finally{app.close()}
