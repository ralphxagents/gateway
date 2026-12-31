import {openStore,atomic} from './store.mjs'
import {scan} from './chain.mjs'
export async function tick(db,read=scan){
 const start=Date.now()
 const acquired=atomic(db,()=>{
  const old=db.prepare("SELECT value FROM state WHERE name='lease'").get()
  if(old?.value>start)return false
  db.prepare("INSERT OR REPLACE INTO state VALUES('lease',?)").run(start+120000)
  db.prepare("INSERT OR REPLACE INTO state VALUES('tick',?)").run(start)
  db.prepare('DELETE FROM agents WHERE expires<?').run(start-7*86400000)
  return true
 })
 if(!acquired)return
 try{
  for(const row of db.prepare('SELECT * FROM agents WHERE expires>? ORDER BY updated').all(start)){
   if(Date.now()-start>42000)break
   const a=JSON.parse(row.data)
   if(a.expires<=Date.now())continue
   try{
    const result=await read(a)
    if(!result)continue
    a.last=result.point
    a.behind=result.behind
    a.checked=Date.now()
    a.issue=false
    a.history=[...a.history,...result.events].slice(-100)
    a.samples=[...a.samples,result.point.balance].slice(-60)
    for(const e of result.events){
     a.volume=(BigInt(a.volume)+BigInt(e.amount)).toString()
     a.transfers++
     if(e.alert)a.alerts++
    }
   }catch{a.issue=true}
   finally{
    db.prepare('UPDATE agents SET data=?,updated=? WHERE id=? AND expires>? AND updated=?')
     .run(JSON.stringify(a),Date.now(),row.id,Date.now(),row.updated)
   }
  }
 }finally{db.prepare("DELETE FROM state WHERE name='lease' AND value=?").run(start+120000)}
}
if(import.meta.main){
 const db=openStore()
 try{await tick(db);console.log('RalphX monitor tick complete')}finally{db.close()}
}
