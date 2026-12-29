import {readFileSync,writeFileSync,rmSync} from 'node:fs'
import {spawnSync} from 'node:child_process'
import {randomUUID} from 'node:crypto'
import {parse} from 'jsonc-parser'
import {fileURLToPath} from 'node:url'
const errors=[]
const cfg=parse(readFileSync('wrangler.jsonc','utf8'),errors,{allowTrailingComma:true})
if(errors.length)throw Error('wrangler.jsonc 문법을 확인하세요. 쉼표와 따옴표를 확인하세요.')
const db=cfg.d1_databases?.find(x=>x.binding==='DB')
if(!db)throw Error('DB 바인딩이 필요합니다.')
if(['ADMIN_PASSWORD','ROSTER_KEY'].some(k=>k in (cfg.vars||{})))throw Error('wrangler.jsonc의 비밀값을 제거하고 Worker Secret에 등록하세요.')
const id=process.env.D1_DATABASE_ID?.trim()||db.database_id
if(!/^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(id)||/^0{8}-0{4}-4000-8000-0{12}$/.test(id))
 throw Error('Workers 설정 → Build → Build variables and secrets에 D1_DATABASE_ID를 등록하세요.')
if(db.database_id&&db.database_id.toLowerCase()!==id.toLowerCase())throw Error('기존 DB와 D1_DATABASE_ID가 다릅니다. 학교 DB를 확인하세요.')
db.database_id=id
db.database_name=process.env.D1_DATABASE_NAME?.trim()||db.database_name
cfg.name=process.env.SCHOOL_WORKER_NAME?.trim()||cfg.name
cfg.keep_vars=true
const temp='.school-'+randomUUID()+'.json'
try{
 writeFileSync(temp,JSON.stringify(cfg),{flag:'wx',mode:0o600})
 const cli=fileURLToPath(new URL('../node_modules/wrangler/bin/wrangler.js',import.meta.url))
 const result=spawnSync(process.execPath,[cli,'deploy','--config',temp,...process.argv.slice(2)],{stdio:'inherit'})
 if(result.error)throw result.error
 process.exitCode=result.status??1
}finally{rmSync(temp,{force:true})}
