import {server} from './server.mjs'

const token=process.env.RALPHX_ACCESS_TOKEN
if(!token||!process.env.AI_CHAT_URL||!process.env.AI_API_KEY||!process.env.AI_MODEL)
 throw Error('Missing private gateway settings')
const port=Number(process.env.PORT||4173)
server(undefined,undefined,undefined,token).listen(port,'127.0.0.1')
