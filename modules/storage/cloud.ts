const CACHE_ORIGIN='https://biliskip-cache.tentac1on.workers.dev'
// This transport never receives the config object, model headers, subtitles or audio.
function sharedSegments(value:any,duration:number,verified:boolean):Segment[]|null{
 if(!Array.isArray(value)||value.length>24)return null
 let end=0
 const out:Segment[]=[]
 for(const s of value){
  if(!s||!Number.isFinite(s.start)||!Number.isFinite(s.end)||s.start<end||
   s.end>duration||s.end<=s.start||!['paid','recommend','integrated','sponsored'].includes(s.kind))return null
  end=s.end
  out.push({start:s.start,end:s.end,kind:verified?s.kind:'recommend'})
 }
 return out
}
async function cloudCall(bv:string,cid:number,duration:number,segments?:Segment[]){
 if(!/^BV[a-zA-Z0-9]{10}$/.test(bv)||!Number.isSafeInteger(cid)||!Number.isSafeInteger(duration))throw Error('缓存参数异常')
 const opts:RequestInit={credentials:'omit',referrerPolicy:'no-referrer',redirect:'error',cache:'no-store',signal:AbortSignal.timeout(3500)}
 if(segments){
  const payload=sharedSegments(segments,duration,true)
  if(!payload)throw Error('结果不适合共享')
  opts.method='POST'
  opts.headers={'Content-Type':'application/json'}
  opts.body=JSON.stringify(payload)
 }
 const path='/'+bv+'/'+cid+'/'+duration
 let res=await fetch(CACHE_ORIGIN+'/v2'+path,opts)
 // During rollout, only use old votes as manual hints for cache-only users.
 const legacy=!segments&&(res.status===400||res.status===404)
 if(legacy)res=await fetch(CACHE_ORIGIN+'/v1'+path,opts)
 if(!res.ok)throw Error('共享服务 HTTP '+res.status)
 if(segments)return null
 const data=await res.json()
 if(!['verified','pending'].includes(data.state))return null
 const verified=!legacy&&data.state==='verified'
 const list=sharedSegments(data.segments,duration,verified)
 if(!list)throw Error('已拒绝异常缓存')
 return {segments:list,cid,duration,source:'cloud',verified,at:Date.now()}
}
