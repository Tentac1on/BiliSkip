// No user-provided SQL, update, delete or trust flag. One vote per network per video.
const ttl=30*86400
const read='SELECT segments FROM votes WHERE video=? AND added>? ORDER BY added LIMIT 7'
const insert='INSERT OR IGNORE INTO votes(video,voter,segments,added) SELECT ?,?,?,? WHERE (SELECT count(*) FROM votes WHERE video=?)<7'
const clean='DELETE FROM votes WHERE (video,voter) IN (SELECT video,voter FROM votes WHERE added<=? ORDER BY added LIMIT 500)'
function reply(data,status=200){
 return Response.json(data,{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}})
}
export function valid(list,duration){
 if(!Array.isArray(list)||list.length>24)return false
 let end=0
 for(const s of list){
  if(!s||Object.keys(s).sort().join()!=='end,kind,start'||!['paid','recommend','integrated','sponsored'].includes(s.kind))return false
  if(!Number.isFinite(s.start)||!Number.isFinite(s.end)||s.start<end||s.end>duration||s.end<=s.start)return false
  end=s.end
 }
 return true
}
function matches(a,b){
 return a.length===b.length&&a.every((s,i)=>s.kind===b[i].kind&&Math.abs(s.start-b[i].start)<=2&&Math.abs(s.end-b[i].end)<=2)
}
export function aggregate(rows,duration){
 const votes=rows.map(r=>JSON.parse(r.segments)).filter(v=>valid(v,duration))
 if(!votes.length)return {state:'miss'}
 const ranked=votes.map(a=>votes.filter(b=>matches(a,b))).sort((a,b)=>b.length-a.length)
 const group=ranked[0]
 if(group.length>=3&&group.length>votes.length/2){
  const median=(i,k)=>group.map(v=>v[i][k]).sort((a,b)=>a-b)[Math.floor(group.length/2)]
  const segments=group[0].map((s,i)=>({kind:s.kind,start:median(i,'start'),end:median(i,'end')}))
  if(valid(segments,duration))return {state:'verified',segments}
 }
 if(group.length*2<=votes.length)return {state:'disputed'}
 return {state:'pending',segments:group[0].map(s=>({...s,kind:'recommend'}))}
}
async function voterId(ip,video,secret){
 // Cloudflare provides canonical addresses. Group IPv4 /24 and IPv6 /64.
 const [a,b='']=ip.split('::')
 const left=a?a.split(':'):[]
 const right=b?b.split(':'):[]
 const prefix=ip.includes(':')?[...left,...Array(Math.max(0,8-left.length-right.length)).fill('0'),...right].slice(0,4).join(':'):ip.split('.').slice(0,3).join('.')
 const enc=new TextEncoder()
 const key=await crypto.subtle.importKey('raw',enc.encode(secret),{name:'HMAC',hash:'SHA-256'},false,['sign'])
 const bytes=await crypto.subtle.sign('HMAC',key,enc.encode(video+'|'+prefix))
 return Array.from(new Uint8Array(bytes).slice(0,16),n=>n.toString(16).padStart(2,'0')).join('')
}
async function serve(req,env){
 const u=new URL(req.url)

 const path=u.pathname.match(/^\/v[12]\/(BV[a-zA-Z0-9]{10})\/([1-9][0-9]{0,15})\/([1-9][0-9]{0,4})$/)
 if(!['GET','POST'].includes(req.method))return reply({},405)
 const write=req.method==='POST',ip=req.headers.get('CF-Connecting-IP')
 if(!ip||!env.DB||!env.READS||!env.WRITES)return reply({},503)
 if(!(await (write?env.WRITES:env.READS).limit({key:ip})).success)return reply({},429)
 if(!write&&u.pathname==='/health')return reply({ok:!!await env.DB.prepare('SELECT 1 AS ok FROM server_secret WHERE id=1 AND length(value)>=32').first('ok')})
 if(!path||u.search||Number(path[3])>86400)return reply({},400)
 const legacy=u.pathname.startsWith('/v1/')
 const video=(legacy?'':'v2:')+path.slice(1).join(':'),duration=Number(path[3]),now=Math.floor(Date.now()/1000)
 if(!write){
  const {results}=await env.DB.prepare(read).bind(video,now-ttl).all()
  return reply(aggregate(results,duration))
 }
 if(req.headers.get('content-type')!=='application/json'||req.headers.has('content-encoding'))return reply({},415)
 const len=Number(req.headers.get('content-length'))
 if(!Number.isInteger(len)||len<2||len>4096)return reply({},413)
 let list
 try{list=await req.json()}catch{return reply({},400)}
 if(!valid(list,duration)||legacy&&list.some(s=>!['paid','recommend'].includes(s.kind)))return reply({},422)
 const secret=await env.DB.prepare('SELECT value FROM server_secret WHERE id=1').first('value')
 if(!secret||secret.length<32)return reply({},503)
 const voter=await voterId(ip,video,secret)
 await env.DB.prepare(insert).bind(video,voter,JSON.stringify(list),now,video).run()
 return reply({accepted:true},202)
}
export default {
 async fetch(req,env){
  try{return await serve(req,env)}catch{return reply({},503)}
 },
 async scheduled(event,env){
  await env.DB.prepare(clean).bind(Math.floor(event.scheduledTime/1000)-ttl).run()
 }
}
