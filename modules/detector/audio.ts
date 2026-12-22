function mergeAudio(parts:Segment[]){
 const result:Segment[]=[]
 for(const s of parts.sort((a,b)=>a.start-b.start)){
  const last=result.at(-1)
  if(last&&s.start<last.end){
   if(s.kind!==last.kind)last.kind='recommend'
   last.end=Math.max(last.end,s.end)
  }
  else result.push({...s})
 }
 return result
}
async function detectAudio(c:Config,r:Route,cid:number,title:string,duration:number,tabId:number){
 const key=c.provider==='Gemini'?c.key:(c.audioKey||'')
 if(!key)throw Error('字幕不足，请配置 Gemini 音频密钥')
 if(duration>3600)throw Error('音频识别暂限一小时以内的视频')
 const model=c.provider==='Gemini'?c.model:models.Gemini
 const url='https://generativelanguage.googleapis.com/v1beta/models/'+encodeURIComponent(model)+':generateContent'
 const parts:Segment[]=[]
 async function listen(start:number,end:number,candidate?:Candidate){
  const chunk=await chrome.tabs.sendMessage(tabId,{type:'audioPart',id:r.bv+':'+r.p,cid,duration,start,end})
  if(!chunk?.data)throw Error(chunk?.error||'音轨读取失败')
  const latest=(await chrome.storage.local.get('config')).config
  if(!latest?.enabled||latest.audio===false||latest.provider!==c.provider||key!==(latest.provider==='Gemini'?latest.key:latest.audioKey))throw Error('设置已变更，停止音频分析')
  const prompt=promotionRules+(candidate?auditRules:'')+'按本段音频相对秒数返回。'+JSON.stringify({title,duration,offset:start,length:end-start,candidate})
  const body={contents:[{parts:[{text:prompt},{inlineData:{mimeType:'audio/wav',data:chunk.data}}]}],generationConfig:{responseMimeType:'application/json'}}
  const res=await request(url,{method:'POST',headers:{'Content-Type':'application/json','x-goog-api-key':key},body:JSON.stringify(body)})
  const raw=res.candidates?.[0]?.content?.parts?.filter((p:any)=>!p.thought).map((p:any)=>p.text).join('')
  if(!raw)throw Error('Gemini 未返回音频结果')
  return candidates(raw,end-start,false).map(s=>({...s,start:start+s.start,end:start+s.end}))
 }
 for(let start=0;start<duration;start+=780){
  const end=Math.min(start+800,duration)
  const items=await listen(start,end)
  const reviewed=await adjudicate(c,items,async s=>{
   const i=items.indexOf(s)
   const lo=Math.max(items[i-1]?.end??start,s.start-15),hi=Math.min(items[i+1]?.start??end,s.end+15)
   return listen(lo,hi,{...s,start:s.start-lo,end:s.end-lo})
  })
  parts.push(...reviewed)
  if(end===duration)break
 }
 return mergeAudio(parts)
}
