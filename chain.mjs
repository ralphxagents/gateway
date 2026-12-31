const tag=n=>'0x'+n.toString(16)
export async function call(method,params=[]){
 const response=await fetch('https://rpc.xlayer.tech',{method:'POST',headers:{'Content-Type':'application/json'},
  body:JSON.stringify({jsonrpc:'2.0',id:1,method,params}),signal:AbortSignal.timeout(10000)})
 if(!response.ok)throw Error('RPC unavailable')
 const {result,error}=await response.json()
 if(error||result==null)throw Error('No chain data')
 return result
}
function num(x){
 if(!/^0x[0-9a-f]+$/i.test(x)||!Number.isSafeInteger(+x))throw Error('Invalid quantity')
 return +x
}
export function wei(value){
 if(typeof value!=='string'||!/^\d{1,12}(\.\d{1,18})?$/.test(value))throw Error('Amount')
 const [whole,part='']=value.split('.')
 return BigInt(whole+part.padEnd(18,'0'))
}
export async function snapshot(address,rpc=call,height){
 if(num(await rpc('eth_chainId'))!==196)throw Error('Wrong network')
 const h=height??Math.max(0,num(await rpc('eth_blockNumber'))-4)
 const [balance,nonce]=await Promise.all(['eth_getBalance','eth_getTransactionCount'].map(m=>rpc(m,[address,tag(h)])))
 if(!/^0x[0-9a-f]+$/i.test(balance))throw Error('Balance')
 return {height:h,balance:BigInt(balance).toString(),nonce:num(nonce)}
}
// Locate outgoing transactions using the sender nonce, then verify receipts.
// Skip empty ranges. Advance only through fully checked blocks.
export async function scan(agent,rpc=call){
 const {address,last,threshold}=agent
 let target=await snapshot(address,rpc)
 if(target.height<=last.height)return null
 if(target.nonce<last.nonce)throw Error('Non-monotonic nonce')
 let cursor=last.height,nonce=last.nonce
 const events=[]
 for(let step=0;nonce<target.nonce;step++){
  let lo=cursor+1,hi=target.height
  while(lo<hi){
   const mid=Math.floor((lo+hi)/2)
   if(num(await rpc('eth_getTransactionCount',[address,tag(mid)]))>nonce)hi=mid
   else lo=mid+1
  }
  const block=await rpc('eth_getBlockByNumber',[tag(lo),true])
  if(num(block.number)!==lo||!Array.isArray(block.transactions))throw Error('Block mismatch')
  for(const tx of block.transactions){
   if(tx.from.toLowerCase()!==address||BigInt(tx.value)===0n||!tx.to)continue
   const receipt=await rpc('eth_getTransactionReceipt',[tx.hash])
   if(receipt.blockHash!==block.hash||receipt.transactionHash!==tx.hash)throw Error('Receipt mismatch')
   if(num(receipt.status)===1)events.push({height:lo,hash:tx.hash,to:tx.to,amount:BigInt(tx.value).toString(),
    time:num(block.timestamp)*1000,alert:BigInt(tx.value)>=wei(threshold)})
  }
  cursor=lo
  const point=lo===target.height?target:await snapshot(address,rpc,lo)
  if(point.nonce<=nonce)throw Error('Nonce mismatch')
  nonce=point.nonce
  if(step===2&&nonce<target.nonce)return {point,events,behind:true}
 }
 return {point:target,events,behind:false}
}
