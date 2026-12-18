const pending=new Map<string,Promise<any>>()
async function analyze(r:Route,review=false,tabId?:number){
 const {config:c}:{config:Config}=await chrome.storage.local.get('config')
 if(!c?.enabled||!c.key)return {message:'请先在插件中配置并启用'}
 const {cid,title,duration}=await metadata(r)
 const id=['v5',c.audio!==false,r.bv,cid,c.provider,c.model].join(':')
 const saved=(await chrome.storage.local.get(id))[id]
 if(saved&&!review&&(saved.segments.length||Date.now()-saved.at<86400000))return {...saved,message:'本地缓存'}
 if(pending.has(id))return pending.get(id)
 const task=(async()=>{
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
  return {...result,message:'分析完成'}
 })()
 pending.set(id,task)
 try{return await task}finally{pending.delete(id)}
}
