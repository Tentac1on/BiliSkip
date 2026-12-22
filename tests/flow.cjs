const {test}=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs')
function parse(raw,rows,duration){
 const {bg}=mock('Gemini')
 return bg.toTimes(bg.candidates(raw,rows.length,true).map(bg.segment),rows,duration)
}
const url='https://www.bilibili.com/video/BV12345678/'
function run(name,env){
 vm.createContext(env)
 vm.runInContext(fs.readFileSync('dist/'+name+'.js','utf8'),env)
 return env
}
function mock(provider){
 const db={config:{provider,enabled:true,model:'test',key:'fake'}}
 const urls=[]
 const bg=run('background',{URL,AbortSignal,chrome:{storage:{local:{setAccessLevel(){},get:async()=>db,set:async x=>Object.assign(db,x)}},runtime:{onMessage:{addListener(){}}}},
 fetch:async (u,opt)=>{
 urls.push(u)
 let data
 if(u.includes('/view?'))data={code:0,data:{title:'test',pages:[1,2,3].map(page=>({page,cid:page,duration:100}))}}
 else if(u.includes('/player/'))data={code:0,data:{subtitle:{subtitles:u.endsWith('3')?[]:[{lan:'zh',subtitle_url:'//i.hdslb.com/t'}]}}}
 else if(u.includes('hdslb')) data={body:Array.from({length:10},(_,i)=>({from:i*10,to:i*10+10,content:'字幕'}))}
 else{
 const text='{"segments":[{"start":1,"end":3,"kind":"paid","skippable":true,"uncertain":false},{"start":5,"end":6,"kind":"recommend"}]}'
 assert.ok(opt.body.includes('字幕'))
 data=provider==='Gemini'?{candidates:[{content:{parts:[{text}]}}]}:{choices:[{message:{content:text}}]}
 }
 return {ok:true,json:async()=>data}
 }})
 return {bg,urls,db}
}
for(const provider of ['Gemini','Qwen','DeepSeek']){
 test(provider+' 分P、字幕、两段广告、缓存、无字幕',async()=>{
 const {bg,urls}=mock(provider)
 const a=await bg.analyze(bg.route(url))
 assert.equal(JSON.stringify(a.segments),'[{"start":10,"end":30,"kind":"paid"},{"start":50,"end":60,"kind":"recommend"}]')
 assert.equal((await bg.analyze(bg.route(url))).message,'本地缓存')
 assert.equal((await bg.analyze(bg.route(url+'?p=2'))).cid,2)
 await assert.rejects(bg.analyze(bg.route(url+'?p=3')),/无可用字幕/)
 assert.equal(urls.filter(u=>u.includes('hdslb')).length,2)
 })
}
test('拒绝越界及重叠',()=>{
 const {bg}=mock('Qwen')
 for(const end of [10,-1,0,1.5])assert.throws(()=>parse(JSON.stringify({segments:[{start:0,end}]}),[{from:1,to:2}],100))
 assert.throws(()=>parse('{"segments":[{"start":0,"end":1},{"start":0,"end":1}]}',[{from:1,to:2}],100))
})
test('切P丢弃迟到结果、撤销回看、第二段跳过、切出停用',async()=>{
 const v=Object.assign(new EventTarget(),{duration:100,currentTime:12})
 const tick=()=>v.dispatchEvent(new Event('timeupdate'))
 const requests=[]
 let button
 const ctx=run('content',{URL,location:new URL(url),setInterval(){},setTimeout(){},
 document:{querySelector:()=>v,body:{append(el){button=el}},createElement:()=>({style:{},remove(){}})},
 chrome:{runtime:{onMessage:{addListener(){}},sendMessage:()=>new Promise(r=>requests.push(r))}}})
 ctx.location=new URL(url+'?p=2')
 ctx.update()
 requests[0]({segments:[{start:10,end:40,kind:'paid'}],duration:100})
 await new Promise(setImmediate)
 tick();assert.equal(v.currentTime,12)
 requests[1]({segments:[{start:10,end:30,kind:'paid'},{start:50,end:60,kind:'paid'}],duration:100})
 await new Promise(setImmediate)
 tick();assert.equal(v.currentTime,30)
 button.onclick();tick();assert.equal(v.currentTime,12)
 v.currentTime=52;tick();assert.equal(v.currentTime,60)
 ctx.location=new URL(url);ctx.update();tick();assert.equal(v.currentTime,60)
})
test('空结果可复核，重新分析覆盖旧缓存',async()=>{
 const {bg}=mock('Gemini')
 let calls=0
 bg.detect=async(c,title,rows,duration,review)=>{
  calls++
  return review?[{start:10,end:30,kind:'paid'}]:[]
 }
 const r=bg.route(url)
 assert.equal((await bg.analyze(r)).segments.length,0)
 assert.equal((await bg.analyze(r)).source,'subtitle')
 assert.equal((await bg.analyze(r,true)).segments.length,1)
 assert.equal((await bg.analyze(r)).segments.length,1)
 assert.equal(calls,2)
})
function shortTrack(){
 const env=mock('Gemini')
 const bg=env.bg
 bg.metadata=async()=>({duration:679,cid:1,title:'示例'})
 const first={lan:'zh-CN',subtitle_url:'//i.hdslb.com/short'}
 const second={lan:'ai-zh',subtitle_url:'//i.hdslb.com/full'}
 bg.bili=async()=>({subtitle:{subtitles:[first]}})
 bg.request=async u=>({body:u.endsWith('short')?[{from:0,to:1,content:'一'},{from:1,to:3,content:'二'}]:
 Array.from({length:225},(_,i)=>({from:i*3,to:i*3+3,content:'正常字幕'}))})
 return {...env,first,second}
}
test('679秒视频只有3秒字幕时不请求模型、不缓存',async()=>{
 const {bg,db}=shortTrack()
 let calls=0
 bg.detect=async()=>{calls++;return []}
 await assert.rejects(bg.analyze(bg.route(url)),/未调用 AI.*679.*2行/)
 assert.equal(calls,0)
 assert.deepEqual(Object.keys(db),['config'])
})
test('优先使用完整轨，忽略三秒残缺中文轨',async()=>{
 const {bg,first,second}=shortTrack()
 bg.bili=async()=>({subtitle:{subtitles:[first,second]}})
 assert.equal((await bg.subtitles('BV123',1,679)).rows.length,225)
})
test('后台仅有残轨时重试网页会话',async()=>{
 const {bg,second}=shortTrack()
 bg.chrome.tabs={sendMessage:async()=>({subtitle:{subtitles:[second]}})}
 assert.equal((await bg.subtitles('BV123',1,679,7)).lang,'ai-zh')
})
test('残缺字幕自动用 Gemini 音轨，不泄露其他提供商的密钥，复用缓存',async()=>{
 const {bg,db}=shortTrack()
 db.config={enabled:true,key:'qwen-test',provider:'Qwen',audioKey:'gemini-test'}
 let count=0
 bg.chrome.tabs={sendMessage:async(id,msg)=>msg.type==='tracks'?{}:{data:'YQ=='}}
 bg.request=async(u,opt)=>{
  if(!opt)return {body:[]}
  count++
  assert.match(u,/generativelanguage/)
  assert.equal(opt.headers['x-goog-api-key'],'gemini-test')
  assert.equal(JSON.parse(opt.body).contents[0].parts[1].inlineData.mimeType,'audio/wav')
  return {candidates:[{content:{parts:[{text:'{"segments":[{"start":21,"end":46}]}'}]}}]}
 }
 const a=await bg.analyze(bg.route(url),false,4)
 assert.equal(a.source,'audio')
 assert.equal(a.segments[0].end,46)
 await bg.analyze(bg.route(url),false,4)
 assert.equal(count,1)
 db.config.audio=false
 await assert.rejects(bg.analyze(bg.route(url),false,4),/已关闭/)
 assert.equal(count,1)
})
test('长音频分段对齐和重叠合并，拒绝越界',async()=>{
 const {bg,db}=mock('Gemini')
 bg.chrome.tabs={sendMessage:async()=>({data:'fake'})}
 const chunks=[[765,800],[0,38],[1,950]]
 bg.request=async()=>{
  const [start,end]=chunks.shift()
  return {candidates:[{content:{parts:[{text:JSON.stringify({segments:[{start,end}]})}]}}]}
 }
 const call=()=>bg.detectAudio(db.config,bg.route(url),1,'',1000,1)
 assert.equal(JSON.stringify(await call()),'[{"start":765,"end":818,"kind":"recommend"}]')
 await assert.rejects(call(),/时间戳/)
})
test('WAV 单声道编码、原进度条位置、清理与弹窗状态',async()=>{
 const v=Object.assign(new EventTarget(),{duration:100,closest:()=>root})
 let overlay,resolve,status
 const bar={append(e){overlay=e;e.parentElement=bar}}
 const root={querySelector:()=>bar}
 const ctx=run('content',{URL,location:new URL(url),btoa,setInterval(){},clearInterval(){},setTimeout(){},
 document:{querySelector:()=>v,createElement:()=>({style:{},children:[],setAttribute(){},append(e){this.children.push(e)},remove(){overlay=null}})},
 chrome:{runtime:{onMessage:{addListener(f){if(String(f).includes('statusText'))status=f}},sendMessage:()=>new Promise(r=>resolve=r)}}})
 const wave=Buffer.from(ctx.encodeWave({numberOfChannels:2,sampleRate:8000,length:8000,getChannelData:()=>new Float32Array(8000)},0,1),'base64')
 assert.equal(wave.toString('ascii',0,4),'RIFF')
 assert.equal(wave.length,16044)
 resolve({duration:100,segments:[{start:25,end:35,kind:'paid'}],message:'test'})
 await new Promise(setImmediate)
 assert.equal(overlay.children[0].style.left,'25%')
 assert.equal(overlay.children[0].style.width,'10%')
 status({type:'status'},null,s=>assert.equal(s,'识别成功'))
 ctx.location=new URL(url+'?p=2');ctx.update()
 assert.equal(overlay,null)
})
test('仅合并连续片段，保留短暂正片，不改缓存',()=>{
 const ctx=run('content',{URL,location:new URL('https://www.bilibili.com'),setInterval(){},document:{querySelector:()=>null},chrome:{runtime:{onMessage:{addListener(){}}}}})
 const raw=[{start:1,end:10},{start:10,end:20},{start:20,end:36},{start:41.1,end:50}]
 assert.equal(JSON.stringify(ctx.bridgeGaps(raw)),'[{"start":1,"end":36},{"start":41.1,"end":50}]')
 assert.equal(raw[0].end,10)
 assert.equal(ctx.bridgeGaps([{start:0,end:99,kind:'paid'},{start:100,end:120,kind:'paid'}],120).length,2)
 assert.equal(ctx.bridgeGaps([{start:0,end:120,kind:'paid'}],120)[0].kind,'sponsored')
})
test('同一绿色区间一次跳完，右侧提示跟随播放器位置',async()=>{
 let resolve,layer,button,frame
 const box={top:50,right:970,bottom:650,width:900,height:600}
 const bar={append(el){layer=el},getBoundingClientRect:()=>({top:596,width:850})}
 const video=Object.assign(new EventTarget(),{duration:100,currentTime:10,closest:()=>({querySelector:()=>bar}),getBoundingClientRect:()=>box})
 const doc={querySelector:()=>video,body:{append(el){button=el;el.isConnected=true;el.parentElement=this}},createElement:()=>({style:{},children:[],setAttribute(){},append(el){this.children.push(el)},remove(){this.isConnected=false}})}
 run('content',{URL,location:new URL(url),document:doc,window:{innerWidth:1200,innerHeight:800},requestAnimationFrame(f){frame=f},setInterval(){},setTimeout(){},chrome:{runtime:{onMessage:{addListener(){}},sendMessage:()=>new Promise(r=>resolve=r)}}})
 resolve({duration:100,segments:[{start:10,end:20,kind:'paid'},{start:20,end:40,kind:'paid'}]})
 await new Promise(setImmediate)
 assert.equal(layer.children.length,1)
 assert.equal(layer.children[0].style.width,'30%')
 video.dispatchEvent(new Event('timeupdate'))
 assert.equal(video.currentTime,40)
 assert.equal(button.style.right,'230px')
 assert.equal(button.style.bottom,'214px')
 box.right=1100;frame();assert.equal(button.style.right,'100px')
 button.onclick();video.dispatchEvent(new Event('timeupdate'));assert.equal(video.currentTime,10)
})
test('软广无需明确赞助词；同一品牌的自愿建议只标黄',()=>{
 const {bg}=mock('Gemini')
 const rows=['用这个工具也可以','今天说回课程','这款耳机降噪续航全面升级','搜索专属口令立减','继续看实验'].map((content,i)=>({content,from:i*5,to:i*5+5}))
 const out=parse('{"segments":[{"start":0,"end":1,"kind":"recommend"},{"start":2,"end":4,"kind":"paid","skippable":true,"uncertain":false}]}',rows,25)
 assert.equal(out[0].kind,'recommend')
 assert.equal(out[1].kind,'paid')
 assert.equal(bg.classify(undefined),'recommend')
})
test('黄色默认播放，输入区回车不触发，Enter 跳过，继续看和跨类别隔离',async()=>{
 let resolve,layer,button,key
 const bar={append(e){layer=e}}
 const v=Object.assign(new EventTarget(),{duration:100,currentTime:11,closest:()=>({querySelector:()=>bar})})
 const doc={addEventListener(t,f){key=f},querySelector:()=>v,body:{append(el){button=el}},createElement:()=>({style:{},children:[],setAttribute(){},append(e){this.children.push(e)},remove(){this.removed=true}})}
 run('content',{URL,location:new URL(url),document:doc,setInterval(){},setTimeout(){},chrome:{runtime:{onMessage:{addListener(){}},sendMessage:()=>new Promise(r=>resolve=r)}}})
 resolve({duration:100,segments:[{start:10,end:20,kind:'recommend'},{start:21,end:30,kind:'paid'},{start:31,end:40,kind:'recommend'}]})
 await new Promise(setImmediate)
 assert.equal(layer.children.length,3)
 assert.equal(layer.children[0].style.background,'#ffcf32')
 const tick=()=>v.dispatchEvent(new Event('timeupdate'))
 tick();assert.equal(v.currentTime,11)
 const enter={key:'Enter',preventDefault(){},stopImmediatePropagation(){},composedPath:()=>[{closest:()=>true}]}
 key(enter);assert.equal(v.currentTime,11)
 key({...enter,composedPath:()=>[]});assert.equal(v.currentTime,20)
 v.currentTime=22;tick();assert.equal(v.currentTime,30)
 v.currentTime=32;tick();button.children[1].onclick({stopPropagation(){}})
 key({...enter,composedPath:()=>[]});assert.equal(v.currentTime,32)
})
const service='https://biliskip-cache.tentac1on.workers.dev'
test('只向共享服务发送区间白名单，无凭证，无字幕，无密钥',async()=>{
 const {bg,db}=mock('Gemini')
 db.config.cloud='https://other.demo.workers.dev'
 db.config.upload=true
 db.config.key='secret-marker'
 const real=bg.fetch, calls=[]
 bg.fetch=async (u,o)=>{
  if(!u.startsWith(service))return real(u,o)
  calls.push([u,o])
  return {ok:true,json:async()=>({state:'miss'})}
 }
 await bg.analyze({bv:'BV1XumozJEBJ',p:1})
 assert.equal(calls.length,2)
 assert.equal(calls[1][1].credentials,'omit')
 assert.equal(calls[1][1].redirect,'error')
 assert.deepEqual(Object.keys(calls[1][1].headers),['Content-Type'])
 assert.deepEqual(Object.keys(JSON.parse(calls[1][1].body)[0]).sort(),['end','kind','start'])
 assert.doesNotMatch(JSON.stringify(calls),/secret-marker|字幕|Authorization|x-goog/i)
})
test('无密钥用户只查缓存，待核验结果不可自动跳过',async()=>{
 const {bg,db}=mock('Gemini')
 db.config.key=''
 bg.metadata=async()=>({cid:1,duration:100})
 bg.fetch=async()=>({ok:true,json:async()=>({state:'pending',segments:[{start:5,end:20,kind:'paid'}]})})
 const r={bv:'BV1XumozJEBJ',p:1}
 assert.equal((await bg.analyze(r)).segments[0].kind,'recommend')
 bg.fetch=async()=>{throw Error('offline')}
 await assert.rejects(bg.analyze(r,true),/共享服务不可用/)
})
test('拒绝云端越界区间，已核验空结果避免模型请求',async()=>{
 const {bg,db}=mock('Gemini')
 assert.equal(bg.sharedSegments([{start:0,end:101,kind:'paid'}],100,true),null)
 bg.metadata=async()=>({cid:1,duration:100})
 bg.fetch=async()=>({ok:true,json:async()=>({state:'verified',segments:[]})})
 assert.equal((await bg.analyze({bv:'BV1XumozJEBJ',p:1})).source,'cloud')
})
test('固定后台服务，默认只查询，忽略旧地址与旧授权',async()=>{
 const {bg,db}=mock('Gemini')
 Object.assign(db.config,{cloud:'https://other.demo.workers.dev',share:true})
 const real=bg.fetch,calls=[]
 bg.fetch=async(u,o)=>{
  if(!u.includes('workers.dev'))return real(u,o)
  calls.push([u,o.method||'GET'])
  return {ok:true,json:async()=>({state:'miss'})}
 }
 await bg.analyze({bv:'BV1XumozJEBJ',p:1})
 assert.deepEqual(calls,[[service+'/v2/BV1XumozJEBJ/1/100','GET']])
 const manifest=require('../dist/manifest.json')
 assert.deepEqual(manifest.host_permissions.filter(x=>x.includes('workers.dev')),[service+'/*'])
 for(const file of ['popup.html','popup.js','content.js'])assert.doesNotMatch(fs.readFileSync('dist/'+file,'utf8'),/workers\.dev|readCloud|Workers 地址/)
})
test('分析期间撤销上传后不再提交',async()=>{
 const {bg,db}=mock('Gemini')
 db.config.upload=true
 const detect=bg.detect
 bg.detect=async(...args)=>{db.config={...db.config,upload:false};return detect(...args)}
 let posts=0
 bg.cloudCall=async()=>{posts++}
 await bg.analyze({bv:'BV1XumozJEBJ',p:1},true)
 assert.equal(posts,0)
})
test('弹窗支持无密钥保存，上传选项独立且默认关闭',async()=>{
 const fields={},db={config:{enabled:true,share:true,cloud:'https://other.demo.workers.dev'}}
 run('popup',{window:{addEventListener(){}},document:{querySelectorAll:()=>[],addEventListener(){},getElementById:id=>fields[id]??={}},setInterval(){},
 chrome:{storage:{local:{get:async()=>db,set:async x=>Object.assign(db,x)}},tabs:{query:async()=>[{id:1}],sendMessage:async()=>''}}})
 await new Promise(setImmediate)
 assert.equal(fields.share.checked,false)
 for(const choice of [false,true,false]){
  fields.share.checked=choice
  await fields.save.onclick()
  assert.equal(db.config.upload,choice)
  assert.equal(db.config.key,'')
  assert.equal('cloud' in db.config,false)
 }
})

