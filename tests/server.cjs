const {test}=require('node:test'),assert=require('node:assert/strict')
const {execFileSync}=require('node:child_process'),fs=require('node:fs'),os=require('node:os'),path=require('node:path')
test('Worker + SQLite: enforce immutable votes, consensus, expiry, quota and rate limits',async t=>{
 const worker=(await import('../server/worker.mjs')).default
 const folder=fs.mkdtempSync(path.join(os.tmpdir(),'biliskip-'))
 t.after(()=>fs.rmSync(folder,{recursive:true,force:true}))
 // Execute the exact Worker SQL with bound parameters against a temporary SQLite file.
 const sql=(statement,...args)=>JSON.parse(execFileSync('python3',['-c',`
import json,sqlite3,sys
db=sqlite3.connect(sys.argv[1])
db.row_factory=sqlite3.Row
db.executescript(open("server/schema.sql").read())
stmt,args=json.loads(sys.stdin.read())
try:
 rows=db.execute(stmt,args).fetchall()
 db.commit()
 print(json.dumps({"results":[dict(x) for x in rows]}))
except sqlite3.IntegrityError:
 print('null')
`,path.join(folder,'db')],{input:JSON.stringify([statement,args])}))
 const ok={limit:async()=>({success:true})}
 const env={READS:ok,WRITES:ok,DB:{prepare:s=>({first:async k=>sql(s).results[0][k],bind:(...a)=>({run:async()=>{if(!sql(s,...a))throw Error('SQL rejected')},first:async k=>sql(s,...a).results[0][k],all:async()=>sql(s,...a)})})}}
 const url='https://test.invalid/v2/BV1XumozJEBJ/123/100'
 const req=(ip,data,method=data?'POST':'GET',target=url)=>{
  const body=JSON.stringify(data)
  return worker.fetch(new Request(target,{method,body,headers:{'content-length':String(body?.length||0),'content-type':'application/json','cf-connecting-ip':ip}}),env)
 }
 assert.equal((await (await req('192.0.2.1',undefined,'GET','https://test.invalid/health')).json()).ok,true)
 const hit=async()=> (await req('192.0.2.1')).json()
 const ad=[{start:10,end:99,kind:'paid'}]
 assert.equal((await hit()).state,'miss')
 assert.equal((await req('192.0.2.1',ad)).status,202)
 await req('192.0.2.2',[])
 assert.equal((await hit()).segments[0].kind,'recommend')
 assert.equal(sql('SELECT count(*) n FROM votes').results[0].n,1)
 for(const bad of [[{...ad[0],verified:true}],[{...ad[0],end:101}],[...ad,...ad],{key:'x'},[{...ad[0],kind:'delete'}]]){
  assert.equal((await req('192.0.2.1',bad)).status,422)
 }
 assert.equal((await req('x',undefined,'DELETE')).status,405)
 assert.equal((await req('x',undefined,'GET',url+'?sql=DELETE')).status,400)
 await req('198.51.100.1',ad)
 await req('203.0.113.1',ad)
 assert.equal((await hit()).state,'verified')
 assert.equal((await hit()).segments[0].kind,'paid')
 sql('UPDATE budgets SET writes=3000')
 assert.equal((await req('10.1.1.1',ad)).status,503)
 env.WRITES={limit:async()=>({success:false})}
 assert.equal((await req('10.1.1.1',ad)).status,429)
 await worker.scheduled({scheduledTime:Date.now()+31*86400000},env)
 assert.equal((await hit()).state,'miss')
})

test('v2 supports long segments and manual categories without weakening validation',async()=>{
 const {valid,aggregate}=await import('../server/worker.mjs')
 const list=[{kind:'paid',start:0,end:700},{kind:'integrated',start:710,end:900}]
 assert.ok(valid(list,1000))
 assert.ok(valid([{kind:'sponsored',start:0,end:1000}],1000))
 assert.equal(valid([...list,{kind:'paid',start:890,end:901}],1000),false)
 assert.deepEqual(aggregate(Array(3).fill({segments:JSON.stringify(list)}),1000).segments,list)
})
