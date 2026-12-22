function attach(video:HTMLVideoElement,segments:Segment[],notice:(s:number,undo:()=>void)=>void,valid:()=>boolean,
 offer:(skip:()=>void,stay:()=>void,kind:Segment["kind"])=>()=>void){
 const handled=new Set<Segment>()
 let active:Segment|undefined
 let remove=()=>{}
 function clear(){
  active=undefined
  remove()
  remove=()=>{}
 }
 function inside(s:Segment){
  return valid()&&!video.seeking&&video.currentTime>=s.start&&video.currentTime<s.end&&s.end<=video.duration
 }
 function skip(s:Segment){
  if(!inside(s))return
  const t=video.currentTime
  clear()
  handled.add(s)
  video.currentTime=s.end
  notice(Math.round(s.end-t),()=>{if(valid())video.currentTime=t})
 }
 function key(e:KeyboardEvent){
  if(!active||e.key!=='Enter'||e.repeat||e.isComposing||e.defaultPrevented||e.altKey||e.ctrlKey||e.metaKey||e.shiftKey)return
  if(e.composedPath().some((el:any)=>el.isContentEditable||el.closest?.('input,textarea,select,button,a[href],[role="textbox"],[role="button"]')))return
  if(!inside(active))return
  e.preventDefault()
  e.stopImmediatePropagation()
  skip(active)
 }
 function check(){
  if(active&&!inside(active))clear()
  if(!valid()||video.seeking||video.ended||active)return
  const s=segments.find(a=>!handled.has(a)&&inside(a))
  if(!s)return
  if(s.kind==='paid'){
   if(!video.paused)skip(s)
   return
  }
  active=s
  remove=offer(()=>skip(s),()=>{handled.add(s);clear()},s.kind)
 }
 video.addEventListener('timeupdate',check)
 video.addEventListener('seeking',clear)
 document.addEventListener?.('keydown',key,true)
 return ()=>{
  clear()
  video.removeEventListener('timeupdate',check)
  video.removeEventListener('seeking',clear)
  document.removeEventListener?.('keydown',key,true)
 }
}

// Never bridge even a short gap of unmarked content.
function bridgeGaps(segments:Segment[],duration?:number):Segment[]{
 const merged:Segment[]=[]
 for(const s of [...segments].sort((a,b)=>a.start-b.start)){
  const prev=merged.at(-1)
  if(prev&&prev.kind===s.kind&&s.start<=prev.end)prev.end=Math.max(prev.end,s.end)
  else merged.push({...s})
 }
 const only=merged[0]
 if(merged.length===1&&only.kind==='paid'&&only.start===0&&only.end===duration)only.kind='sponsored'
 return merged
}
