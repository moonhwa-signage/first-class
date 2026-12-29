import {useRef,useState} from 'react'
import {normalize,fromSheet,placement,toSheet} from './common'
import {check} from './excel'

const initials='ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ'
const collator=new Intl.Collator('ko',{numeric:true})
function initial(name:string){
 const code=name.normalize().charCodeAt(0)-44032
 return initials[Math.floor(code/588)]||'기타'
}
const headers=['성명','배정 학급','번호','생년월일','연락처 1','연락처 2','연락처 3']
const labels=['성명','생년월일','연락처 1','연락처 2','연락처 3','학년','반','번호']
export default function Roster({rows,draft,disabled,required,onEdit}:{rows:string[][],draft:boolean,disabled:boolean,required:boolean,onEdit:(value:string)=>void}){
 const dialog=useRef<HTMLDialogElement>(null)
 const [query,setQuery]=useState(''),[letter,setLetter]=useState(''),[room,setRoom]=useState('')
 const [sort,setSort]=useState({col:-1,dir:1})
 const scroll=useRef<HTMLDivElement>(null)
 function top(){if(scroll.current)scroll.current.scrollTop=0}
 const [index,setIndex]=useState(0),[fields,setFields]=useState<string[]>([]),[error,setError]=useState('')
 const [visible,reveal]=useState(false),[picked,pick]=useState<number[]>([]),[target,targetRoom]=useState('')
 const [order,move]=useState(headers.map((_,i)=>i)),[hidden,hide]=useState<number[]>([])
 const cols=order.filter(i=>!hidden.includes(i))
 const counts=new Map<string,number>()
 for(const r of rows)counts.set(r[0],(counts.get(r[0])||0)+1)
 function commit(next:string[][]){
  if(!next.length){window.alert('마지막 학생까지 삭제하려면 명단 이력에서 초기화해 주세요.');return}
  check(next,required)
  onEdit(next.map(r=>toSheet(r).join('\t')).join('\n'));pick([])
 }
 function bulk(remove:boolean){
  if(!confirm(picked.length+'명을 '+(remove?'명단에서 제외':'선택한 반으로 이동')+'할까요? 전체 저장 전에는 취소할 수 있습니다.'))return
  try{
   if(remove)return commit(rows.filter((_,i)=>!picked.includes(i)))
   commit(rows.map((r,i)=>picked.includes(i)?[r[0],r[1],r[2],target,r[4]||'',r[5]||'',...(/^\d+학년 \d+반$/.test(target)?[r[6]||'']:[])]:r))
  }catch(e){window.alert((e as Error).message)}
 }
 const rooms=[...new Set(rows.map(r=>r[3]).filter(Boolean))].sort(collator.compare)
 const letters=new Set(rows.map(r=>initial(r[0])))
 const term=query.trim()
 const digits=term.replace(/[\s().-]/g,'')
 const phone=/^\d+$/.test(digits)
 const matches=rows.map((r,i)=>({r,i,cells:[r[0],placement(r[3]||''),r[6],r[1],r[2],r[4],r[5]]}))
 .filter(({r})=>(!letter||initial(r[0])===letter)&&(!room||r[3]===room)&&
  (r[0].includes(term)||(phone&&[r[2],r[4],r[5]].some(v=>v?.replace(/\D/g,'').includes(digits)))))
 const {col,dir}=sort
 if(col>=0){
  const keys=matches.map(({cells})=>{
   const v=cells[col]||''
   if(col===3)return JSON.parse(normalize('학생',v,'',true)||'[]')[1]||v
   return col>3?v.replace(/\D/g,''):v
  })
  const byRow=new Map(matches.map((item,j)=>[item.i,keys[j]]))
  matches.sort((a,b)=>{
   const x=byRow.get(a.i),y=byRow.get(b.i)
   return x&&y?dir*collator.compare(x,y):Number(!x)-Number(!y)
  })
 }
 function open(i:number){
  const r=rows[i]||['','','','','','',''],m=r[3]?.match(/^(\d+)학년 (\d+)반$/)
  setFields([r[0],r[1],r[2],r[4],r[5],m?.[1]??(i===rows.length?'1':''),m?.[2]??r[3],r[6]].map(v=>v||''))
  setIndex(i);setError('');dialog.current?.showModal()
 }
 function apply(){
  try{
   const values=fields.map(v=>v.trim())
   if(values.some(v=>/[\t\r\n]/.test(v)))throw Error('탭과 줄바꿈을 제거해 주세요.')
   const [n,b,p,q,s,g,c,num]=values
   const next=rows.slice()
   next[index]=g||num||!rows[index]||rows[index].length===7?fromSheet(values):[n,b,p,c,q,s]
   commit(next)
   dialog.current?.close()
  }catch(e){setError(e instanceof Error?e.message:'입력 내용을 확인하세요.')}
 }
 return <div className="roster">
  <h2>{draft?'저장 전 명단':'저장된 명단'} · {rows.length}명</h2>
  <div className="rosterIndex">
   <button disabled={disabled} onClick={()=>open(rows.length)}>＋ 학생 추가</button>
   <button onClick={()=>reveal(!visible)}>{visible?'연락처 가리기':'연락처 보기'}</button>
   <details><summary>표시 열 · 순서</summary>{order.map((j,i)=><div className="rosterIndex" key={j}><label className="check"><input type="checkbox" disabled={j===0} checked={!hidden.includes(j)} onChange={()=>hide(hidden.includes(j)?hidden.filter(k=>k!==j):[...hidden,j])}/>{headers[j]}</label><button disabled={!i} onClick={()=>{const a=order.slice();a.splice(i,1);a.splice(i-1,0,j);move(a)}}>↑ 앞으로</button></div>)}</details>
  </div>
  {picked.length>0&&<div className="rosterIndex"><b>{picked.length}명 선택</b><select value={target} onChange={e=>targetRoom(e.target.value)}><option value="">이동할 반</option>{rooms.map(v=><option key={v} value={v}>{placement(v)}</option>)}</select><button disabled={disabled||!target} onClick={()=>bulk(false)}>반 변경</button><button disabled={disabled} onClick={()=>bulk(true)}>선택 삭제</button><button onClick={()=>pick([])}>선택 해제</button></div>}
  <p>학생별로 수정한 뒤 하단의 ‘전체 저장’을 누르면 조회에 반영됩니다.</p>
  <p>학부모 연락처 3개 중 하나의 일부만 입력해도 검색됩니다. 예) 1234</p>
  <div className="rosterTools">
   <input type="search" aria-label="학생 이름 또는 학부모 전화번호 검색" placeholder="이름 또는 전화번호" value={query} onChange={e=>{setQuery(e.target.value);top()}}/>
   <select aria-label="반 선택" value={room} onChange={e=>{setRoom(e.target.value);top()}}><option value="">전체 반</option>{rooms.map(v=><option key={v} value={v}>{placement(v)}</option>)}</select>
  </div>
  <div className="rosterIndex" role="group" aria-label="이름 초성 색인">
   {['',...[...initials,'기타'].filter(v=>letters.has(v))].map(v=><button key={v} aria-pressed={letter===v} onClick={()=>{setLetter(v);top()}}>{v||'전체'}</button>)}
  </div>
  <div className="rosterIndex"><strong aria-live="polite">{matches.length}명 / 전체 {rows.length}명</strong>
   <button onClick={()=>{setQuery('');setLetter('');setRoom('');setSort({col:-1,dir:1});top()}}>검색·정렬 해제</button>
  </div>
  <div className="rosterScroll" ref={scroll}><table>
   <thead><tr><th><input type="checkbox" aria-label="검색 결과 전체 선택" checked={matches.length>0&&matches.every(x=>picked.includes(x.i))} onChange={e=>pick(e.target.checked?matches.map(x=>x.i):[])}/></th><th>수정</th>{cols.map(j=><th key={j} aria-sort={col===j?(dir===1?'ascending':'descending'):'none'}>
    <button onClick={()=>{setSort({col:j,dir:col===j?-dir:1});top()}}>{headers[j]} {col===j?(dir===1?'▲':'▼'):'↕'}</button>
   </th>)}</tr></thead>
   <tbody>{matches.map(({r,i,cells})=><tr key={i}>
    <td><input type="checkbox" aria-label={r[0]+' 선택'} checked={picked.includes(i)} onChange={e=>pick(e.target.checked?[...picked,i]:picked.filter(n=>n!==i))}/></td><td><button type="button"  disabled={disabled} aria-label={r[0]+' 수정'} onClick={()=>open(i)}>수정</button></td>
    {cols.map(j=><td key={j}>{!cells[j]?'—':j>=4&&!visible?'••• '+cells[j].slice(-4):cells[j]}{j===0&&counts.get(r[0])!>1&&<mark> 동명이인</mark>}</td>)}
   </tr>)}</tbody>
  </table></div>
  {!matches.length&&<p>검색 결과가 없습니다.</p>}
  <dialog ref={dialog} aria-label="학생 정보 수정">
   <form onSubmit={e=>{e.preventDefault();apply()}}>
    <h2>{index===rows.length?'학생 추가':'학생 정보 수정'}</h2>
    {labels.map((l,i)=><label key={l}>{l}<input value={fields[i]||''} placeholder={i===7?'선택':''} onChange={e=>{setFields(fields.map((v,j)=>i===j?e.target.value:v));setError('')}}/></label>)}
    {error&&<p role="alert">{error}</p>}
    <div className="rosterPages"><button type="button" onClick={()=>dialog.current?.close()}>취소</button><button className="primary" disabled={disabled}>{index===rows.length?'추가 반영':'수정 반영'}</button></div>
   </form>
  </dialog>
 </div>
}
