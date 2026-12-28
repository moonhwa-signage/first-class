import {env} from 'cloudflare:workers'
import {GET,POST} from './app/api/route'
declare global {
 namespace Cloudflare {interface Env { DB:D1Database; ADMIN_PASSWORD?:string; ROSTER_KEY?:string }}
}
let initialized=false
export default {
 async fetch(req:Request){
  if(new URL(req.url).pathname!=='/api')return new Response(null,{status:404})
  try{
   if(!initialized){
    await env.DB.batch([
     env.DB.prepare('CREATE TABLE IF NOT EXISTS data(id TEXT PRIMARY KEY,value TEXT NOT NULL)'),
     env.DB.prepare('CREATE TABLE IF NOT EXISTS limits(id TEXT PRIMARY KEY,n INTEGER NOT NULL,expires INTEGER NOT NULL)')
    ])
    initialized=true
   }
   if(req.method==='GET')return await GET()
   if(req.method==='POST')return await POST(req)
   return new Response(null,{status:405})
  }catch{return Response.json({error:'D1 연결과 서버 설정을 확인해 주세요.'},{status:500})}
 }
}
