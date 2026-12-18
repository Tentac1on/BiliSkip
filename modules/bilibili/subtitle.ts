async function request(url:string,init:RequestInit={}){
 const res=await fetch(url,{redirect:'error',signal:AbortSignal.timeout(init.method?26000:12000),...init})
 if(!res.ok) throw Error('HTTP '+res.status)
 return res.json()
}
async function bili(path:string){
 const json=await request('https://api.bilibili.com/x/'+path,{credentials:'include'})
 if(json.code!==0)throw Error('B站接口 '+json.code)
 return json.data
}
async function metadata({bv,p}:Route){
 const info=await bili('web-interface/view?bvid='+bv)
 const page=info.pages.find((v:any)=>v.page===p)
 if(!page)throw Error('未找到分 P')
 return {cid:page.cid,duration:page.duration,title:info.title+' '+page.part}
}
function coverage(rows:Cue[],duration:number){
 // Count actual time covered once, even when lines overlap.
 let covered=0,end=0,gap=0
 for(const row of rows){
  gap=Math.max(gap,row.from-end)
  covered+=Math.max(0,row.to-Math.max(end,row.from))
  end=Math.max(end,row.to)
 }
 const span=end-(rows[0]?.from??0)
 const ok=duration>0&&span>=duration*0.9&&Math.max(gap,duration-end)<=Math.max(30,Math.min(90,duration*0.1))&&covered>=duration*0.15&&rows.length>=Math.ceil(duration/20)
 return {ok,span,covered}
}
async function subtitles(bv:string,cid:number,duration:number,tabId?:number){
 const query='?bvid='+bv+'&cid='+cid
 const log:string[]=[]
 const seen=new Set<string>()
 async function select(data:any){
  const tracks=(data?.subtitle?.subtitles||[]).filter((t:any)=>t.subtitle_url)
  const chinese=(t:any)=>/zh|cn/i.test(t.lan)
  tracks.sort((a:any,b:any)=>Number(chinese(b))-Number(chinese(a)))
  const candidates:{rows:Cue[],lang:string,score:number}[]=[]
  for(const track of tracks.slice(0,8)){
   const lang=String(track.lan||'未知')
   try{
    const url=new URL(track.subtitle_url,'https://www.bilibili.com')
    if(url.protocol!=='https:'||! /\.(hdslb|bilibili)\.com$/.test(url.hostname))continue
    if(seen.has(url.href))continue
    seen.add(url.href)
    const {body}=await request(url.href)
    const rows:Cue[]=body.filter((r:Cue)=>Number.isFinite(r.from)&&r.from>=0&&Number.isFinite(r.to)&&r.to>r.from&&r.to<=duration+5&&typeof r.content==='string'&&r.content.trim()).sort((a:Cue,b:Cue)=>a.from-b.from)
    const {ok,span,covered}=coverage(rows,duration)
    log.push(lang+' '+rows.length+'行 / 跨度'+Math.round(span)+'秒')
    if(ok)candidates.push({rows,lang,score:(span+covered)/duration+(chinese(track)?0.4:0)})
   }catch{log.push(lang+' 下载失败')}
  }
  return candidates.sort((a,b)=>b.score-a.score)[0]
 }
 let hit
 try{hit=await select(await bili('player/v2'+query))}catch{log.push('主接口不可用')}
 if(!hit&&tabId!==undefined){
  try{
   const data=await chrome.tabs.sendMessage(tabId,{type:'tracks',bv,cid})
   if(data?.error)log.push(data.error)
   else hit=await select(data)
  }catch{log.push('网页接口不可用')}
 }
 if(!hit)throw Error('无可用字幕或字幕不完整，未调用 AI · 视频 '+duration+' 秒 · '+(log.join('，')||'请检查登录状态和 CC 字幕'))
 return hit
}
