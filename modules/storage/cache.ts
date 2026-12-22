const pending=new Map<string,Promise<any>>()
async function analyze(r:Route,review=false,tabId?:number){
 const {config:c}:{config:Config}=await chrome.storage.local.get('config')
 if(!c?.enabled)return {message:'请先在插件中配置并启用'}
 const {cid,title,duration}=await metadata(r)
 const target=c.provider==='Custom'?customTarget(c.endpoint||'',c.protocol,c.full):null
 const canAnalyze=!!c.key||!!target?.local
 const id=['v6',c.mode||'smart',c.audio!==false,r.bv,cid,c.provider,c.model].join(':')+(target?JSON.stringify([target.url,c.protocol]):'')
 const saved=(await chrome.storage.local.get(id))[id]
 if(saved&&!review&&(saved.segments.length||Date.now()-saved.at<86400000))return {...saved,message:'本地缓存'}
 const remoteId=['shared2',CACHE_ORIGIN,r.bv,cid,duration].join(':')
 const job=[id,CACHE_ORIGIN,canAnalyze,c.upload,review].join('|')
 if(pending.has(job))return pending.get(job)
 const task=(async()=>{
  if((!review&&c.mode!=='deep')||!canAnalyze){
   const hit=(await chrome.storage.local.get(remoteId))[remoteId]
   if(!review&&hit&&Date.now()-hit.at<(hit.verified?3600000:300000)&&(!canAnalyze||hit.verified))return hit
   let remote
   try{remote=await cloudCall(r.bv,cid,duration)}
   catch{if(!canAnalyze)throw Error('共享服务不可用，未调用模型')}
   if(remote&&(remote.verified||!canAnalyze)){
    await chrome.storage.local.set({[remoteId]:remote})
    return remote
   }
   if(!canAnalyze)return {message:'暂无可用共享结果'}
  }
  let track
  try{track=await subtitles(r.bv,cid,duration,tabId)}
  catch(e){
   if(tabId===undefined)throw e
   if(c.audio===false)throw Error('字幕不足，音频识别已关闭')
  }
  const segments=track?await detect(c,title,track.rows,duration,review):
    await detectAudio(c,r,cid,title,duration,tabId!)
  const result={segments,cid,duration,source:track?'subtitle':'audio',at:Date.now()}
  await chrome.storage.local.set({[id]:result})
  if(c.upload===true){
   const latest=(await chrome.storage.local.get('config')).config
   if(latest?.enabled&&latest.upload===true){
    try{await cloudCall(r.bv,cid,duration,segments)}
    catch{return {...result,warning:'识别成功，未能共享'}}
   }
  }
  return {...result,message:'分析完成'}
 })()
 pending.set(job,task)
 try{return await task}finally{pending.delete(job)}
}
