import {useState} from 'react'
import {compare} from './diff'
import {check} from './excel'
const fields=['성명','생년월일','연락처','배정 반','번호']
export default function Changes({before,after,title}:{before:string[][],after:string[][],title:string}){
 const [filter,f]=useState('차이 전체'),[visible,v]=useState(false)
 try{check(after)}catch(e){return <p role="alert">{(e as Error).message}</p>}
 const items=compare(before,after)
 const select=(k:string)=>items.filter(x=>k==='차이 전체'?x.kind!=='동일':x.kind===k)
 const shown=select(filter)
 const fmt=(s:string,i:number)=>!s?'미입력':i===2&&!visible?s.split(' / ').map(n=>'••• '+n.slice(-4)).join(' / '):i===1?s.slice(0,4)+'.'+s.slice(4,6)+'.'+s.slice(6):s
 return <div className="changes"><h2>{title}</h2><b>{before.length}명 → {after.length}명</b>
 <div className="chips">{['차이 전체','추가','제외','반 변경','번호 변경','확인 필요','동일'].map(k=><button key={k} aria-pressed={filter===k} onClick={()=>f(k)}>{k} {select(k).length}</button>)}</div>
 {select('확인 필요').length>0&&<p>성명·생년월일·연락처 중 두 항목만 일치하는 후보입니다. 동일 학생인지 확인하세요. 자동으로 합치지 않습니다.</p>}
 <label className="check"><input type="checkbox" checked={visible} onChange={e=>v(e.target.checked)}/>연락처 전체 보기</label>
 <div className="delta">{!shown.length&&<p>{filter==='차이 전체'?'변경된 내용이 없습니다.':'해당 학생이 없습니다.'}</p>}
 {shown.map(({kind,before:a,after:b},i)=>{
 const r=b.length?b:a
 return <div key={i}><b data-kind={kind}>{kind}</b><div><strong>{r[0]}</strong> · {fmt(r[1],1)} · {fmt(r[2],2)} · {r[3]}{r[4]&&" "+r[4]+"번"}
 {a.length>0&&b.length>0&&fields.map((label,k)=>a[k]!==b[k]&&<div key={label}>{label} <del>{fmt(a[k],k)}</del> → <strong>{fmt(b[k],k)}</strong>{k===2&&!visible?' (번호 변경)':''}</div>)}</div></div>
 })}</div></div>
}
