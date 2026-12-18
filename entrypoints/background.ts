chrome.storage.local.setAccessLevel({accessLevel:'TRUSTED_CONTEXTS'})
chrome.runtime.onMessage.addListener((msg:any,sender:any,reply:Function)=>{
 if(msg.type!=='analyze'||!sender.url?.startsWith('https://www.bilibili.com/'))return
 const r=route(msg.url)
 if(!r||new URL(msg.url).origin!=='https://www.bilibili.com')return
 analyze(r,msg.review===true,sender.tab?.id).then(value=>reply(value)).catch(e=>reply({message:e instanceof SyntaxError?'返回格式异常':e.message}))
 return true
})
