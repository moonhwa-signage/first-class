import {env} from 'cloudflare:workers'
import {initial,lookupId,keysFor,validPeriod,phase,defaults, type Config,type Room} from '../common'
const send=(data:unknown,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'private, no-store'}})
function sessionResponse(data:unknown,secret=''){
 const res=send(data)
 res.headers.set('Set-Cookie','__Host-firstclass='+secret+'; Path=/; HttpOnly; Secure; SameSite=Strict'+(secret?'':'; Max-Age=0'))
 return res
}
const error=(error:string,status=400)=>send({error},status)
async function hash(value:string){return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value))),v=>v.toString(16).padStart(2,'0')).join('')}
const enc=new TextEncoder()
async function derive(password:string,salt:string){
 const material=await crypto.subtle.importKey('raw',enc.encode(password),'PBKDF2',false,['deriveBits'])
 const bits=await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt:enc.encode(salt),iterations:100000},material,256)
 return btoa(String.fromCharCode(...new Uint8Array(bits)))
}
async function verify(key:string,record:string|null,initial:string){
 if(typeof key!=='string'||key.length>512)return false
 const saved=record?JSON.parse(record):null
 const given=saved?await derive(key,saved.salt):await hash(key)
 const expected=saved?saved.digest:await hash(initial)
 return (crypto.subtle as SubtleCrypto & {timingSafeEqual(a:Uint8Array,b:Uint8Array):boolean}).timingSafeEqual(enc.encode(given),enc.encode(expected))
}
const db=()=>env.DB!
async function read(id:string){return await db().prepare('SELECT value FROM data WHERE id=?').bind(id).first<string>('value')}
async function current():Promise<Config>{return JSON.parse(await read('config')||JSON.stringify(initial))}
// Keep the installation key separate from the password changed in the admin UI.
async function wrappingKey(secret:string,salt:string){
 const bytes=Uint8Array.from(atob(await derive(secret,'first-class/wrap/v1/'+salt)),c=>c.charCodeAt(0))
 return crypto.subtle.importKey('raw',bytes,'AES-GCM',false,['encrypt','decrypt'])
}
async function createEnvelope(secret:string){
 const salt=crypto.randomUUID()
 const iv=crypto.getRandomValues(new Uint8Array(12))
 const raw=crypto.getRandomValues(new Uint8Array(32))
 const ciphertext=await crypto.subtle.encrypt({name:'AES-GCM',iv},await wrappingKey(secret,salt),raw)
 return JSON.stringify({v:1,salt,iv:Array.from(iv),box:btoa(String.fromCharCode(...new Uint8Array(ciphertext)))})
}
async function openEnvelope(secret:string,packed:string){
 const {v,salt,iv,box}=JSON.parse(packed)
 if(v!==1)throw Error('Unsupported key format')
 const bytes=Uint8Array.from(atob(box),c=>c.charCodeAt(0))
 const plain=await crypto.subtle.decrypt({name:'AES-GCM',iv:new Uint8Array(iv)},await wrappingKey(secret,salt),bytes)
 return btoa(String.fromCharCode(...new Uint8Array(plain)))
}
async function rosterKey(uid:string,salt:string){
 const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(['print-v1',uid,salt])))
 return crypto.subtle.importKey('raw',bytes,'AES-GCM',false,['encrypt','decrypt'])
}
async function seal(rows:string[][],uid:string,salt:string){
 const iv=crypto.getRandomValues(new Uint8Array(12))
 const encrypted=await crypto.subtle.encrypt({name:'AES-GCM',iv},await rosterKey(uid,salt),new TextEncoder().encode(JSON.stringify(rows)))
 const bytes=new Uint8Array(12+encrypted.byteLength)
 bytes.set(iv);bytes.set(new Uint8Array(encrypted),12)
 let binary=''
 for(let i=0;i<bytes.length;i+=8192)binary+=String.fromCharCode(...bytes.subarray(i,i+8192))
 return btoa(binary)
}
export async function GET(){const {copy,open,period,usePhone=true,theme=1}=await current()
 const now=Date.now()
 return send({copy,theme,open:open&&phase(period,now)==='조회 중',period:open?period:undefined,now,usePhone,configured:!!await read('config'),needsSetup:!await read('config')&&!await read('adminCredential')})}
