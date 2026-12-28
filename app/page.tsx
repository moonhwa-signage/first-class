'use client'
import Changes from './changes'
import {compare} from './diff'
import Print from './print'
import {parseExcel,template,download,check} from './excel'
import {useState,useEffect,useRef} from 'react'
import {BookOpen,Settings2,UserRound,CalendarDays,Phone,ArrowRight,Info,ExternalLink,ArrowLeft,CheckCircle2,Trash2,Plus,LockKeyhole} from 'lucide-react'
import {defaults,initial,normalize,type Room,type Config} from './common'
const labels={school:'학교명',year:'학년도',title:'조회 제목',intro:'조회 안내',button:'조회 버튼',note:'하단 안내',fail:'조회 실패 안내',result:'결과 제목',welcome:'환영 문구',message:'링크 안내',link:'기본 링크 버튼',back:'다시 조회 버튼'}
const blank={name:'',birth:'',phone:''}
type Snapshot={id:string,total:number,time:number}
let sessionToken=""
async function api(body?:object){
 const res=await fetch('/api',body?{method:'POST',headers:{Authorization:'Bearer '+sessionToken,'Content-Type':'application/json'},body:JSON.stringify(body)}:{cache:'no-store'})
 if(res.status===500)throw Error('서버 오류가 발생했습니다. 잠시 후 다시 시도해 주세요.')
 const data=await res.json().catch(()=>{throw Error('연결을 확인하고 다시 시도해 주세요.')}) as Config & {records:Snapshot[],error:string,configured:boolean,room:Room,list:string[][],token:string}
 if(!res.ok)throw Error(data.error)
 return data
}
export default function Home(){
 const [c,set]=useState(initial),[screen,go]=useState('home'),[fields,F]=useState(blank),[room,R]=useState<Room|null>(null),[busy,B]=useState(false),[err,E]=useState(''),[key,K]=useState(''),[tab,T]=useState(0),[raw,W]=useState(''),[saved,S]=useState(''),[clear,D]=useState(false),[ready,A]=useState(false),[registered,G]=useState(false)
 const file=useRef<HTMLInputElement>(null)
 const [records,H]=useState<Snapshot[]>([]),[selected,P]=useState(''),[previous,V]=useState<string[][]>([])
 function resetArchive(){P('');V([])}
 async function loadLists(){
  const [current,history]=await Promise.all([api({action:'print'}),api({action:'history'})])
  L(current.list);H(history.records)
 }
 const [stored,L]=useState<string[][]>([])
 const [showSample,show]=useState(false)
 const a=c.copy,admin=screen==='admin'
 async function run(fn:()=>Promise<void>){B(true);E('');S('');try{await fn()}catch(e){E(e instanceof Error?e.message:'다시 시도해 주세요.')}finally{B(false)}}
 function home(){H([]);resetArchive();if(sessionToken){void api({action:'logout'}).catch(()=>{});sessionToken=''}L([]);go('home');F(blank);R(null);K('');W('');D(false);A(false);set(initial);run(async()=>{const v=await api();set({...initial,copy:v.copy,usePhone:v.usePhone,open:v.open});G(v.configured);A(true)})}
 useEffect(()=>{home()},[])
 useEffect(()=>{if(!admin)return;const t=setTimeout(home,3600000);return()=>clearTimeout(t)},[admin])
 useEffect(()=>{if(!room)return;const t=setTimeout(home,180000);return()=>clearTimeout(t)},[room])
 function login(){run(async()=>{const {token,...config}=await api({action:'admin',key});sessionToken=token;set(config);G(true);K('');go('admin');T(0)})}
 const rows=raw.trim().split(/\r?\n/).filter(s=>s.trim()).map(s=>s.split(/\t|,/).map(v=>v.trim())).map(r=>c.usePhone===false&&r.length===3?[r[0],r[1],'',r[2]]:r).filter((r,i)=>i!==0||!['성명','이름','학생 성명'].includes(r[0])||!r[1]?.includes('생년'))
 const names=Array.from(new Set(rows.map(r=>r[3]).filter(Boolean)))
 function update(p:Partial<Config>){set({...c,...p});S('');E('')}
 function save(){run(async()=>{
  check(rows,c.usePhone!==false)
  if(clear&&!confirm('현재 명단과 모든 과거 보관본을 영구 삭제합니다. 복구할 수 없습니다. 삭제할까요?'))return
  if(rows.length){
   if(stored.length!==Object.values(c.counts).reduce((a,b)=>a+b,0))throw Error('학생 명단 탭을 다시 열어 기존 명단을 불러오세요.')
   const items=compare(stored,rows)
   const summary=['추가','제외','반 변경','확인 필요','동일'].map(k=>k+' '+items.filter(x=>x.kind===k).length+'명').join(' · ')
   if(!confirm(summary+'\n'+(stored.length?'기존 명단은 보관됩니다. ':'')+'새 명단 '+rows.length+'명을 적용할까요?'))return
  }
  const data=await api({action:'save',config:c,rows,clear})
  set(data);L(clear?[]:rows.length?rows:stored);W('');D(false);resetArchive();if(rows.length||clear)H((await api({action:'history'})).records);S(data.open?'저장했습니다. 조회가 열려 있습니다.':'저장했습니다. 조회는 중지 상태입니다.')
 })}
 function format(s:string){return s.replaceAll('{이름}',()=>fields.name.trim()).replaceAll('{반}',()=>room?.name||'')}
 const note=c.usePhone===false&&a.note===defaults.note?'입학 서류에 기재한 학생 성명과 생년월일을 입력해 주세요.':a.note
 const demo=ready&&!registered&&!c.open
 function sample(){show(false);F({...blank,name:'김하늘'});R({name:'1학년 2반',url:'',label:''});E('')}
 const alert=err?<p role="alert">{err}</p>:null
 return <div className={admin?'app admin':'app'}>
 <header><div className="brand"><span><BookOpen size={23}/></span>{a.school}</div>
 <button className="quiet" disabled={busy} onClick={()=>{if(screen!=='home'){if(!admin||confirm('조회 화면으로 돌아갈까요? 저장하지 않은 변경은 사라집니다.'))home()}else{F(blank);E('');R(null);go('login')}}}>{screen==='home'?<><Settings2 size={17}/>관리자</>:<><ArrowLeft size={17}/>{admin?'로그아웃':'조회 화면'}</>}</button></header>
 {admin?<main className="manage"><h1>반 배정 관리</h1>
 <nav>{['문구·옵션','학생 명단','반별 링크','명단 출력'].map((v,i)=><button key={v} disabled={busy} className={tab===i?'active':''} onClick={()=>{T(i);if(i===1)run(loadLists);if(i===3&&!rows.length)run(async()=>{L((await api({action:'print'})).list)});if(i===2&&names.some(n=>!c.rooms.some(r=>r.name===n)))update({rooms:[...c.rooms,...names.filter(n=>!c.rooms.some(r=>r.name===n)).map(name=>({name,url:'',label:''}))]})}}>{v}</button>)}</nav>
 <section>
 {tab===0?<><div className="upload"><h2>조회 옵션</h2><label className="check"><input type="checkbox" checked={c.usePhone!==false} onChange={e=>update({usePhone:e.target.checked})}/>학부모 연락처로 본인 확인</label>
 <p>{c.usePhone===false?'성명과 생년월일만 알면 결과와 반 링크가 공개됩니다. 두 항목이 같은 학생이 있으면 저장할 수 없습니다.':'학생 성명, 생년월일, 학부모 연락처가 모두 일치해야 조회됩니다.'}</p><p>전체 저장 시 기존 명단에도 적용됩니다. 이미 등록한 연락처는 삭제되지 않습니다.</p></div><h2>조회 화면</h2>{(Object.keys(labels) as (keyof typeof labels)[]).map(k=><div key={k}>{k==='result'&&<><h2>결과 화면</h2><p>문구에 {'{이름}'}과 {'{반}'}을 넣으면 학생 이름과 배정된 반으로 표시됩니다.</p></>}<label>{labels[k]}<textarea rows={['intro','message','note','welcome'].includes(k)?2:1} maxLength={800} value={a[k]} onChange={e=>update({copy:{...a,[k]:e.target.value}})}/></label></div>)}</>:tab===1?<><h2>등록 학생 {Object.values(c.counts).reduce((a,b)=>a+b,0)}명</h2><p>{Object.entries(c.counts).map(([n,v])=>n+' '+v+'명').join('  ·  ')}</p>
 <div className="upload">
 <b>엑셀 파일 일괄 등록</b>
 <input hidden type="file" accept=".xlsx" ref={file} onChange={e=>{
  const f=e.target.files?.[0];e.target.value=''
  if(f)run(async()=>{const value=await parseExcel(f,c.usePhone!==false);W(value);S(f.name+' · '+value.split('\n').length+'명 불러오기 완료. 전체 저장을 누르면 등록됩니다.')})
 }}/>
 <div className="actions">
 <button className="primary" disabled={busy||clear} onClick={()=>file.current?.click()}>엑셀 불러오기</button>
 <button className="primary" disabled={busy} onClick={()=>run(async()=>download(await template(),'신입생_명단_양식.xlsx'))}>양식 다운로드</button>
 </div>
 <p>첫 번째 시트에서 열 제목을 찾아 최대 1,500명까지 읽습니다. 입력 내용을 확인한 뒤 전체 저장을 눌러 주세요.</p>
 </div>
 {!!rows.length&&<><Changes before={stored} after={rows} title="저장 전 변경 내역"/><button className="quiet" onClick={()=>{W('');S('');E('')}}>새 명단 취소</button></>}
 <label>엑셀 명단 붙여넣기<textarea rows={7} disabled={clear} placeholder={'성명\t생년월일\t학부모 연락처\t반\n김하늘\t2020.03.05\t010-0000-0000\t1반'} value={raw} onChange={e=>{W(e.target.value);S('');E('')}}/></label>
 <p>{c.usePhone===false?'성명, 생년월일, 반 세 열도 가능합니다. 연락처를 포함한다면 반 앞에 넣으세요.':'성명, 생년월일, 학부모 연락처, 반 순으로 네 열을 복사하세요.'} 반 이름은 결과에 그대로 표시됩니다. 숫자의 첫 0이 사라지지 않도록 엑셀에서 텍스트 형식을 사용하세요.</p>
 <p>전체 저장을 누르면 기존 명단은 암호화해 보관하고 새 명단만 학부모 조회에 사용합니다. 보관 대상은 학생 정보와 배정 반이며, 반별 링크와 화면 설정은 유지됩니다.</p>
 {rows.length>0&&<b>입력 {rows.length}명 · {names.join(', ')}</b>}
 <div className="history"><h2>이전 명단 보관함 · {records.length}건</h2>
 {!records.length?<p>명단을 교체하면 여기에 이전 명단이 표시됩니다.</p>:<>
 <select aria-label="보관 시각 및 인원" disabled={busy||clear} value={selected} onChange={e=>{const id=e.target.value;resetArchive();if(id)run(async()=>{const r=await api({action:'print',archive:id});P(id);V(r.list)})}}>
 <option value="">보관 시각 및 인원 선택</option>
 {records.map(r=><option key={r.id} value={r.id}>{new Date(r.time).toLocaleString('ko-KR',{timeZone:'Asia/Seoul'})} · {r.total}명</option>)}</select>
 {selected&&<><Changes key={selected} before={previous} after={stored} title="보관본 → 현재 명단"/><div><button disabled={busy||clear} onClick={()=>{if(raw&&!confirm('작성 중인 명단을 보관본으로 바꿀까요?'))return;W(previous.map(r=>r.join('\t')).join('\n'));resetArchive();S('복원할 명단을 불러왔습니다. 변경 내역 확인 후 전체 저장을 눌러 주세요.');window.scrollTo(0,0)}}>보관본을 새 명단으로 불러오기</button></div></>}
 </>}</div>
 <label className="check"><input type="checkbox" disabled={!!raw} checked={clear} onChange={e=>{D(e.target.checked);S('')}}/>저장할 때 현재 명단과 모든 보관본 영구 삭제</label></>:tab===3?(busy?<p>명단을 불러오는 중입니다.</p>:<Print key={c.version} c={c} rows={rows.length?rows:stored} draft={!!rows.length}/>):<>
 <h2>반별 안내 링크</h2><p>명단의 반 이름과 정확히 맞춰 주세요. 주소를 비우면 해당 반의 링크 버튼과 링크 안내가 숨겨집니다.</p>
 {c.rooms.map((r,i)=><fieldset key={i}>{(['name','url','label'] as const).map((k,j)=><label key={k}>{['반 이름','링크 주소','버튼 문구 (선택)'][j]}<input disabled={k==='name'&&Object.hasOwn(c.counts,r.name)} value={r[k]} placeholder={['1반','https://',a.link][j]} onChange={e=>update({rooms:c.rooms.map((v,l)=>i===l?{...r,[k]:e.target.value}:v)})}/></label>)}{!Object.hasOwn(c.counts,r.name)&&<button aria-label="반 삭제" onClick={()=>update({rooms:c.rooms.filter((_,l)=>l!==i)})}><Trash2 size={18}/></button>}</fieldset>)}
 <button className="quiet" onClick={()=>update({rooms:[...c.rooms,...(names.filter(n=>!c.rooms.some(r=>r.name===n)).length?names.filter(n=>!c.rooms.some(r=>r.name===n)).map(name=>({name,url:'',label:''})):[{name:'',url:'',label:''}])]})}><Plus size={16}/>반 추가</button></>}
 </section><aside>{alert}{saved&&<p role="status">{saved}</p>}<div><label className="check"><input type="checkbox" checked={c.open} onChange={e=>update({open:e.target.checked})}/>학부모 조회 허용</label><button className="primary" disabled={busy} onClick={save}>전체 저장</button></div></aside></main>
 :<main className="center"><div className="heading"><b>{a.year}</b><h1>{room?a.result:screen==='login'?'관리자 로그인':a.title}</h1><p>{room?format(a.welcome):screen==='login'?'학교 관리자 비밀번호를 입력해 주세요.':a.intro}</p></div>
 {room?<section className="result">{demo&&<p>미리보기</p>}<CheckCircle2 size={38}/><p>{fields.name.trim()} 학생의 배정 학급</p><strong>{room.name}</strong>{demo&&<><p>{a.message}</p><button className="primary" onClick={()=>show(!showSample)}>{a.link}<ExternalLink size={18}/></button>{showSample&&<p className="note">실제 조회 시 관리자가 이 반에 설정한 링크가 새 창에서 열립니다.</p>}</>}{room.url&&<><p>{format(a.message)}</p><a className="primary" href={room.url} target="_blank" rel="noopener noreferrer">{format(room.label||a.link)}<ExternalLink size={19}/></a></>}<button className="again" onClick={home}><ArrowLeft size={16}/>{a.back}</button></section>
 :screen==='login'?<form onSubmit={e=>{e.preventDefault();login()}}><label>관리자 비밀번호<div className="field"><LockKeyhole/><input type="password" required value={key} onChange={e=>K(e.target.value)}/></div></label>{alert}<button disabled={busy} className="primary">관리자 로그인</button></form>:
 <form autoComplete="off" onSubmit={e=>{e.preventDefault();run(async()=>{
 if(!normalize(fields.name,fields.birth,fields.phone,c.usePhone===false))throw Error('입력한 조회 정보를 확인해 주세요.')
 const v=await api({action:'lookup',fields});set({...c,copy:v.copy});F({...blank,name:fields.name});R(v.room)
 })}}>
 {(['name','birth','phone'] as const).filter(k=>k!=='phone'||c.usePhone!==false).map((k,i)=>{const Icon=[UserRound,CalendarDays,Phone][i];return <label key={k}>{['학생 성명','생년월일','학부모 연락처'][i]}{i===1&&<small>6자리 또는 8자리</small>}<div className="field"><Icon/><input disabled={demo||!c.open} required maxLength={i?20:60} inputMode={i?'tel':'text'} placeholder={['학생 이름을 입력해 주세요','예) 200305 또는 2020.03.05','010-0000-0000'][i]} value={demo?['김하늘','2020.03.05','010-0000-0000'][i]:fields[k]} onChange={e=>{F({...fields,[k]:e.target.value});E('')}}/></div></label>})}
  {alert}{demo?<button type="button" className="primary" onClick={sample}>배정 결과 미리보기<ArrowRight size={21}/></button>:<button className="primary" disabled={busy||!ready||!c.open}>{ready&&!c.open?'현재 조회 기간이 아닙니다':a.button}{(!ready||c.open)&&<ArrowRight size={21}/>}</button>}
 {(note||demo)&&<div className="note"><Info size={16}/>{demo?"설정 전입니다. 가상 학생으로 결과를 미리 볼 수 있어요.":note}</div>}</form>}
 </main>}
 </div>
}
