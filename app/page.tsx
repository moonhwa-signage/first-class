'use client'
import Print from './print'
import {parseExcel,template,download,check} from './excel'
import {useState,useEffect,useRef} from 'react'
import {BookOpen,Settings2,UserRound,CalendarDays,Phone,ArrowRight,Info,ExternalLink,ArrowLeft,CheckCircle2,Trash2,Plus,LockKeyhole} from 'lucide-react'
import {defaults,initial,normalize,type Room,type Config} from './common'
const labels={school:'학교명',year:'학년도',title:'조회 제목',intro:'조회 안내',button:'조회 버튼',note:'하단 안내',fail:'조회 실패 안내',result:'결과 제목',welcome:'환영 문구',message:'링크 안내',link:'기본 링크 버튼',back:'다시 조회 버튼'}
const blank={name:'',birth:'',phone:''}
let sessionToken=""
async function api(body?:object){
 const res=await fetch('/api',body?{method:'POST',headers:{Authorization:'Bearer '+sessionToken,'Content-Type':'application/json'},body:JSON.stringify(body)}:{cache:'no-store'})
 if(res.status===500)throw Error('서버 오류가 발생했습니다. 잠시 후 다시 시도해 주세요.')
 const data=await res.json().catch(()=>{throw Error('연결을 확인하고 다시 시도해 주세요.')}) as Config & {error:string,configured:boolean,room:Room,list:string[][],token:string}
 if(!res.ok)throw Error(data.error)
 return data
}
export default function Home(){
 const [c,set]=useState(initial),[screen,go]=useState('home'),[fields,F]=useState(blank),[room,R]=useState<Room|null>(null),[busy,B]=useState(false),[err,E]=useState(''),[key,K]=useState(''),[tab,T]=useState(0),[raw,W]=useState(''),[saved,S]=useState(''),[clear,D]=useState(false),[ready,A]=useState(false),[registered,G]=useState(false)
 const file=useRef<HTMLInputElement>(null)
 const [stored,L]=useState<string[][]>([])
 const [showSample,show]=useState(false)
 const a=c.copy,admin=screen==='admin'
 async function run(fn:()=>Promise<void>){B(true);E('');S('');try{await fn()}catch(e){E(e instanceof Error?e.message:'다시 시도해 주세요.')}finally{B(false)}}
 function home(){if(sessionToken){void api({action:'logout'}).catch(()=>{});sessionToken=''}L([]);go('home');F(blank);R(null);K('');W('');D(false);A(false);set(initial);run(async()=>{const v=await api();set({...initial,copy:v.copy,open:v.open});G(v.configured);A(true)})}
 useEffect(()=>{home()},[])
 useEffect(()=>{if(!admin)return;const t=setTimeout(home,3600000);return()=>clearTimeout(t)},[admin])
 useEffect(()=>{if(!room)return;const t=setTimeout(home,180000);return()=>clearTimeout(t)},[room])
 function login(){run(async()=>{const {token,...config}=await api({action:'admin',key});sessionToken=token;set(config);G(true);K('');go('admin');T(0)})}
 const rows=raw.trim().split(/\r?\n/).filter(s=>s.trim()).map(s=>s.split(/\t|,/).map(v=>v.trim())).filter((r,i)=>i!==0||!['성명','이름','학생 성명'].includes(r[0])||!r[1]?.includes('생년'))
 const names=Array.from(new Set(rows.map(r=>r[3]).filter(Boolean)))
 function update(p:Partial<Config>){set({...c,...p});S('');E('')}
 function save(){run(async()=>{
  check(rows)
  if((rows.length||clear)&&Object.keys(c.counts).length&&!confirm(clear?'등록 명단을 모두 삭제할까요?':'기존 학생 명단 전체를 새 명단으로 교체할까요?'))return
  const data=await api({action:'save',config:c,rows,clear})
  set(data);L(clear?[]:rows.length?rows:stored);W('');D(false);S(data.open?'저장했습니다. 조회가 열려 있습니다.':'저장했습니다. 조회는 중지 상태입니다.')
 })}
 function format(s:string){return s.replaceAll('{이름}',()=>fields.name.trim()).replaceAll('{반}',()=>room?.name||'')}
 const demo=ready&&!registered&&!c.open
 function sample(){show(false);F({...blank,name:'김하늘'});R({name:'1학년 2반',url:'',label:''});E('')}
 const alert=err?<p role="alert">{err}</p>:null
 return <div className={admin?'app admin':'app'}>
 <header><div className="brand"><span><BookOpen size={23}/></span>{a.school}</div>
 <button className="quiet" disabled={busy} onClick={()=>{if(screen!=='home'){if(!admin||confirm('조회 화면으로 돌아갈까요? 저장하지 않은 변경은 사라집니다.'))home()}else{F(blank);E('');R(null);go('login')}}}>{screen==='home'?<><Settings2 size={17}/>관리자</>:<><ArrowLeft size={17}/>{admin?'로그아웃':'조회 화면'}</>}</button></header>
 {admin?<main className="manage"><h1>반 배정 관리</h1>
 <nav>{['화면 문구','학생 명단','반별 링크','명단 출력'].map((v,i)=><button key={v} disabled={busy} className={tab===i?'active':''} onClick={()=>{T(i);if(i===3&&!rows.length)run(async()=>{L((await api({action:'print'})).list)});if(i===2&&names.some(n=>!c.rooms.some(r=>r.name===n)))update({rooms:[...c.rooms,...names.filter(n=>!c.rooms.some(r=>r.name===n)).map(name=>({name,url:'',label:''}))]})}}>{v}</button>)}</nav>
 <section>
 {tab===0?<><h2>조회 화면</h2>{(Object.keys(labels) as (keyof typeof labels)[]).map(k=><div key={k}>{k==='result'&&<><h2>결과 화면</h2><p>문구에 {'{이름}'}과 {'{반}'}을 넣으면 학생 이름과 배정된 반으로 표시됩니다.</p></>}<label>{labels[k]}<textarea rows={['intro','message','note','welcome'].includes(k)?2:1} maxLength={800} value={a[k]} onChange={e=>update({copy:{...a,[k]:e.target.value}})}/></label></div>)}</>:tab===1?<><h2>등록 학생 {Object.values(c.counts).reduce((a,b)=>a+b,0)}명</h2><p>{Object.entries(c.counts).map(([n,v])=>n+' '+v+'명').join('  ·  ')}</p>
 <div className="upload">
 <b>엑셀 파일 일괄 등록</b>
 <input hidden type="file" accept=".xlsx" ref={file} onChange={e=>{
  const f=e.target.files?.[0];e.target.value=''
  if(f)run(async()=>{const value=await parseExcel(f);W(value);S(f.name+' · '+value.split('\n').length+'명 불러오기 완료. 전체 저장을 누르면 등록됩니다.')})
 }}/>
 <div className="actions">
 <button className="primary" disabled={busy||clear} onClick={()=>file.current?.click()}>엑셀 불러오기</button>
 <button className="primary" disabled={busy} onClick={()=>run(async()=>download(await template(),'신입생_명단_양식.xlsx'))}>양식 다운로드</button>
 </div>
 <p>첫 번째 시트에서 열 제목을 찾아 최대 1,500명까지 읽습니다. 입력 내용을 확인한 뒤 전체 저장을 눌러 주세요.</p>
 </div>
 <label>엑셀 명단 붙여넣기<textarea rows={7} disabled={clear} placeholder={'성명\t생년월일\t학부모 연락처\t반\n김하늘\t2020.03.05\t010-0000-0000\t1반'} value={raw} onChange={e=>{W(e.target.value);S('');E('')}}/></label>
 <p>성명, 생년월일, 학부모 연락처, 반 순으로 네 열을 복사하세요. 반 이름은 결과에 그대로 표시됩니다. 숫자의 첫 0이 사라지지 않도록 엑셀에서 텍스트 형식을 사용하세요.</p>
 <p>새 명단을 저장하면 기존 명단 전체가 교체됩니다. 원본은 따로 보관하세요. 출력을 위해 학생 명단을 서버에 암호화해 저장합니다. 전체 명단 삭제 시 출력용 명단도 삭제됩니다.</p>
 {rows.length>0&&<b>입력 {rows.length}명 · {names.join(', ')}</b>}
 <label className="check"><input type="checkbox" disabled={!!raw} checked={clear} onChange={e=>{D(e.target.checked);S('')}}/>저장할 때 전체 명단 삭제</label></>:tab===3?(busy?<p>명단을 불러오는 중입니다.</p>:<Print key={c.version} c={c} rows={rows.length?rows:stored} draft={!!rows.length}/>):<>
 <h2>반별 안내 링크</h2><p>명단의 반 이름과 정확히 맞춰 주세요. 주소를 비우면 해당 반의 링크 버튼과 링크 안내가 숨겨집니다.</p>
 {c.rooms.map((r,i)=><fieldset key={i}>{(['name','url','label'] as const).map((k,j)=><label key={k}>{['반 이름','링크 주소','버튼 문구 (선택)'][j]}<input disabled={k==='name'&&Object.hasOwn(c.counts,r.name)} value={r[k]} placeholder={['1반','https://',a.link][j]} onChange={e=>update({rooms:c.rooms.map((v,l)=>i===l?{...r,[k]:e.target.value}:v)})}/></label>)}{!Object.hasOwn(c.counts,r.name)&&<button aria-label="반 삭제" onClick={()=>update({rooms:c.rooms.filter((_,l)=>l!==i)})}><Trash2 size={18}/></button>}</fieldset>)}
 <button className="quiet" onClick={()=>update({rooms:[...c.rooms,...(names.filter(n=>!c.rooms.some(r=>r.name===n)).length?names.filter(n=>!c.rooms.some(r=>r.name===n)).map(name=>({name,url:'',label:''})):[{name:'',url:'',label:''}])]})}><Plus size={16}/>반 추가</button></>}
 </section><aside>{alert}{saved&&<p role="status">{saved}</p>}<div><label className="check"><input type="checkbox" checked={c.open} onChange={e=>update({open:e.target.checked})}/>학부모 조회 허용</label><button className="primary" disabled={busy} onClick={save}>전체 저장</button></div></aside></main>
 :<main className="center"><div className="heading"><b>{a.year}</b><h1>{room?a.result:screen==='login'?'관리자 로그인':a.title}</h1><p>{room?format(a.welcome):screen==='login'?'학교 관리자 비밀번호를 입력해 주세요.':a.intro}</p></div>
 {room?<section className="result">{demo&&<p>미리보기</p>}<CheckCircle2 size={38}/><p>{fields.name.trim()} 학생의 배정 학급</p><strong>{room.name}</strong>{demo&&<><p>{a.message}</p><button className="primary" onClick={()=>show(!showSample)}>{a.link}<ExternalLink size={18}/></button>{showSample&&<p className="note">실제 조회 시 관리자가 이 반에 설정한 링크가 새 창에서 열립니다.</p>}</>}{room.url&&<><p>{format(a.message)}</p><a className="primary" href={room.url} target="_blank" rel="noopener noreferrer">{format(room.label||a.link)}<ExternalLink size={19}/></a></>}<button className="again" onClick={home}><ArrowLeft size={16}/>{a.back}</button></section>
 :screen==='login'?<form onSubmit={e=>{e.preventDefault();login()}}><label>관리자 비밀번호<div className="field"><LockKeyhole/><input type="password" required value={key} onChange={e=>K(e.target.value)}/></div></label>{alert}<button disabled={busy} className="primary">관리자 로그인</button></form>:
 <form autoComplete="off" onSubmit={e=>{e.preventDefault();run(async()=>{
 if(!normalize(fields.name,fields.birth,fields.phone))throw Error('생년월일과 연락처 형식을 확인해 주세요.')
 const v=await api({action:'lookup',fields});set({...c,copy:v.copy});F({...blank,name:fields.name});R(v.room)
 })}}>
 {(['name','birth','phone'] as const).map((k,i)=>{const Icon=[UserRound,CalendarDays,Phone][i];return <label key={k}>{['학생 성명','생년월일','학부모 연락처'][i]}{i===1&&<small>6자리 또는 8자리</small>}<div className="field"><Icon/><input disabled={demo||!c.open} required maxLength={i?20:60} inputMode={i?'tel':'text'} placeholder={['학생 이름을 입력해 주세요','예) 200305 또는 2020.03.05','010-0000-0000'][i]} value={demo?['김하늘','2020.03.05','010-0000-0000'][i]:fields[k]} onChange={e=>{F({...fields,[k]:e.target.value});E('')}}/></div></label>})}
  {alert}{demo?<button type="button" className="primary" onClick={sample}>배정 결과 미리보기<ArrowRight size={21}/></button>:<button className="primary" disabled={busy||!ready||!c.open}>{ready&&!c.open?'현재 조회 기간이 아닙니다':a.button}{(!ready||c.open)&&<ArrowRight size={21}/>}</button>}
 {(a.note||demo)&&<div className="note"><Info size={16}/>{demo?"설정 전입니다. 가상 학생으로 결과를 미리 볼 수 있어요.":a.note}</div>}</form>}
 </main>}
 </div>
}
