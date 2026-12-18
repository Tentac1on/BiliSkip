function progressBar(video:HTMLVideoElement){
  const root=video.closest('#bilibili-player, #bilibiliPlayer, .bpx-player-container')||document
  return root.querySelector<HTMLElement>('.bpx-player-progress-schedule')||
   root.querySelector<HTMLElement>('.bpx-player-progress-wrap')||
   root.querySelector<HTMLElement>('.bpx-player-progress, .bilibili-player-video-progress')
}
function drawMarkers(video:HTMLVideoElement,segments:Segment[],duration:number,valid:()=>boolean){
 if(!segments.length||!video.closest)return ()=>{}
 let layer:HTMLElement|undefined
 function refresh(){
  const bar=progressBar(video)
  if(!valid()||!bar){layer?.remove();layer=undefined;return}
  if(layer?.parentElement===bar)return
  layer?.remove()
  layer=document.createElement('div')
  layer.setAttribute('aria-hidden','true')
  layer.style.cssText='position:absolute;left:0;right:0;top:50%;transform:translateY(-50%);height:4px;z-index:8;pointer-events:none;overflow:hidden'
  for(const s of segments){
   const mark=document.createElement('div')
   mark.style.cssText='position:absolute;top:0;height:100%;background:#22dc76;pointer-events:none;min-width:1px'
   mark.style.background=s.kind==='paid'?'#22dc76':'#ffcf32'
   mark.style.left=100*s.start/duration+'%'
   mark.style.width=100*(s.end-s.start)/duration+'%'
   layer.append(mark)
  }
  bar.append(layer)
 }
 refresh()
 const timer=setInterval(refresh,700)
 return ()=>{clearInterval(timer);layer?.remove()}
}
