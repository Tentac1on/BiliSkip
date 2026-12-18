declare const chrome:any
type Segment={start:number,end:number,kind:'paid'|'recommend'}
type Cue={from:number,to:number,content:string}
type Route={bv:string,p:number}
const models={
 Gemini:'gemini-3.5-flash-lite',
 Qwen:'qwen3.5-flash',
 DeepSeek:'deepseek-flash'
}
type Provider=keyof typeof models
type Config={upload?:boolean,enabled:boolean,provider:Provider,model:string,key:string,audioKey?:string,audio?:boolean}
function route(url:string):Route|null{
 const u=new URL(url), bv=u.pathname.match(/^\/video\/(BV[a-zA-Z0-9]+)(?:\/|$)/)?.[1]
 const p=Number(u.searchParams.get('p')||1)
 return bv && Number.isSafeInteger(p)&&p>0 ? {bv,p}:null
}
