import {env} from 'cloudflare:workers'
import {initial,lookupId,normalize,defaults, type Config,type Room} from '../common'
const send=(data:unknown,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'private, no-store'}})
const error=(error:string,status=400)=>send({error},status)
async function hash(value:string){return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value))),v=>v.toString(16).padStart(2,'0')).join('')}
const db=()=>env.DB!
async function read(id:string){return await db().prepare('SELECT value FROM data WHERE id=?').bind(id).first<string>('value')}
async function current():Promise<Config>{return JSON.parse(await read('config')||JSON.stringify(initial))}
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
export async function GET(){const {copy,open,usePhone=true}=await current();return send({copy,open,usePhone,configured:!!await read('config')})}
export async function POST(req:Request){
 if(!req.headers.get('content-type')?.startsWith('application/json')||req.headers.get('sec-fetch-site')==='cross-site')return error('허용되지 않은 요청입니다.',403)
 const {action,key,fields,config,rows:incoming,clear,archive}=await req.json() as {archive:string,action:string,key:string,fields:{name:string,birth:string,phone:string},config:Config,rows:string[][],clear:boolean}
 const uid=env.ROSTER_KEY||''
 const password=env.ADMIN_PASSWORD||''
 if(action!=='lookup'&&(uid.length<32||password.length<12||uid===password))return error('Cloudflare Secret에 ADMIN_PASSWORD(12자 이상)와 ROSTER_KEY(32자 이상)를 서로 다르게 설정해 주세요.',503)
 const now=Math.floor(Date.now()/300000)
 const address=await hash((req.headers.get('cf-connecting-ip')||'anonymous')+now+String(action==='lookup'))
 const q=(sql:string,...params:string[])=>db().prepare(sql).bind(...params)
 const limit=await db().prepare('INSERT INTO limits VALUES (?,1,?) ON CONFLICT(id) DO UPDATE SET n=n+1 RETURNING n').bind(address,now+1).first<number>('n')
 if(limit===1)await db().prepare('DELETE FROM limits WHERE expires<=?').bind(now).run()
 if((limit||0)>(action==='admin'?10:60))return error('요청이 많습니다. 5분 후 다시 시도해 주세요.',429)
 const c=await current()
 if(action==='lookup'){
  if(!fields||[fields.name,fields.birth,fields.phone??''].some(v=>typeof v!=='string'||v.length>80))return error('입력을 확인해 주세요.')
  if(uid.length<32)return error('서버 설정을 확인해 주세요.',503)
  if(!c.open)return error('현재 조회 기간이 아닙니다.')
  const id=lookupId(fields.name,fields.birth,fields.phone||'',c.usePhone)
  if(!id)return error('조회 항목을 확인하거나 새로고침해 주세요.')
  const roster=JSON.parse(await read('roster')||'{}')
  const name=roster[await hash(uid+(await read('salt'))+id)]
  if(!name)return error(c.copy.fail)
  return send({room:c.rooms.find(r=>r.name===name)||{name,url:'',label:''},copy:c.copy})
 }
 if(action==='admin'){
  if(typeof key!=='string'||!(crypto.subtle as SubtleCrypto & {timingSafeEqual(a:Uint8Array,b:Uint8Array):boolean}).timingSafeEqual(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(key))),new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(password)))))return error('관리자 비밀번호를 확인해 주세요.',401)
  const token=crypto.randomUUID()+crypto.randomUUID()
  await q("INSERT OR REPLACE INTO data VALUES ('session',?)",JSON.stringify({digest:await hash(token+password),expires:Date.now()+3600000})).run()
  return send({...c,token})
 }
 const token=req.headers.get('Authorization')?.replace(/^Bearer /,'')
 const session=JSON.parse(await read('session')||'{}')
 if(!token||session.expires<=Date.now()||session.digest!==await hash(token+password))return error('관리자 로그인이 만료되었습니다. 다시 로그인해 주세요.',401)
 if(action==='logout'){await db().prepare("DELETE FROM data WHERE id='session' AND value=?").bind(JSON.stringify(session)).run();return send({})}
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

 if(action==='print')return send({list:await getRows(archive)})
 if(action!=='save'||config.version!==c.version)return error('다른 변경사항이 있습니다. 관리자 화면을 다시 열어 주세요.')
 const usePhone=config.usePhone!==false
 const reindex=!clear&&!incoming.length&&usePhone!==(c.usePhone!==false)
 const rows=reindex?await getRows():incoming
 if(reindex&&rows.length!==Object.values(c.counts).reduce((n,v)=>n+v,0))return error('기존 명단을 불러오지 못했습니다.')
 const copy={...defaults}
 for(const k of Object.keys(copy) as (keyof typeof defaults)[]){
  copy[k]=String(config.copy[k]??'').trim()
  if(copy[k].length>800||(!copy[k]&&!['message','welcome','note','intro'].includes(k)))return error('필수 문구를 입력하고 각 문구를 800자 이내로 작성해 주세요.')
 }
 const rooms:Room[]=config.rooms.map((r:Room)=>({name:r.name.trim(),url:r.url.trim(),label:r.label.trim()}))
 if(rooms.some((r,i)=>!r.name||r.name.length>50||rooms.findIndex(t=>t.name===r.name)!==i||r.url&&(!URL.canParse(r.url)||!/^https:\/\//i.test(r.url))))return error('반 이름은 중복 없이 입력하고 링크는 https://로 시작해 주세요.')
 // Abort the entire D1 batch if another save has changed the version.
 const jobs=[q("INSERT INTO data(id,value) SELECT 'conflict',NULL WHERE COALESCE((SELECT json_extract(value,'$.version') FROM data WHERE id='config'),'')<>?",c.version)]
 if(clear&&rows.length)return error('삭제와 교체를 동시에 할 수 없습니다.')
 if(clear)jobs.push(db().prepare("DELETE FROM data WHERE id LIKE 'history:%'"))
 else if(!reindex&&rows.length&&Object.keys(c.counts).length){
  const count=Object.values(c.counts).reduce((n,m)=>n+m,0)
  jobs.push(db().prepare("INSERT INTO data VALUES (?,json_object('time',?,'count',?,'salt',(SELECT value FROM data WHERE id='salt'),'data',(SELECT value FROM data WHERE id='print')))").bind('history:'+c.version,Date.now(),count))
 }
 let counts=c.counts
 if(rows?.length||clear){
  if(rows.length>1500)return error('최대 1,500명까지 등록할 수 있습니다.')
  const salt=crypto.randomUUID(),roster:Record<string,string>={}
  counts=Object.create(null)
  for(const [i,row] of rows.entries()){
   const [n,b,p,r]=row,id=lookupId(n||'',b||'',p||'',usePhone)
   if(usePhone&&!p)return error((i+1)+'번째 학생의 연락처가 없습니다. 연락처를 보완한 명단을 먼저 등록하세요.')
   if(!id||!normalize(n,b,p,true)||!r||n.length>60||b.length>24||p.length>24||r.length>50||row.length!==4)return error((i+1)+'번째 학생의 네 항목을 확인해 주세요.')
   const h=await hash(uid+salt+id)
   if(roster[h]&&!usePhone)return error((i+1)+'번째 학생과 성명·생년월일이 같은 학생이 있습니다. 연락처 확인을 켜 주세요.')
   if(roster[h])return error((i+1)+'번째 학생의 조회 정보가 중복됩니다.')
   roster[h]=r;counts[r]=(counts[r]||0)+1
  }
  jobs.push(rows.length?q("INSERT OR REPLACE INTO data VALUES ('print',?)",await seal(rows,uid,salt)):db().prepare("DELETE FROM data WHERE id='print'"))
  jobs.push(q("INSERT OR REPLACE INTO data VALUES ('salt',?),('roster',?)",salt,JSON.stringify(roster)))
 }
 for(const name of Object.keys(counts))if(!rooms.some(r=>r.name===name))rooms.push({name,url:'',label:''})
 const next={usePhone,copy,rooms,counts,open:!!config.open&&!!Object.keys(counts).length,version:crypto.randomUUID()}
 jobs.push(q("INSERT OR REPLACE INTO data VALUES ('config',?)",JSON.stringify(next)))
 await db().batch(jobs)
 return send(next)
}
