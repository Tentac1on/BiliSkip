declare const chrome:any
type Segment={start:number,end:number,kind:'paid'|'recommend'|'integrated'|'sponsored'}
type Cue={from:number,to:number,content:string}
type Route={bv:string,p:number}
const models={
 Gemini:'gemini-3.5-flash-lite',
 Qwen:'qwen3.5-flash',
 DeepSeek:'deepseek-flash',
 Custom:''
}
type Provider=keyof typeof models
type Config={mode?:'fast'|'smart'|'deep',endpoint?:string,protocol?:Protocol,full?:boolean,upload?:boolean,enabled:boolean,provider:Provider,model:string,key:string,audioKey?:string,audio?:boolean}
function route(url:string):Route|null{
 const u=new URL(url), bv=u.pathname.match(/^\/video\/(BV[a-zA-Z0-9]+)(?:\/|$)/)?.[1]
 const p=Number(u.searchParams.get('p')||1)
 return bv && Number.isSafeInteger(p)&&p>0 ? {bv,p}:null
}

type Protocol='chat'|'messages'
function customTarget(value:string,protocol:Protocol='chat',full=false){
 let url:URL
 try{url=new URL(value.trim())}catch{throw Error('请填写完整的 API 地址')}
 const local=['localhost','127.0.0.1'].includes(url.hostname)
 if(url.protocol!=='https:'&&!(local&&url.protocol==='http:'))throw Error('远程 API 必须使用 HTTPS')
 if(url.username||url.password||url.search||url.hash)throw Error('地址中不能包含账号、密钥、查询参数或锚点')
 const suffix=protocol==='messages'?'/messages':'/chat/completions'
 if(!full){
  const path=url.pathname.replace(/\/+$/,'')||'/v1'
  url.pathname=path.endsWith(suffix)?path:path+suffix
 }
 // Chrome host match patterns scope grants by scheme and hostname, independent of port.
 return {url:url.href,permission:url.protocol+'//'+url.hostname+'/*',local}
}
