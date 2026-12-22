let statusText='等待播放器',active='',generation=0
let current:HTMLVideoElement|null=null
let detach=()=>{},toast:HTMLElement|undefined
function panel(optional=false){
 toast?.remove()
 const el=document.createElement(optional?'div':'button')
 toast=el
 if(!optional)el.setAttribute?.('type','button')
 el.style.cssText='position:fixed;right:0;bottom:0;margin:0;z-index:2147483647;border:none;background:#142539;color:white;font:15px sans-serif;padding:10px 16px;border-radius:10px 0 0 10px;cursor:pointer'

 const video=current
 function position(){
  if(!el.isConnected||!video||video!==current)return
  const host=document.fullscreenElement||document.body
  if(el.parentElement!==host)host.append(el)
  const box=video.getBoundingClientRect()
  const bar=progressBar(video)?.getBoundingClientRect()
  const y=bar&&bar.width>0&&bar.top>box.top&&bar.top<=box.bottom?bar.top:box.bottom-52
  el.style.right=(window.innerWidth-box.right)+'px'
  el.style.bottom=(window.innerHeight-y+10)+'px'
  el.style.visibility=box.width&&box.height?'visible':'hidden'
  requestAnimationFrame(position)
 }
 ;(document.fullscreenElement||document.body).append(el)
 position()
 return el
}
function notice(seconds:number,undo:()=>void){
 const el=panel()
 el.textContent='已跳过 '+seconds+' 秒　·　撤销'
 el.onclick=()=>{undo();el.remove()}
 setTimeout(()=>el.remove(),8000)
}
function offer(skip:()=>void,stay:()=>void,kind:Segment["kind"]){
 const el=panel(true)
 const action=document.createElement('button')
 action.type='button'
 const label=kind==='sponsored'?'整期商业合作':kind==='integrated'?'含正片的植入':'推荐内容'
 action.textContent=label+'　跳过 ↵ Enter'
 action.style.cssText='border:0;background:transparent;color:#ffdb62;font:inherit;cursor:pointer'
 action.onclick=skip
 el.append(action)
 const keep=document.createElement('button')
 keep.type='button'
 keep.textContent='继续看'
 keep.style.cssText='margin-left:14px;padding:3px 8px;color:#fff;background:#33475d;border:0;border-radius:6px;cursor:pointer'
 keep.onclick=e=>{e.stopPropagation();stay()}
 el.append(keep)
 return ()=>el.remove()
}
function player(){
 return document.querySelector<HTMLVideoElement>('#bilibili-player video, .bpx-player-video-wrap video, #bilibiliPlayer video')
}
function identity(){
 const r=route(location.href)
 return r?r.bv+':'+r.p:''
}
function update(force=false,review=false){
 const id=identity(),v=player()
 if(!force&&active===id&&current===v)return
 active=id
 current=v
 const token=++generation
 decoded=undefined
 detach()
 toast?.remove()
 statusText='等待普通视频播放器'
 if(!v||!id)return
 statusText='正在获取字幕并分析…'
 const valid=()=>generation===token&&identity()===id&&player()===v
 chrome.runtime.sendMessage({type:'analyze',review,url:location.origin+location.pathname+'?p='+route(location.href)!.p}).then((res:any)=>{
  if(!valid())return
  decoded=undefined
  statusText=res.message
  if(!res.segments)return
  statusText=res.warning||(res.source==='cloud'&&!res.verified?'社区候选，仅可手动跳过':res.segments.length?'识别成功':'识别完成，未发现广告')
  const ready=()=>valid()&&Math.abs(v.duration-res.duration)<3
  const segments=bridgeGaps(res.segments,res.duration)
  const stop=attach(v,segments,notice,ready,offer)
  const clear=drawMarkers(v,segments,res.duration,ready)
  detach=()=>{stop();clear()}
 }).catch(()=>{if(valid()){decoded=undefined;statusText='连接失败，请刷新页面'}})
}
chrome.runtime.onMessage.addListener((msg:any,_sender:any,reply:Function)=>{
 if(msg.type==='status')reply(statusText)
 if(msg.type==='review'){update(true,true);reply(statusText)}
 if(msg.type==='reload'){update(true);reply(statusText)}
})
setInterval(update,600)
update()

// Retry using the open page's Bilibili session. Only return caption metadata.
chrome.runtime.onMessage.addListener((msg:any,_sender:any,reply:(value:unknown)=>void)=>{
 if(msg.type!=='tracks')return
 if(msg.bv!==route(location.href)?.bv||!Number.isSafeInteger(msg.cid)){
  reply({error:'页面已切换'})
  return
 }
 fetch('https://api.bilibili.com/x/player/wbi/v2?bvid='+msg.bv+'&cid='+msg.cid,{
  credentials:'include',signal:AbortSignal.timeout(8000)
 }).then(r=>r.json()).then(json=>{
  reply(json.code===0?{subtitle:json.data?.subtitle}:{error:'网页接口 '+json.code})
 }).catch(()=>reply({error:'网页接口不可用'}))
 return true
})
