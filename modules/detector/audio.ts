function mergeAudio(parts:Segment[],duration:number){
 const result:Segment[]=[]
 for(const s of parts.sort((a,b)=>a.start-b.start)){
  const last=result.at(-1)
  if(last&&s.start<last.end){
   if(s.kind!==last.kind)last.kind='recommend'
   last.end=Math.max(last.end,s.end)
  }
  else result.push({...s})
 }
 if(result.some(s=>s.end-s.start>Math.min(300,duration*.65)))throw Error('音频识别片段过长，暂停跳过')
 return result
}
async function detectAudio(c:Config,r:Route,cid:number,title:string,duration:number,tabId:number){
 const key=c.provider==='Gemini'?c.key:c.audioKey
 if(!key)throw Error('字幕不足，请配置 Gemini 音频密钥')
 if(duration>3600)throw Error('音频识别暂限一小时以内的视频')
 const model=c.provider==='Gemini'?c.model:models.Gemini
 const url='https://generativelanguage.googleapis.com/v1beta/models/'+encodeURIComponent(model)+':generateContent'
 const parts:Segment[]=[]
 for(let start=0;start<duration;start+=780){
  const end=Math.min(start+800,duration)
  const chunk=await chrome.tabs.sendMessage(tabId,{type:'audioPart',id:r.bv+':'+r.p,cid,duration,start,end})
  if(!chunk?.data)throw Error(chunk?.error||'音轨读取失败')
  const latest=(await chrome.storage.local.get('config')).config
  if(!latest?.enabled||latest.audio===false||latest.provider!==c.provider||key!==(latest.provider==='Gemini'?latest.key:latest.audioKey))throw Error('设置已变更，停止音频分析')
  const prompt=promotionRules+'只输出 JSON {"segments":[{"start":数字,"end":数字,"kind":"paid"}]}。相对本音频开头的秒数，不是分秒格式。范围0到'+(end-start)+'秒。无广告返回空数组。视频标题：'+title
  const body={contents:[{parts:[{text:prompt},{inlineData:{mimeType:'audio/wav',data:chunk.data}}]}],generationConfig:{responseMimeType:'application/json'}}
  const res=await request(url,{method:'POST',headers:{'Content-Type':'application/json','x-goog-api-key':key},body:JSON.stringify(body)})
  const raw=res.candidates?.[0]?.content?.parts?.filter((p:any)=>!p.thought).map((p:any)=>p.text).join('')
  if(!raw)throw Error('Gemini 未返回音频结果')
  const items=JSON.parse(raw).segments
  if(!Array.isArray(items))throw Error('音频结果格式错误')
  for(const s of items){
   if(!Number.isFinite(s?.start)||!Number.isFinite(s?.end)||s.start<0||s.end<=s.start||s.end>end-start)throw Error('音频时间戳无效')
   parts.push({start:start+s.start,end:start+s.end,kind:classify(s.kind)})
  }
  if(end===duration)break
 }
 return mergeAudio(parts,duration)
}