test('自定义接口规范化路径并限制明文 HTTP',()=>{
 const {bg}=mock('Custom')
 assert.equal(bg.customTarget('https://a.test').url,'https://a.test/v1/chat/completions')
 assert.equal(bg.customTarget('https://a.test/api/v2/').url,'https://a.test/api/v2/chat/completions')
 assert.equal(bg.customTarget('https://a.test/v1/messages','messages').url,'https://a.test/v1/messages')
 assert.equal(bg.customTarget('https://a.test/custom','chat',true).url,'https://a.test/custom')
 for(const bad of ['http://remote.test','https://user:pw@host.test','https://host.test/?key=abc','file:///tmp/a','http://localhost.evil.test'])assert.throws(()=>bg.customTarget(bad))
})
test('弹窗仅申请指定站点，切换地址清除旧密钥，拒绝权限不保存',async()=>{
 const fields={},db={config:{enabled:true,key:'old',provider:'Gemini'}},origins=[]
 let allow=false
 run('popup',{URL,window:{addEventListener(){}},document:{querySelectorAll:()=>[],addEventListener(){},getElementById:id=>fields[id]??={}},setInterval(){},
 chrome:{permissions:{request:async o=>{origins.push(...o.origins);return allow}},storage:{local:{get:async()=>db,set:async x=>Object.assign(db,x)}},tabs:{query:async()=>[{id:1}],sendMessage:async()=>''}}})
 await new Promise(setImmediate)
 fields.provider.value='Custom';fields.provider.onchange()
 assert.equal(fields.key.value,'')
 fields.model.value='model';fields.key.value='another'
 fields.endpoint.value='https://models.example.net:8443/v1';fields.endpoint.oninput()
 assert.equal(fields.key.value,'')
 fields.key.value='userKey'
 await fields.save.onclick()
 assert.match(fields.error.textContent,/权限/)
 assert.equal(db.config.provider,'Gemini')
 allow=true;await fields.save.onclick()
 assert.deepEqual(origins,['https://models.example.net/*','https://models.example.net/*'])
 assert.equal(db.config.endpoint,fields.endpoint.value)
 assert.equal(db.config.key,'userKey')
})
test('自定义模型拒绝社区缓存主机和未授权端点',async()=>{
 const {bg,db}=mock('Custom')
 bg.chrome.permissions={contains:async()=>false}
 bg.fetch=async()=>assert.fail('unexpected request')
 db.config.endpoint=service
 await assert.rejects(bg.detect(db.config,'',[],100),/社区缓存/)
 db.config.endpoint='https://other.example.net'
 await assert.rejects(bg.detect(db.config,'',[],100),/授权/)
})
test('本地 HTTP 联调两种协议、免密调用、重定向拦截和端点缓存隔离',async t=>{
 const calls=[]
 const server=require('node:http').createServer(async(req,res)=>{
  let payload=''
  for await(const part of req)payload+=part
  calls.push({url:req.url,headers:req.headers,body:JSON.parse(payload)})
  if(req.url==='/redirect'){res.writeHead(307,{Location:'/leak'});res.end();return}
  const text='{"segments":[{"start":1,"end":3,"kind":"paid"}]}'
  res.end(JSON.stringify(req.url.endsWith('/messages')?{content:[{type:'text',text}]}:{choices:[{message:{content:text}}]}))
 })
 await new Promise((resolve,reject)=>server.on('error',reject).listen(0,'127.0.0.1',resolve))
 t.after(()=>server.close())
 const root='http://127.0.0.1:'+server.address().port
 const {bg,db}=mock('Custom'),r={bv:'BV1XumozJEBJ',p:1}
 bg.chrome.permissions={contains:async o=>o.origins[0]==='http://127.0.0.1/*'}
 const fallback=bg.fetch
 bg.fetch=(u,o)=>u.startsWith(root)?fetch(u,o):fallback(u,o)
 bg.cloudCall=async()=>null
 Object.assign(db.config,{endpoint:root,key:'',audioKey:'audio-only'})
 assert.equal((await bg.analyze(r)).segments[0].start,10)
 assert.equal(calls[0].url,'/v1/chat/completions')
 assert.equal(calls[0].headers.authorization,undefined)
 assert.deepEqual(Object.keys(calls[0].body),['model','messages'])
 Object.assign(db.config,{endpoint:root+'/other',key:'chat-key'})
 await bg.analyze(r)
 assert.equal(calls[1].headers.authorization,'Bearer chat-key')
 Object.assign(db.config,{protocol:'messages',key:'other-key'})
 await bg.analyze(r)
 assert.equal(calls[2].url,'/other/messages')
 assert.equal(calls[2].headers['x-api-key'],'other-key')
 assert.equal(calls[2].headers.authorization,undefined)
 assert.equal(calls[2].body.max_tokens,4096)
 Object.assign(db.config,{endpoint:root+'/redirect',full:true})
 await assert.rejects(bg.analyze(r),/fetch failed/)
 assert.equal(calls.length,4)
 assert.doesNotMatch(JSON.stringify(calls),/audio-only/)
})

