'use client'
import {version as appVersion} from '../package.json'
import Password from './password'
import {Stats,Backup,Countdown,resultImage,pretty,audit} from './tools'
import Roster from './roster'
import Changes from './changes'
import {compare} from './diff'
import Print from './print'
import {parseExcel,template,download,check} from './excel'
import {useState,useEffect,useRef} from 'react'
import {BookOpen,Settings2,UserRound,CalendarDays,Phone,ArrowRight,Info,ExternalLink,ArrowLeft,CheckCircle2,Trash2,Plus,LockKeyhole} from 'lucide-react'
import {placement,phase,validPeriod,fromSheet,toSheet,lookupId,defaults,initial,normalize,type Room,type Config} from './common'
const labels={notice:'학교 공지사항',admission:'입학식 안내',school:'학교명',year:'학년도',title:'조회 제목',intro:'조회 안내',button:'조회 버튼',note:'하단 안내',fail:'조회 실패 안내',result:'결과 제목',welcome:'환영 문구',message:'링크 안내',link:'기본 링크 버튼',back:'다시 조회 버튼'}
const blank={name:'',birth:'',phone:''}
type Snapshot={id:string,total:number,time:number}
let sessionToken=""
const tabKey='first-class.admin'
function remember(tab?:number){
 try{
  if(tab===undefined)sessionStorage.removeItem(tabKey)
  else sessionStorage.setItem(tabKey,JSON.stringify({token:sessionToken,tab}))
 }catch{/* Storage may be disabled. */}
}
async function api(body?:object){
 const res=await fetch('/api',body?{method:'POST',headers:{Authorization:'Bearer '+sessionToken,'Content-Type':'application/json'},body:JSON.stringify(body)}:{cache:'no-store'})
 if(res.status===500)throw Error('서버 오류가 발생했습니다. 잠시 후 다시 시도해 주세요.')
 const data=await res.json().catch(()=>{throw Error('연결을 확인하고 다시 시도해 주세요.')}) as Config & {school:string,total:number,archives:number,needsSetup:boolean,config:Config,remaining:number,times:number[],now:number,records:Snapshot[],error:string,configured:boolean,room:Room,list:string[][],token:string}
 if(!res.ok)throw Error(data.error)
 return data
}
export default function Home(){
 const [c,set]=useState(initial),[screen,go]=useState('home'),[fields,F]=useState(blank),[room,R]=useState<Room|null>(null),[busy,B]=useState(false),[err,E]=useState(''),[key,K]=useState(''),[tab,T]=useState(0),[raw,W]=useState(''),[saved,S]=useState(''),[clear,D]=useState(false),[ready,A]=useState(false),[registered,G]=useState(false)
 const [setup,Setup]=useState(false)
 const [trial,preview]=useState(false),[choice,choose]=useState(0)
 const [clock,offset]=useState(0)
 const file=useRef<HTMLInputElement>(null)
 const [records,H]=useState<Snapshot[]>([]),[selected,P]=useState(''),[previous,V]=useState<string[][]>([])
 function resetArchive(){P('');V([])}
 const [base,baseline]=useState(initial),[times,Times]=useState<number[]>([]),[expiry,extend]=useState(0),[warn,Warn]=useState(false),[menu,Menu]=useState(false)
 const dirty=!!raw||clear||JSON.stringify(base)!==JSON.stringify(c)
 async function stats(){
  const v=await api({action:'stats'})
  if(v.version!==base.version)throw Error('명단이 변경되었습니다. 다시 로그인하세요.')
  Times(v.times);L(v.list)
 }
 async function loadLists(){
  const [current,history]=await Promise.all([api({action:'print'}),api({action:'history'})])
  L(current.list);H(history.records)
 }
 const [stored,L]=useState<string[][]>([])
 const [showSample,show]=useState(false)
 const a=c.copy,admin=screen==='admin'
 async function run(fn:()=>Promise<void>){B(true);E('');S('');try{await fn()}catch(e){E(e instanceof Error?e.message:'다시 시도해 주세요.')}finally{B(false)}}
 function home(){remember();baseline(initial);Times([]);Warn(false);Menu(false);preview(false);H([]);resetArchive();if(sessionToken){void api({action:'logout'}).catch(()=>{});sessionToken=''}L([]);go('home');F(blank);R(null);K('');W('');D(false);A(false);set(initial);run(async()=>{const v=await api();offset(v.now-Date.now());set({...initial,theme:v.theme,period:v.period,copy:{...defaults,...v.copy},usePhone:v.usePhone,open:v.open});G(v.configured);Setup(v.needsSetup);A(true)})}
 const [restoring,restoringNow]=useState(true)
 useEffect(()=>{
  let saved
  try{saved=JSON.parse(sessionStorage.getItem(tabKey)||'null')}catch{}
  if(!saved?.token){home();restoringNow(false);return}
  sessionToken=saved.token
  const last=Number.isInteger(saved.tab)&&saved.tab>=0&&saved.tab<8?saved.tab:4
  run(async()=>{
   let result
   try{result=await api({action:'resume'})}
   catch{sessionToken='';home();return}
   enter(result.config,last,result.remaining)
   if(window.history.state?.firstClassPreview)window.history.replaceState(null,'')
   await statsForTab(last)
  }).finally(()=>restoringNow(false))
 },[])
 useEffect(()=>{if(admin&&sessionToken)remember(tab)},[admin,tab])
 useEffect(()=>{
  if(screen!=='home'||!ready||!c.period)return
  const now=Date.now()+clock
  const p=c.period
  const start=Date.parse(p.start+'T00:00:00+09:00')
  const end=Date.parse(p.end+'T00:00:00+09:00')+86400000
  if(now>=end&&!c.open)return
  const change=now<start?start:now<end?end:now
  const t=setTimeout(home,Math.min(2147480000,Math.max(0,change-now)+500))
  return ()=>clearTimeout(t)
 },[screen,ready,c.period,clock,c.open])
 useEffect(()=>{
  if(!admin)return
  const w=setTimeout(()=>Warn(true),expiry-Date.now()-300000),t=setTimeout(home,expiry-Date.now())
  return()=>{clearTimeout(w);clearTimeout(t)}
 },[admin,expiry])
 useEffect(()=>{
  if(!admin||!dirty)return
  const leave=(e:BeforeUnloadEvent)=>{e.preventDefault();e.returnValue=''}
  window.addEventListener('beforeunload',leave);return()=>window.removeEventListener('beforeunload',leave)
 },[admin,dirty])
 useEffect(()=>{if(!room||trial)return;const t=setTimeout(home,180000);return()=>clearTimeout(t)},[room,trial])
 function enter(config:Config,last:number,remaining:number){
  const loaded={...config,copy:{...defaults,...config.copy}}
  set(loaded);baseline(loaded);extend(Date.now()+remaining);G(true);K('');go('admin');T(last);remember(last)
 }
 async function statsForTab(last:number){
  if(last===7)return loadLists()
  const v=await api({action:'stats'});L(v.list);Times(v.times)
 }
 function rotate(form:HTMLFormElement){
  const data=new FormData(form)
  const confirmation=data.get('confirmation'),currentPassword=data.get('password')
  run(async()=>{
   if(confirmation!=='명단 영구 삭제')throw Error('확인 문구에 명단 영구 삭제를 정확히 입력하세요.')
   const info=await api({action:'rotationInfo',key:currentPassword})
   if(!window.confirm(info.school+'의 현재 명단 '+info.total+'명, 보관본 '+info.archives+'건, 조회 기록을 모두 영구 삭제합니다.\n학부모 조회가 중지되며 되돌릴 수 없습니다. 새 키를 생성할까요?'))return
   await api({action:'rotateRosterKey',key:currentPassword,confirmation,version:info.version})
   form.reset();remember();sessionToken='';K('')
   window.alert('명단 삭제 및 키 재생성이 완료되었습니다. 기존 관리자 비밀번호로 다시 로그인하세요.')
   window.location.reload()
  })
 }
 function login(form:HTMLFormElement){run(async()=>{
  const data=new FormData(form)
  const newKey=String(data.get('newKey')||'')
  if(setup&&newKey!==data.get('confirm'))throw Error('새 비밀번호가 일치하지 않습니다.')
  const {token,...config}=await api(setup?{action:'setup',key,school:data.get('school'),newKey}:{action:'admin',key})
  Setup(false)
  sessionToken=token;enter(config,4,3600000);await statsForTab(4)
 })}
 const rows=raw.trim().split(/\r?\n/).filter(s=>s.trim()).map(s=>s.split(s.includes('\t')?'\t':',').map(v=>v.trim())).map(fromSheet).filter((r,i)=>i!==0||!['성명','이름','학생 성명'].includes(r[0])||!r[1]?.includes('생년'))
 const names=Array.from(new Set(rows.map(r=>r[3]).filter(Boolean)))
 function update(p:Partial<Config>){set({...c,...p});S('');E('')}
 function resetRoster(){
  if(!confirm('현재 등록된 명단을 보관한 뒤 초기화하고 학부모 조회를 중지할까요?\n저장하지 않은 명단은 사라집니다. 기존 보관본과 반별 링크는 유지됩니다.'))return
  run(async()=>{
   const data=await api({action:'save',config:{version:c.version},rows:[],reset:true})
   baseline(data);Times([]);set({...c,counts:data.counts,version:data.version,open:false});L([]);W('');resetArchive()
   H((await api({action:'history'})).records)
   S('명단을 초기화했습니다. 보관본에서 복원할 수 있습니다.')
  })
 }
 function save(){run(async()=>{
  if(c.period&&!validPeriod(c.period)){T(0);throw Error('시작일과 종료일을 모두 입력하고 날짜 순서를 확인하세요.')}
  check(rows,c.usePhone!==false)
  if(c.open&&!clear){
   const issues=audit(rows.length?rows:stored,c)
   if(issues.length&&!confirm('공개 전 점검\n'+issues.join('\n')+'\n이대로 저장할까요?'))return
  }
  if(!clear&&!rows.length&&base.usePhone!==c.usePhone&&!confirm('연락처 확인 방식을 변경하면 조회 통계가 초기화됩니다. 계속할까요?'))return
  if(clear&&!confirm('현재 명단과 모든 과거 보관본을 영구 삭제합니다. 복구할 수 없습니다. 삭제할까요?'))return
  if(rows.length){
   if(stored.length!==Object.values(c.counts).reduce((a,b)=>a+b,0))throw Error('학생 명단 탭을 다시 열어 기존 명단을 불러오세요.')
   const items=compare(stored,rows)
   const summary=['추가','제외','반 변경','번호 변경','확인 필요','동일'].map(k=>k+' '+items.filter(x=>x.kind===k).length+'명').join(' · ')
   if(!confirm(summary+'\n'+(stored.length?'기존 명단은 보관됩니다. ':'')+'새 명단 '+rows.length+'명을 적용할까요? 조회 통계가 초기화됩니다.'))return
  }
  const data=await api({action:'save',config:c,rows,clear})
  baseline(data);if(clear||rows.length||base.usePhone!==data.usePhone)Times([]);set(data);L(clear?[]:rows.length?rows:stored);W('');D(false);resetArchive();if(rows.length||clear)H((await api({action:'history'})).records);S('저장했습니다. '+(data.open?phase(data.period,Date.now()+clock):'조회 중지'+(Object.keys(data.counts).length?'':' · 명단 등록 후 조회를 허용하세요.')))
 })}
 function format(s:string){return s.replaceAll('{이름}',()=>fields.name.trim()).replaceAll('{반}',()=>placement(room?.name||''))}
 const note=c.usePhone!==false&&a.note===defaults.note?'학교에 등록한 학부모 연락처 중 하나를 입력해 주세요.':c.usePhone===false&&a.note===defaults.note?'입학 서류에 기재한 학생 성명과 생년월일을 입력해 주세요.':a.note
 const options=c.rooms.map(r=>({...r,name:r.name.trim(),url:r.url.trim()})).filter(r=>r.name)
 for(const name of [...Object.keys(c.counts),...names])if(!options.some(r=>r.name===name))options.push({name,url:'',label:''})
 const synthetic=!options.length
 if(synthetic)for(const name of ['1학년 1반','1학년 2반','1학년 3반'])options.push({name,url:'',label:''})
 function example(i:number){
  return {name:['김하늘','이봄','박지우'][i%3],birth:['2020.03.05','2020.07.21','2020.11.09'][i%3],phone:c.usePhone===false?'':'010-0000-'+String(i+1).padStart(4,'0')}
 }
 useEffect(()=>{
  if(!trial)return
  function back(){exitPractice()}
  window.addEventListener('popstate',back)
  return ()=>window.removeEventListener('popstate',back)
 },[trial])
 function practice(i:number){
  if(!trial&&!window.history.state?.firstClassPreview){
   window.history.pushState({firstClassPreview:true},'')
  }
  choose(i);preview(true);F(example(i));R(null);E('');show(false);window.scrollTo(0,0)
 }
 function exitPractice(){preview(false);F(blank);R(null);E('');show(false);window.scrollTo(0,0)}
 const demo=!trial&&ready&&!registered&&!c.open
 function sample(){show(false);F({...blank,name:'김하늘'});R({name:'1학년 2반',url:'',label:''});E('')}
 const alert=err?<p role="alert">{err}</p>:null
 if(restoring)return <main className="center" role="status">로그인 상태 확인 중…</main>
 return <div className={admin&&!trial?'app admin':'app theme'+(c.theme||1)}>
 {admin&&warn&&<div className="expiry">5분 이내 자동 로그아웃됩니다. 변경 사항을 저장하세요.<button disabled={busy} onClick={()=>run(async()=>{await api({action:'extend'});extend(Date.now()+3600000);Warn(false)})}>1시간 연장</button></div>}
 <header><div className="brand"><span><BookOpen size={23}/></span><div className="schoolName">{a.school}</div><small className="versionBadge" aria-label={'버전 '+appVersion}>v{appVersion}</small></div>
 <button className="quiet" disabled={busy} onClick={()=>{if(trial){if(window.history.state?.firstClassPreview)window.history.back();else exitPractice();return}if(screen!=='home'){if(!admin||confirm('조회 화면으로 돌아갈까요? 저장하지 않은 변경은 사라집니다.'))home()}else{F(blank);E('');R(null);go('login')}}}>{screen==='home'?<><Settings2 size={17}/>관리자</>:<><ArrowLeft size={17}/>{trial?'관리자로 돌아가기':admin?'로그아웃':'조회 화면'}</>}</button></header>
 {admin&&!trial?<main className="manage"><div className="adminTitle"><h1>반 배정 관리</h1><Password disabled={busy} change={async(key,newKey)=>{
 await api({action:'changePassword',key,newKey})
 sessionToken='';home();go('login');window.alert('비밀번호가 변경되었습니다. 새 비밀번호로 로그인해 주세요.')
 }}/></div>
 <button className="tryButton" disabled={busy} onClick={()=>practice(0)}>학부모 조회 체험 <ArrowRight size={18}/></button>
 <button className="menuToggle" aria-expanded={menu} onClick={()=>Menu(!menu)}>☰ 관리 메뉴　{menu?'닫기':'열기'}</button>
 <nav className={menu?'expanded':''}>{[4,1,5,2,6,3,7,0].map(i=>{const v=['환경설정','학생 명단','반별 링크','명단 출력','대시보드','엑셀 관리','조회 현황','명단 이력'][i];return <button key={v} disabled={busy} className={tab===i?'active':''} onClick={()=>{T(i);Menu(false);if(i===4||i===6)run(stats);if([1,5,7].includes(i))run(loadLists);if(i===3&&!rows.length)run(async()=>{L((await api({action:'print'})).list)});if(i===2&&names.some(n=>!c.rooms.some(r=>r.name===n)))update({rooms:[...c.rooms,...names.filter(n=>!c.rooms.some(r=>r.name===n)).map(name=>({name,url:'',label:''}))]})}}>{v}</button>})}</nav>
 <section>
 {tab===4||tab===6?<Stats c={base} list={stored} times={times} detail={tab===6} refresh={()=>run(stats)}/>:tab===0?<><h2>학부모 화면 디자인</h2><div className="rosterIndex">{['새봄 캠퍼스','학교 안내문','입학 초대장','네이비·퍼플','큰 글씨'].map((title,i)=><button className="quiet" key={title} aria-pressed={(c.theme||1)===i+1} onClick={()=>update({theme:i+1})}>{i+1}. {title}</button>)}</div><p>학부모 조회 체험에서 저장 전에 확인할 수 있습니다.</p><div className="upload period"><h2>학부모 조회 기간</h2>
 <label className="check"><input type="checkbox" checked={!!c.period} onChange={e=>update(e.target.checked?{period:{start:'',end:''},open:true}:{period:undefined,open:false})}/>날짜로 예약하기</label>
 {c.period?<><div className="dates">{(['start','end'] as const).map(k=><label key={k}>{k==='start'?'시작일':'종료일'}<input type="date" value={c.period![k]} onChange={e=>update({period:{...c.period!,[k]:e.target.value}})}/></label>)}</div>
 <p>한국 시간 기준 시작일 0시부터 종료일이 끝날 때까지 조회할 수 있습니다. 하루만 열려면 두 날짜를 같게 설정하세요.</p>
 <p><b>저장 시 상태 · {!validPeriod(c.period)?'날짜 확인 필요':!c.open?'조회 일시 중지':!rows.length&&!Object.keys(c.counts).length?'명단 등록 필요':phase(c.period,Date.now()+clock)}</b></p>
 <p>하단의 ‘학부모 조회 허용’을 켜고 전체 저장하세요. 허용을 끄면 날짜는 유지되고 조회만 중지됩니다.</p></>:<p>날짜 제한 없이 하단의 ‘학부모 조회 허용’으로 직접 열고 닫습니다. 예약을 해제하면 조회도 꺼집니다.</p>}</div>
 <div className="upload"><h2>조회 옵션</h2><label className="check"><input type="checkbox" checked={c.usePhone!==false} onChange={e=>update({usePhone:e.target.checked})}/>학부모 연락처로 본인 확인</label>
 <p>{c.usePhone===false?'성명과 생년월일만 알면 결과와 반 링크가 공개됩니다. 두 항목이 같은 학생이 있으면 저장할 수 없습니다.':'학생 성명, 생년월일과 등록한 연락처 중 한 번호가 일치해야 조회됩니다.'}</p><p>전체 저장 시 기존 명단에도 적용됩니다. 이미 등록한 연락처는 삭제되지 않습니다.</p></div><h2>조회 화면</h2>{(Object.keys(labels) as (keyof typeof labels)[]).map(k=><div key={k}>{k==='result'&&<><h2>결과 화면</h2><p>문구에 {'{이름}'}과 {'{반}'}을 넣으면 학생 이름과 배정된 반으로 표시됩니다.</p></>}<label>{labels[k]}<textarea rows={['intro','message','note','welcome'].includes(k)?2:1} maxLength={800} value={a[k]} onChange={e=>update({copy:{...a,[k]:e.target.value}})}/></label></div>)}</>:tab===1?<><h2>등록 학생 {Object.values(c.counts).reduce((a,b)=>a+b,0)}명</h2><p>{Object.entries(c.counts).map(([n,v])=>n+' '+v+'명').join('  ·  ')}</p>
 <Roster key={c.version} rows={rows.length?rows:stored} draft={!!rows.length} disabled={busy||clear} required={c.usePhone!==false} onEdit={value=>{W(value);E('');S('수정 사항을 전체 저장해 주세요.')}}/>
 {!!rows.length&&<><Changes before={stored} after={rows} title="저장 전 변경 내역"/><button className="quiet" onClick={()=>{W('');S('');E('')}}>명단 변경 취소</button></>}
 </>:tab===5?<><h2>엑셀 관리</h2> <div className="upload">
 <b>엑셀 파일 일괄 등록</b>
 <input hidden type="file" accept=".xlsx" ref={file} onChange={e=>{
  const f=e.target.files?.[0];e.target.value=''
  if(f&&(!raw||confirm("작성 중인 명단을 교체할까요?")))run(async()=>{const value=await parseExcel(f,c.usePhone!==false);W(value);T(1);S(f.name+' · '+value.split('\n').length+'명 불러오기 완료. 전체 저장을 누르면 등록됩니다.')})
 }}/>
 <div className="actions">
 <button className="primary" disabled={busy||clear} onClick={()=>file.current?.click()}>엑셀 불러오기</button>
 <button className="primary" disabled={busy} onClick={()=>run(async()=>download(await template(),'신입생_명단_양식.xlsx'))}>양식 다운로드</button>
 </div>
 <p>두 번째 시트에 가상 학생 50명의 작성 예시가 있습니다. 첫 번째 시트에서 열 제목을 찾아 최대 1,500명까지 읽습니다. 입력 내용을 확인한 뒤 전체 저장을 눌러 주세요.</p>
 </div>
 <details><summary>엑셀 명단 붙여넣기 · 열면 작성 중인 연락처가 표시됩니다</summary><label>명단 입력<textarea rows={7} disabled={clear} placeholder={'성명\t생년월일\t연락처 1\t연락처 2\t연락처 3\t학년\t반\t번호\n김하늘\t2020.03.05\t010-0000-0000\t\t\t1\t2\t3'} value={raw} onChange={e=>{W(e.target.value);S('');E('')}}/></label></details>
 <p>{c.usePhone===false?'성명, 생년월일, 반 세 열도 가능합니다. 연락처를 포함한다면 반 앞에 넣으세요.':'성명, 생년월일, 연락처 1~3, 학년, 반, 번호 순으로 복사하세요. 연락처는 한 개만 입력해도 됩니다. 기존 4열 양식도 사용할 수 있습니다.'} F열 학년과 G열 반은 숫자만 입력하세요. H열 번호를 비우면 학년과 반만 표시됩니다. 숫자의 첫 0이 사라지지 않도록 엑셀에서 텍스트 형식을 사용하세요.</p>
 <p>전체 저장을 누르면 기존 명단은 암호화해 보관하고 새 명단만 학부모 조회에 사용합니다. 보관 대상은 학생 정보와 배정 반이며, 반별 링크와 화면 설정은 유지됩니다.</p>
 {rows.length>0&&<b>입력 {rows.length}명 · {names.join(', ')}</b>}
 <button className="quiet" onClick={()=>T(1)}>학생 명단 확인</button></>:tab===7?<><h2>명단 이력 · 백업</h2>
 <Backup c={base} list={stored} disabled={busy||clear} restore={(cfg,value)=>{set({...cfg,version:c.version,counts:c.counts,open:false});W(value);T(1);S('복원 내용을 확인하고 전체 저장하세요.')}}/>
 <button className="quiet" disabled={busy||clear||(!stored.length&&!rows.length)} onClick={()=>{if(stored.length)resetRoster();else if(confirm('불러온 명단을 비울까요?')){W('');S('');E('')}}}>명단 초기화</button>
 <p>등록된 명단을 보관하고 조회를 중지합니다. 저장 전 명단은 보관되지 않습니다.</p>
 <div className="history"><h2>이전 명단 보관함 · {records.length}건</h2>
 {!records.length?<p>명단을 교체하면 여기에 이전 명단이 표시됩니다.</p>:<>
 <select aria-label="보관 시각 및 인원" disabled={busy||clear} value={selected} onChange={e=>{const id=e.target.value;resetArchive();if(id)run(async()=>{const r=await api({action:'print',archive:id});P(id);V(r.list)})}}>
 <option value="">보관 시각 및 인원 선택</option>
 {records.map(r=><option key={r.id} value={r.id}>{new Date(r.time).toLocaleString('ko-KR',{timeZone:'Asia/Seoul'})} · {r.total}명</option>)}</select>
 {selected&&<><Changes key={selected} before={previous} after={stored} title="보관본 → 현재 명단"/><div><button disabled={busy||clear} onClick={()=>{if(raw&&!confirm('작성 중인 명단을 보관본으로 바꿀까요?'))return;W(previous.map(r=>toSheet(r).join('\t')).join('\n'));resetArchive();T(1);S('복원할 명단을 불러왔습니다. 변경 내역 확인 후 전체 저장을 눌러 주세요.');window.scrollTo(0,0)}}>보관본을 새 명단으로 불러오기</button></div></>}
 </>}</div>
 <label className="check"><input type="checkbox" disabled={!!raw} checked={clear} onChange={e=>{D(e.target.checked);S('')}}/>저장할 때 현재 명단과 모든 보관본 영구 삭제</label></>:tab===3?(busy?<p>명단을 불러오는 중입니다.</p>:<Print key={c.version} c={c} rows={rows.length?rows:stored} draft={!!rows.length}/>):<>
 <h2>반별 안내 링크</h2><p>명단의 반 이름과 정확히 맞춰 주세요. 주소를 비우면 해당 반의 링크 버튼과 링크 안내가 숨겨집니다.</p>
 {c.rooms.map((r,i)=><fieldset key={i}>{(['name','url','label'] as const).map((k,j)=><label key={k}>{['반 이름','링크 주소','버튼 문구 (선택)'][j]}<input disabled={k==='name'&&Object.hasOwn(c.counts,r.name)} value={r[k]} placeholder={['1반','https://',a.link][j]} onChange={e=>update({rooms:c.rooms.map((v,l)=>i===l?{...r,[k]:e.target.value}:v)})}/></label>)}{!Object.hasOwn(c.counts,r.name)&&<button aria-label="반 삭제" onClick={()=>update({rooms:c.rooms.filter((_,l)=>l!==i)})}><Trash2 size={18}/></button>}</fieldset>)}
 <button className="quiet" onClick={()=>update({rooms:[...c.rooms,...(names.filter(n=>!c.rooms.some(r=>r.name===n)).length?names.filter(n=>!c.rooms.some(r=>r.name===n)).map(name=>({name,url:'',label:''})):[{name:'',url:'',label:''}])]})}><Plus size={16}/>반 추가</button></>}
 </section><aside>{dirty&&<b className="dirty">저장 전 변경 사항이 있습니다 {clear&&'· 명단 영구 삭제 예정'}</b>}{alert}{saved&&<p role="status">{saved}</p>}<div><label className="check"><input type="checkbox" checked={c.open} onChange={e=>update({open:e.target.checked})}/>학부모 조회 허용</label><button className="primary" disabled={busy} onClick={save}>전체 저장</button></div></aside></main>
 :<main className="center">
 {trial&&<div className="tryPanel"><b>학부모 조회 체험</b><p>가상 학생으로만 조회합니다. 저장 전 설정도 반영됩니다.</p>
 {!room&&<><div><select aria-label="체험할 반" value={choice} onChange={e=>practice(Number(e.target.value))}>{options.map((r,i)=><option key={i} value={i}>{placement(r.name)} · {example(i).name}</option>)}</select><button type="button" onClick={()=>practice(choice)}>예시 채우기</button></div>
 <button type="button" className="tryError" onClick={()=>{F({...example(choice),name:'조회예시없음'});E('')}}>불일치 예시 입력</button></>}
 </div>}
 <div className="heading"><b>{a.year}</b><h1>{room?a.result:screen==='login'?(setup?'최초 학교 설정':'관리자 로그인'):a.title}</h1><p>{room?format(a.welcome):screen==='login'?(setup?'학교 관리자만 한 번 진행합니다. 신입생 명단은 설정 후 등록하세요.':'학교 관리자 비밀번호를 입력해 주세요.'):a.intro}</p></div>
 {screen!=='login'&&(a.notice||a.admission)&&<div className="notice">{a.notice&&<p><b>학교 공지</b>{a.notice}</p>}{a.admission&&<p><b>입학식 안내</b>{a.admission}</p>}</div>}
 {room?<section className="result">{demo&&<p>미리보기</p>}<CheckCircle2 size={38}/><p>{fields.name.trim()} 학생의 배정 학급</p><strong>{placement(room.name)}</strong>{room.number&&<b className="studentNo">{room.number}번</b>}{(demo||(trial&&synthetic))&&<><p>{format(a.message)}</p><button className="primary" onClick={()=>show(!showSample)}>{a.link}<ExternalLink size={18}/></button>{showSample&&<p className="note">예시 링크입니다. 실제 조회에서는 설정한 반별 주소가 새 창에서 열립니다.</p>}</>}{trial&&!synthetic&&!room.url&&<p className="note">이 반은 링크가 없어 실제 결과에 버튼이 표시되지 않습니다.</p>}
 {trial&&room.url&&!/^https:\/\//i.test(room.url)&&<p role="alert">https://로 시작하는 링크를 입력해 주세요.</p>}
 {room.url&&(!trial||/^https:\/\//i.test(room.url))&&<><p>{format(a.message)}</p><a className="primary" href={room.url} target="_blank" rel="noopener noreferrer">{format(room.label||a.link)}<ExternalLink size={19}/></a></>}<button className="again" onClick={()=>resultImage(c,fields.name,placement(room.name,room.number))}>결과 이미지 저장 ↓</button><button className="again" onClick={()=>{R(null);F({...fields,name:'',birth:''});E('')}}>형제·자매 조회</button><button className="again" onClick={trial?()=>practice(choice):home}><ArrowLeft size={16}/>{a.back}</button></section>
 :screen==='login'?<><form onSubmit={e=>{e.preventDefault();login(e.currentTarget)}}>
 {setup&&<label>학교명<div className="field"><input name="school" required maxLength={80} placeholder="학교 이름"/></div></label>}
 <label>{setup?'초기 설치 인증 코드':'관리자 비밀번호'}<div className="field"><LockKeyhole/><input type="password" autoComplete="current-password" required value={key} onChange={e=>K(e.target.value)}/></div></label>
 {setup&&<><p>명단 암호화 키는 자동으로 생성됩니다. 설치 인증 코드(ADMIN_PASSWORD)는 변경하지 말고 보관하세요. 로그인 비밀번호는 별도로 정하세요.</p>
 <label>새 관리자 비밀번호<div className="field"><input type="password" required name="newKey" autoComplete="new-password" minLength={12} maxLength={128} placeholder="설치 코드와 다른 12자 이상"/></div></label>
 <label>새 비밀번호 확인<div className="field"><input type="password" required name="confirm" autoComplete="new-password" minLength={12} maxLength={128}/></div></label></>}
 {alert}<button disabled={busy||!ready} className="primary">{setup?'설정 완료 및 로그인':'관리자 로그인'}</button></form>
 {!setup&&ready&&<details className="recovery"><summary>명단 삭제 및 키 재생성</summary>
 <form onSubmit={e=>{e.preventDefault();rotate(e.currentTarget)}}>
 <p>현재 학생 명단, 모든 보관본과 조회 기록을 영구 삭제하고 새 암호화 키를 자동 생성합니다. 기존 키 없이 진행할 수 있습니다.</p>
 <p>학교 설정, 반별 링크와 로그인 비밀번호는 유지됩니다. 복원이 필요하면 먼저 기존 키를 복구하거나 별도 백업을 확인하세요.</p>
 <label>현재 관리자 비밀번호<div className="field"><input name="password" required type="password" autoComplete="current-password"/></div></label>
 <label>확인 문구 · 명단 영구 삭제<div className="field"><input name="confirmation" required autoComplete="off" placeholder="명단 영구 삭제"/></div></label>
 {alert}<button disabled={busy} className="primary">삭제 대상 확인</button>
 </form></details>}</>:
 <form autoComplete="off" onSubmit={e=>{e.preventDefault()
 if(!fields.name.trim()){E('학생 성명을 입력하세요.');return}
 if(!normalize(fields.name,fields.birth,'',true)){E('생년월일을 6자리 또는 8자리로 확인하세요.');return}
 if(c.usePhone!==false&&!normalize(fields.name,fields.birth,fields.phone)){E('연락처의 지역번호와 자릿수를 확인하세요.');return}
 if(trial){
  const id=lookupId(fields.name,fields.birth,fields.phone,c.usePhone)
  const eg=example(choice)
  if(!id){E('입력한 조회 정보를 확인해 주세요.');return}
  if(id!==lookupId(eg.name,eg.birth,eg.phone,c.usePhone)){E(a.fail||defaults.fail);return}
  E('');R({...options[choice],number:synthetic&&choice!==2?String(choice+1):undefined});window.scrollTo(0,0);return
 }
 run(async()=>{
 if(!normalize(fields.name,fields.birth,fields.phone,c.usePhone===false))throw Error('입력한 조회 정보를 확인해 주세요.')
 const v=await api({action:'lookup',fields});set({...c,copy:{...defaults,...v.copy}});F({...fields,birth:''});R(v.room);window.scrollTo(0,0)
 })}}>
 {!trial&&c.period&&<div className="periodNotice"><b>{phase(c.period,Date.now()+clock)} · 한국 시간</b><div>{c.period.start} ~ {c.period.end} (종료일 포함)</div>{phase(c.period,Date.now()+clock)==='조회 예정'&&<Countdown start={c.period.start} offset={clock}/>}</div>}
 {(['name','birth','phone'] as const).filter(k=>k!=='phone'||c.usePhone!==false).map((k,i)=>{const Icon=[UserRound,CalendarDays,Phone][i];return <label key={k}>{['학생 성명','생년월일','학부모 연락처'][i]}{i===1&&<small>6자리 또는 8자리</small>}<div className="field"><Icon/><input disabled={demo||(!trial&&!c.open)} required maxLength={i?20:60} inputMode={i?'tel':'text'} placeholder={['학생 이름을 입력해 주세요','예) 200305 또는 2020.03.05','010-0000-0000'][i]} onBlur={e=>{if(i&&!demo){const formatted=pretty(e.target.value,i===1);F(old=>({...old,[k]:formatted}))}}} value={demo?['김하늘','2020.03.05','010-0000-0000'][i]:fields[k]} onChange={e=>{F({...fields,[k]:e.target.value});E('')}}/></div></label>})}
  {alert}{demo?<button type="button" className="primary" onClick={sample}>배정 결과 미리보기<ArrowRight size={21}/></button>:<button className="primary" disabled={busy||(!trial&&(!ready||!c.open))}>{!trial&&ready&&!c.open?'현재 조회 기간이 아닙니다':a.button}{(trial||!ready||c.open)&&<ArrowRight size={21}/>}</button>}
 {(note||demo)&&<div className="note"><Info size={16}/>{demo?"설정 전입니다. 가상 학생으로 결과를 미리 볼 수 있어요.":note}</div>}</form>}
 </main>}
 </div>
}
