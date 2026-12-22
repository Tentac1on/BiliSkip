// Fetch only the current video's DASH audio in the page's network context.
async function decodeTrack(bv:string,cid:number,duration:number){
 const response=await fetch('https://api.bilibili.com/x/player/playurl?bvid='+bv+'&cid='+cid+'&fnval=16&fnver=0&fourk=1',
  {credentials:'include',signal:AbortSignal.timeout(9000)})
 const json=await response.json()
 if(json.code!==0)throw Error('B 站音轨接口错误 '+json.code)
 const tracks=(json.data?.dash?.audio||[]).sort((a:any,b:any)=>a.bandwidth-b.bandwidth)
 if(!tracks.length)throw Error('没有可用的独立音轨')
 const urls=new Set<string>()
 for(const track of tracks){
  for(const src of [track.baseUrl||track.base_url,...(track.backupUrl||track.backup_url||[])]){
   if(typeof src==='string'&&/^https:\/\/[\w.-]+\.(bilivideo\.com|bilivideo\.cn|hdslb\.com)(:\d+)?\//i.test(src))urls.add(src)
  }
 }
 if(!urls.size)throw Error('未找到支持的音频地址')
 let reason='音轨下载失败'
 for(const src of [...urls].slice(0,3)){
  try{
   const res=await fetch(src,{credentials:'omit',signal:AbortSignal.timeout(18000)})
   if(!res.ok)throw Error('音轨 HTTP '+res.status)
   if(Number(res.headers.get('Content-Length'))>64000000)throw Error('音轨文件过大')
   const context=new OfflineAudioContext(1,1,8000)
   const buffer=await context.decodeAudioData(await res.arrayBuffer())
   if(Math.abs(buffer.duration-duration)>3)throw Error('音轨与视频时长不符')
   return buffer
  }catch(e){reason=e instanceof TypeError?'音轨下载失败，请检查网络或跨域限制':(e as Error).message}
 }
 throw Error(reason)
}
function encodeWave(buffer:AudioBuffer,start:number,end:number){
 const rate=buffer.sampleRate,lo=Math.round(start*rate),hi=Math.min(buffer.length,Math.round(end*rate))
 if(hi<=lo)throw Error('音频分段为空')
 const bytes=new Uint8Array(44+(hi-lo)*2),view=new DataView(bytes.buffer)
 const str=(i:number,s:string)=>{for(const ch of s)bytes[i++]=ch.charCodeAt(0)}
 const u32=(i:number,n:number)=>view.setUint32(i,n,true)
 const u16=(i:number,n:number)=>view.setUint16(i,n,true)
 str(0,'RIFF');u32(4,bytes.length-8);str(8,'WAVEfmt ');u32(16,16)
 u16(20,1);u16(22,1);u32(24,rate);u32(28,rate*2);u16(32,2);u16(34,16)
 str(36,'data');u32(40,bytes.length-44)
 const channels=Array.from({length:buffer.numberOfChannels},(_,i)=>buffer.getChannelData(i))
 for(let i=lo;i<hi;i++){
  let sample=0
  for(const ch of channels)sample+=ch[i]
  view.setInt16(44+2*(i-lo),Math.max(-1,Math.min(1,sample/channels.length))*32767,true)
 }
 const chunks=[]
 for(let i=0;i<bytes.length;i+=24576)chunks.push(btoa(String.fromCharCode(...bytes.subarray(i,i+24576))))
 return chunks.join('')
}
let decoded:AudioBuffer|undefined
async function audioPart(msg:any){
 const token=generation
 if(identity()!==msg.id||!Number.isSafeInteger(msg.cid))throw Error('视频已切换')
 statusText='字幕不足，正在识别音频…'
 const buf=decoded||await decodeTrack(route(location.href)!.bv,msg.cid,msg.duration)
 if(token!==generation||identity()!==msg.id)throw Error('视频已切换')
 decoded=buf // Released by update() after the final review or a route change.
 return {data:encodeWave(buf,msg.start,msg.end)}
}
chrome.runtime.onMessage.addListener((msg:any,_:any,reply:Function)=>{
 if(msg.type!=='audioPart')return
 audioPart(msg).then(value=>reply(value)).catch(e=>reply({error:e.message}))
 return true
})
