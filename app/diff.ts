import {normalize,contacts} from './common'
export function compare(old:string[][],next:string[][]){
 const norm=(r:string[])=>[...JSON.parse(normalize(r[0],r[1],r[2],true)).slice(0,2),contacts(r).sort().join(' / '),r[3],r[6]||''] as string[]
 const a=old.map(norm),b=next.map(norm)
 const remaining=new Set(a.keys()),pending=new Set(b.keys())
 const result:{kind:string,before:string[],after:string[],review:boolean}[]=[]
 function match(i:number,j:number,review:boolean){
  remaining.delete(i);pending.delete(j)
  result.push({before:a[i],after:b[j],review,kind:review?'확인 필요':a[i][3]!==b[j][3]?'반 변경':a[i][4]!==b[j][4]?'번호 변경':'동일'})
 }
 const key=(r:string[],omit=-1)=>JSON.stringify(r.slice(0,3).filter((_,k)=>k!==omit))
 const exact=new Map(a.map((r,i)=>[key(r),i]))
 b.forEach((r,j)=>{const i=exact.get(key(r));if(i!==undefined)match(i,j,false)})
 const keys=(r:string[])=>(r[2]?[0,1,2]:[2]).map(k=>k+key(r,k))
 function index(rows:string[][],ids:Set<number>){
  const map=new Map<string,number[]>()
  for(const i of ids)for(const k of keys(rows[i])){if(!map.has(k))map.set(k,[]);map.get(k)!.push(i)}
  return map
 }
 const left=index(a,remaining),right=index(b,pending)
 const candidates=(r:string[],map:Map<string,number[]>)=>keys(r).flatMap(k=>map.get(k)||[])
 for(const j of pending){
  const ids=candidates(b[j],left)
  if(ids.length===1&&candidates(a[ids[0]],right).length===1)match(ids[0],j,true)
 }
 for(const i of remaining)result.push({before:a[i],after:[],review:false,kind:'제외'})
 for(const j of pending)result.push({before:[],after:b[j],review:false,kind:'추가'})
 return result
}