export async function POST(req:Request){
 if(!req.headers.get('content-type')?.startsWith('application/json')||req.headers.get('sec-fetch-site')==='cross-site')return error('허용되지 않은 요청입니다.',403)
 const {action,confirmation,version,key,newKey,school,fields,config:submitted,rows:incoming,clear,reset,archive}=await req.json() as {confirmation?:string,version?:string,archive:string,school?:string,action:string,newKey:string,key:string,fields:{name:string,birth:string,phone:string},config:Config,rows:string[][],clear:boolean,reset?:boolean}
 let uid=env.ROSTER_KEY||''
 const password=env.ADMIN_PASSWORD||''
 if(action!=='lookup'&&password.length<12)return error('Cloudflare Secret에 ADMIN_PASSWORD를 12자 이상으로 설정하세요.',503)
 const now=Math.floor(Date.now()/300000)
 const recovery=action==='rotationInfo'||action==='rotateRosterKey'
 const auth=recovery||action==='setup'||action==='admin'||action==='changePassword'
 const address=await hash((req.headers.get('cf-connecting-ip')||'anonymous')+now+String(auth?'auth':action==='lookup'?'lookup':'manage'))
 const q=(sql:string,...params:string[])=>db().prepare(sql).bind(...params)
 const limit=await db().prepare('INSERT INTO limits VALUES (?,1,?) ON CONFLICT(id) DO UPDATE SET n=n+1 RETURNING n').bind(address,now+1).first<number>('n')
 if(limit===1)await db().prepare('DELETE FROM limits WHERE expires<=?').bind(now).run()
 if((limit||0)>(auth?10:60))return error('요청이 많습니다. 5분 후 다시 시도해 주세요.',429)
 // This path must work even if no previous roster key can be opened.
 if(recovery){
  const credential=await read('adminCredential')
  if(!await verify(key,credential,password))return error('현재 관리자 비밀번호를 확인하세요.',401)
  const raw=await read('config')
  if(!raw)return error('학교 설정이 없습니다. 최초 설정을 진행하세요.',409)
  const saved:Config=JSON.parse(raw)
  if(action==='rotationInfo'){
   const archives=await db().prepare("SELECT COUNT(*) AS n FROM data WHERE id LIKE 'history:%'").first<number>('n')
   return send({school:saved.copy.school,total:Object.values(saved.counts).reduce((a,b)=>a+b,0),archives,version:saved.version})
  }
  if(confirmation!=='명단 영구 삭제')return error('확인 문구가 일치하지 않습니다.')
  if(!version||version!==saved.version)return error('저장된 내용이 바뀌었습니다. 다시 확인하세요.',409)
  const packed=await createEnvelope(password)
  const next={...saved,counts:{},open:false,version:crypto.randomUUID()}
  // Abort this entire batch if a save, password change or another rotation won the race.
  await db().batch([
   q("INSERT INTO data(id,value) SELECT 'conflict',NULL WHERE COALESCE((SELECT value FROM data WHERE id='config'),'')<>? OR COALESCE((SELECT value FROM data WHERE id='adminCredential'),'')<>?",raw,credential||''),
   db().prepare("DELETE FROM data WHERE id IN ('print','salt','roster','session') OR id LIKE 'history:%' OR id LIKE 'seen:%'"),
   q("INSERT OR REPLACE INTO data VALUES ('rosterKey:v1',?),('config',?)",packed,JSON.stringify(next))
  ])
  return sessionResponse({rotated:true})
 }
 const envelope=await read('rosterKey:v1')
 if(envelope){
  try{uid=await openEnvelope(password,envelope)}
  catch{return error(action==='lookup'?'학교에 문의해 주세요.':'설치 당시의 ADMIN_PASSWORD를 복원하세요. 기존 명단 키를 열 수 없습니다.',503)}
 }else if(action!=='setup'&&(uid.length<32||uid===password)){
  if(!await read('config')&&!await read('adminCredential'))return error('최초 학교 설정을 먼저 완료하세요.',409)
  return error(action==='lookup'?'학교에 문의해 주세요.':'기존 ROSTER_KEY를 복원하세요. 기존 명단을 버리려면 아래에서 명단 삭제 및 키 재생성을 선택하세요.',503)
 }
 let c=await current()
 if(action==='lookup'){
  if(!fields||[fields.name,fields.birth,fields.phone??''].some(v=>typeof v!=='string'||v.length>80))return error('입력을 확인해 주세요.')
  if(uid.length<32)return error('서버 설정을 확인해 주세요.',503)
  if(!c.open||phase(c.period)!=='조회 중')return error('현재 조회 기간이 아닙니다.')
  const id=lookupId(fields.name,fields.birth,fields.phone||'',c.usePhone)
  if(!id)return error('조회 항목을 확인하거나 새로고침해 주세요.')
  const salt=await read('salt')
  const fingerprint=await hash(uid+salt+id)
  const roster=JSON.parse(await read('roster')||'{}')
  const assignment=roster[fingerprint]
  if(!assignment)return error(c.copy.fail)
  const [name,number]=Array.isArray(assignment)?assignment:[assignment,'']
  const logged=await q("INSERT OR IGNORE INTO data(id,value) SELECT ?,? WHERE (SELECT value FROM data WHERE id='salt')=? AND (SELECT json_extract(value,'$.version') FROM data WHERE id='config')=?", 'seen:'+fingerprint,String(Date.now()),salt||'',c.version).run()
  if(!logged.meta.changes&&(await current()).version!==c.version)return error('명단이 변경되었습니다. 다시 조회하세요.')
  return send({room:{...(c.rooms.find(r=>r.name===name)||{name,url:'',label:''}),number},copy:c.copy})
 }
 let record=await read('adminCredential')
 if(action==='setup'){
  if(envelope||record||await read('config')||await read('salt')||await read('print'))return error('이미 설정된 학교입니다. 새로고침 후 로그인하세요.',409)
  if(!await verify(key,null,password))return error('초기 설치 인증 코드를 확인하세요.',401)
  if(typeof school!=='string'||!school.trim()||school.trim().length>80)return error('학교명을 확인하세요.')
  if(typeof newKey!=='string'||newKey.trim().length<12||newKey.length>128||newKey===password||newKey===uid)return error('설치 코드와 다른 관리자 비밀번호를 12~128자로 입력하세요.')
  const salt=crypto.randomUUID()
  record=JSON.stringify({salt,digest:await derive(newKey,salt)})
  c={...initial,copy:{...defaults,school:school.trim()},version:crypto.randomUUID(),open:false}
  // Generate only after authentication. All three writes commit atomically.
  const packed=await createEnvelope(password)
  try{
   await db().batch([q("INSERT INTO data VALUES ('config',?)",JSON.stringify(c)),q("INSERT INTO data VALUES ('adminCredential',?)",record),q("INSERT INTO data VALUES ('rosterKey:v1',?)",packed)])
  }catch(e){
   if(await read('config'))return error('이미 설정되었습니다. 새로고침 후 로그인하세요.',409)
   throw e
  }
 }
 const sessionKey=password+(record||'')
 if(action==='admin'||action==='setup'){
  if(action==='admin'){
   if(!record&&!await read('config'))return error('최초 학교 설정을 먼저 완료하세요.',409)
   if(!await verify(key,record,password))return error('관리자 비밀번호를 확인해 주세요.',401)
  }
  const token=crypto.randomUUID(),secret=crypto.randomUUID()
  await q("INSERT OR REPLACE INTO data VALUES ('session',?)",JSON.stringify({digest:await hash(token+secret+sessionKey),expires:Date.now()+3600000})).run()
  return sessionResponse({...c,token},secret)
 }
 const token=req.headers.get('Authorization')?.replace(/^Bearer /,'')
 const secret=req.headers.get('cookie')?.match(/(?:^|;\s*)__Host-firstclass=([0-9a-f-]{36})(?:;|$)/)?.[1]
 const session=JSON.parse(await read('session')||'{}')
 if(!secret||!token||session.expires<=Date.now()||session.digest!==await hash(token+secret+sessionKey))return error('관리자 로그인이 만료되었습니다. 다시 로그인해 주세요.',401)
 if(action==='resume')return send({config:c,remaining:session.expires-Date.now()})
 if(action==='extend'){
  const r=await q("UPDATE data SET value=? WHERE id='session' AND value=?",JSON.stringify({...session,expires:Date.now()+3600000}),JSON.stringify(session)).run()
  return r.meta.changes?send({ok:true}):error('다시 로그인하세요.',401)
 }
 if(action==='changePassword'){
  if(!await verify(key,record,password))return error('현재 비밀번호가 올바르지 않습니다.',401)
  if(typeof newKey!=='string'||newKey.trim().length<12||newKey.length>128||newKey===key||newKey===password||newKey===uid)return error('이전과 다른 비밀번호를 12~128자로 입력하세요.')
  const salt=crypto.randomUUID()
  const next=JSON.stringify({salt,digest:await derive(newKey,salt)})
  const result=await q("INSERT OR REPLACE INTO data(id,value) SELECT 'adminCredential',? WHERE (SELECT value FROM data WHERE id='session')=? AND COALESCE((SELECT value FROM data WHERE id='adminCredential'),'')=?",next,JSON.stringify(session),record||'').run()
  if(!result.meta.changes)return error('로그인 상태가 변경되었습니다. 다시 로그인하세요.',409)
  await q("DELETE FROM data WHERE id='session' AND value=?",JSON.stringify(session)).run()
  return sessionResponse({changed:true})
 }
 if(action==='logout'){await db().prepare("DELETE FROM data WHERE id='session' AND value=?").bind(JSON.stringify(session)).run();return sessionResponse({})}
 if(action==='history'){
  const records=await db().prepare("SELECT id,json_extract(value,'$.count') AS total,json_extract(value,'$.time') AS time FROM data WHERE id LIKE 'history:%' ORDER BY time DESC").all()
  return send({records:records.results})
 }
 async function getRows(archive?:string):Promise<string[][]>{
  if(archive&&!/^history:[a-f0-9-]{36}$/.test(archive))throw Error()
  const snapshot=archive?JSON.parse(await read(archive)||'null'):null
  if(archive&&!snapshot)throw Error()
  const data=snapshot?snapshot.data:await read('print')
  if(!data)return []
  const bytes=Uint8Array.from(atob(data),v=>v.charCodeAt(0))
  const plain=await crypto.subtle.decrypt({name:'AES-GCM',iv:bytes.slice(0,12)},await rosterKey(uid,snapshot?snapshot.salt:(await read('salt'))!),bytes.slice(12))
  return JSON.parse(new TextDecoder().decode(plain))
 }

 if(action==='stats'){
  const list=await getRows(),salt=await read('salt')
  const seen=new Map((await db().prepare("SELECT id,value FROM data WHERE id LIKE 'seen:%'").all<{id:string,value:string}>()).results.map(r=>[r.id,Number(r.value)]))
  const times:number[]=[]
  for(const [i,r] of list.entries()){
   const hits=await Promise.all(keysFor(r,c.usePhone!==false,i).map(async id=>seen.get('seen:'+await hash(uid+salt+id))||0))
   times.push(hits.filter(Boolean).sort((x,y)=>x-y)[0]||0)
  }
  if((await current()).version!==c.version)return error('명단이 변경되었습니다. 다시 열어 주세요.')
  return send({list,times,version:c.version})
 }
 if(action==='print')return send({list:await getRows(archive)})
 if(action!=='save'||submitted.version!==c.version)return error('다른 변경사항이 있습니다. 관리자 화면을 다시 열어 주세요.')
 const config=reset?c:submitted
 const period=config.period
 if(period!==undefined&&(!period||!validPeriod(period)))return error('시작일과 종료일을 확인하세요. 같은 날짜도 가능합니다.')
 const usePhone=config.usePhone!==false
 const reindex=!reset&&!clear&&!incoming.length&&usePhone!==(c.usePhone!==false)
 const rows=reindex?await getRows():incoming
 if(reindex&&rows.length!==Object.values(c.counts).reduce((n,v)=>n+v,0))return error('기존 명단을 불러오지 못했습니다.')
 const copy={...defaults}
 for(const k of Object.keys(copy) as (keyof typeof defaults)[]){
  copy[k]=String(config.copy[k]??'').trim()
  if(copy[k].length>800||(!copy[k]&&!['notice','admission','message','welcome','note','intro'].includes(k)))return error('필수 문구를 입력하고 각 문구를 800자 이내로 작성해 주세요.')
 }
 const rooms:Room[]=config.rooms.map((r:Room)=>({name:r.name.trim(),url:r.url.trim(),label:r.label.trim()}))
 if(rooms.some((r,i)=>!r.name||r.name.length>50||rooms.findIndex(t=>t.name===r.name)!==i||r.url&&(!URL.canParse(r.url)||!/^https:\/\//i.test(r.url))))return error('반 이름은 중복 없이 입력하고 링크는 https://로 시작해 주세요.')
 // Abort the entire D1 batch if another save has changed the version.
 const jobs=[q("INSERT INTO data(id,value) SELECT 'conflict',NULL WHERE COALESCE((SELECT json_extract(value,'$.version') FROM data WHERE id='config'),'')<>?",c.version)]
 if(reset&&(clear||incoming.length||!Object.keys(c.counts).length))return error('현재 등록된 명단만 초기화할 수 있습니다.')
 if(reset&&!(await read('print')))return error('보관할 명단을 찾을 수 없습니다.')
 if(clear&&rows.length)return error('삭제와 교체를 동시에 할 수 없습니다.')
 if(clear)jobs.push(db().prepare("DELETE FROM data WHERE id LIKE 'history:%'"))
 else if(!reindex&&(reset||rows.length)&&Object.keys(c.counts).length){
  const count=Object.values(c.counts).reduce((n,m)=>n+m,0)
  jobs.push(db().prepare("INSERT INTO data VALUES (?,json_object('time',?,'count',?,'salt',(SELECT value FROM data WHERE id='salt'),'data',(SELECT value FROM data WHERE id='print')))").bind('history:'+c.version,Date.now(),count))
 }
 let counts=c.counts
 if(rows?.length||clear||reset){
  jobs.push(db().prepare("DELETE FROM data WHERE id LIKE 'seen:%'"))
  if(rows.length>1500)return error('최대 1,500명까지 등록할 수 있습니다.')
  const salt=crypto.randomUUID(),roster:Record<string,string|string[]>={}
  counts=Object.create(null)
  for(const [i,row] of rows.entries()){
   const r=row[3]
   let ids:string[]
   try{ids=keysFor(row,usePhone,i)}catch(e){return error((e as Error).message)}
   for(const id of ids){
    const h=await hash(uid+salt+id)
    if(roster[h])return error((i+1)+(usePhone?'번째 학생의 성명·생년월일·연락처가 다른 행과 중복됩니다.':'번째 학생의 성명·생년월일이 중복됩니다. 연락처 확인을 켜 주세요.'))
    roster[h]=row[6]?[r,row[6]]:r
   }
   counts[r]=(counts[r]||0)+1
  }
  jobs.push(rows.length?q("INSERT OR REPLACE INTO data VALUES ('print',?)",await seal(rows,uid,salt)):db().prepare("DELETE FROM data WHERE id='print'"))
  jobs.push(q("INSERT OR REPLACE INTO data VALUES ('salt',?),('roster',?)",salt,JSON.stringify(roster)))
 }
 for(const name of Object.keys(counts))if(!rooms.some(r=>r.name===name))rooms.push({name,url:'',label:''})
 const next=reset?{...c,counts,open:false,version:crypto.randomUUID()}:{theme:[1,2,3,4,5].includes(config.theme||0)?config.theme:1,period,usePhone,copy,rooms,counts,open:!!config.open&&!!Object.keys(counts).length,version:crypto.randomUUID()}
 jobs.push(q("INSERT OR REPLACE INTO data VALUES ('config',?)",JSON.stringify(next)))
 await db().batch(jobs)
 return send(next)
}