const longRows=Array.from({length:100},(_,i)=>({from:i*10,to:i*10+10,content:'字幕'+i}))
const paid={kind:'paid',start:12,end:89,skippable:true,uncertain:false}
const answer=(...segments)=>JSON.stringify({segments})
test('长商单、剧情植入、整期合作与缺失字段分别处理',async()=>{
 const {bg}=mock('Gemini')
 for(const [extra,want] of [[{},'paid'],[{skippable:false},'integrated'],[{kind:'sponsored',start:0,end:100},'sponsored'],[{uncertain:undefined},'recommend']]){
  bg.askText=async()=>answer({...paid,...extra})
  const [s]=await bg.detect({},'test',longRows,1000)
  assert.equal(s.kind,want)
  assert.equal(s.end-s.start,extra.kind?1000:770)
  assert.equal(bg.sharedSegments([s],1000,true)[0].kind,want)
  assert.equal(bg.sharedSegments([s],1000,false)[0].kind,'recommend')
 }
})
test('快速跳过复核，智能仅复核存疑片段，深度可否决初判，失败降为手动',async()=>{
 const {bg}=mock('Gemini')
 for(const [mode,uncertain,response,expected,calls] of [
  ['fast',true,'','recommend',1],['smart',false,'','paid',1],
  ['smart',true,answer({...paid,start:13}),'paid',2],['deep',false,answer(),undefined,2],
  ['deep',false,'bad json','recommend',2],['smart',true,answer({...paid,start:0}),'recommend',2]
 ]){
  const prompts=[]
  bg.askText=async(c,p)=>{prompts.push(p);return prompts.length===1?answer({...paid,uncertain}):response}
  const out=await bg.detect({mode},'主题',longRows,1000)
  assert.equal(out[0]?.kind,expected)
  assert.equal(prompts.length,calls)
  if(calls===2)assert.doesNotMatch(prompts[1],/字幕99/)
  if(uncertain&&expected==='paid')assert.equal(out[0].start,130)
 }
})
test('音频复核按候选附近截取并还原秒数',async()=>{
 const {bg,db}=mock('Gemini'),ranges=[]
 bg.chrome.tabs={sendMessage:async(_,m)=>{ranges.push([m.start,m.end]);return {data:'fake'}}}
 const answers=[answer({...paid,start:50,end:480,uncertain:true}),answer({...paid,start:16,end:445})]
 bg.request=async()=>({candidates:[{content:{parts:[{text:answers.shift()}]}}]})
 const [s]=await bg.detectAudio(db.config,bg.route(url),1,'',500,1)
 assert.deepEqual(ranges,[[0,500],[35,495]])
 assert.deepEqual({...s},{kind:'paid',start:51,end:480})
})
test('旧缓存只提供手动建议，深度模式不复用智能模式结果',async()=>{
 const {bg,db}=mock('Gemini')
 bg.fetch=async u=>u.includes('/v2/')?{status:400}:{ok:true,json:async()=>({state:'verified',segments:[paid]})}
 assert.equal((await bg.cloudCall('BV1XumozJEBJ',1,100)).segments[0].kind,'recommend')
 bg.metadata=async()=>({cid:1,title:'t',duration:1000})
 bg.subtitles=async()=>({rows:longRows})
 bg.cloudCall=async()=>null
 let n=0
 bg.askText=async()=>{n++;return answer(paid)}
 await bg.analyze(bg.route(url))
 db.config.mode='deep'
 await bg.analyze(bg.route(url))
 assert.equal(n,3)
})
test('自定义 API 模拟请求：协议、凭证隔离和重定向策略',async()=>{
 const {bg,db}=mock('Custom')
 bg.chrome.permissions={contains:async()=>true}
 const calls=[]
 bg.fetch=async(url,opt)=>{
  calls.push({url,...opt})
  const text=answer(paid)
  return {ok:true,json:async()=>({choices:[{message:{content:text}}],content:[{type:'text',text}]})}
 }
 Object.assign(db.config,{endpoint:'http://localhost:9999',audioKey:'private-audio',key:''})
 await bg.detect(db.config,'',longRows,1000)
 db.config.key='chat-key'
 await bg.detect(db.config,'',longRows,1000)
 Object.assign(db.config,{protocol:'messages',key:'messages-key'})
 await bg.detect(db.config,'',longRows,1000)
 assert.equal(calls[0].headers.Authorization,undefined)
 assert.equal(calls[1].headers.Authorization,'Bearer chat-key')
 assert.equal(calls[2].headers['x-api-key'],'messages-key')
 assert.equal(calls[2].headers.Authorization,undefined)
 assert.ok(calls.every(x=>x.redirect==='error'&&x.credentials==='omit'))
 assert.doesNotMatch(JSON.stringify(calls),/private-audio/)
})
