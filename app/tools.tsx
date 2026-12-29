import {useEffect,useState} from 'react'
import {type Config,phase,placement,normalize,contacts,defaults,toSheet} from './common'
import {download,check} from './excel'
import QRCode from 'qrcode'

export function Stats({list,times,c,detail,refresh}:{list:string[][],times:number[],c:Config,detail:boolean,refresh:()=>void}){
 const [filter,set]=useState('전체'),[query,Q]=useState('')
 const done=times.filter(Boolean).length
 const groups=Object.keys(c.counts).sort((a,b)=>a.localeCompare(b,'ko',{numeric:true}))
 const url=location.origin+'/'
 const [qr,show]=useState('')
 useEffect(()=>{QRCode.toDataURL(url,{width:600,margin:4}).then(show)},[])
 return <><div className="bar"><h2>{detail?'학생별 조회 현황':'운영 대시보드'}</h2><button className="quiet" onClick={refresh}>새로고침</button></div>
 <p>저장된 명단 기준 · {c.open?phase(c.period):'조회 중지'} {c.period&&c.period.start+' ~ '+c.period.end}</p>
 <div className="metrics">{['등록 학생','조회 완료','미조회','조회율'].map((s,i)=><div key={s}>{s}<strong>{[list.length,done,list.length-done,list.length?Math.round(done/list.length*100):0][i]}{i===3?'%':'명'}</strong></div>)}</div>
 <p>v2.0 이후 성공한 첫 조회를 학생별로 집계합니다. 명단을 다시 저장하거나 연락처 확인 방식을 바꾸면 집계가 새로 시작됩니다.</p>
 {detail?<><div className="rosterIndex">{['전체','미조회','조회 완료'].map(f=><button key={f} className="quiet" aria-pressed={filter===f} onClick={()=>set(f)}>{f}</button>)}</div>
 <input placeholder="이름 또는 반 검색" value={query} onChange={e=>Q(e.target.value)}/>
 <div className="rosterScroll"><table><thead><tr><th>성명</th><th>학급</th><th>첫 조회 · 한국 시간</th></tr></thead><tbody>{list.map((r,i)=>{const room=placement(r[3],r[6]);return (filter==='전체'||!!times[i]===(filter==='조회 완료'))&&(r[0]+room).includes(query.trim())&&<tr key={i}><td>{r[0]}</td><td>{room}</td><td>{times[i]?new Date(times[i]).toLocaleString('ko-KR',{timeZone:'Asia/Seoul'}):'미조회'}</td></tr>})}</tbody></table></div></>:<>
 <h2>공개 전 점검</h2><p>{audit(list,c).join(' · ')||'학생 정보와 반별 링크가 모두 입력되었습니다.'}</p>
 <div className="dash"><div><h2>반별 조회 인원</h2>{groups.map(g=>{const n=list.filter((r,i)=>r[3]===g&&times[i]).length;return <div key={g} className="bar"><b>{placement(g)}</b><progress max={c.counts[g]} value={n}/>{n} / {c.counts[g]}명</div>})}</div>
 <div>{qr&&<a download="반배정-조회-QR.png" href={qr}><img width="146" src={qr} alt="학부모 조회 QR 코드"/>QR 저장 ↓</a>}<small>{url}</small></div></div></>}
 </>
}
export function audit(list:string[][],c:Config){
 if(!list.length)return ['등록된 학생이 없습니다.']
 const missing=[...new Set(list.map(r=>r[3]))].filter(n=>n&&!c.rooms.some(x=>x.name.trim()===n&&x.url.trim()))
 const counts=new Map<string,number>()
 for(const r of list){const id=normalize(r[0],r[1],'',true);counts.set(id,(counts.get(id)||0)+1)}
 return ['미배정','연락처 없음','성명·생년월일 중복'].map((v,i)=>{const n=list.filter(r=>[!r[3],!contacts(r).length,(counts.get(normalize(r[0],r[1],'',true))||0)>1][i]).length;return n?v+' '+n+'명':''}).filter(Boolean).concat(missing.length?['링크 미등록 '+missing.map(n=>placement(n)).join(', ')]:[])
}
const enc=new TextEncoder()
async function key(pass:string,salt:Uint8Array<ArrayBuffer>){
 const material=await crypto.subtle.importKey('raw',enc.encode(pass),'PBKDF2',false,['deriveKey'])
 return crypto.subtle.deriveKey({name:'PBKDF2',hash:'SHA-256',iterations:600000,salt},material,{name:'AES-GCM',length:256},false,['encrypt','decrypt'])
}
export function Backup({c,list,restore,disabled}:{c:Config,list:string[][],restore:(c:Config,s:string)=>void,disabled:boolean}){
 const [pass,P]=useState(''),[msg,M]=useState(''),[busy,B]=useState(false)
 async function work(file?:File){
  B(true);M('')
  try{
   if(pass.length<12)throw Error('백업 전용 암호를 12자 이상 입력하세요.')
   if(file){
    if(file.size>8000000)throw Error('백업 파일 크기를 확인하세요.')
    const bytes=new Uint8Array(await file.arrayBuffer())
    const data=await crypto.subtle.decrypt({name:'AES-GCM',iv:bytes.slice(16,28)},await key(pass,bytes.slice(0,16)),bytes.slice(28))
    const x=JSON.parse(new TextDecoder().decode(data))
    if(x.format!=='first-class-v2'||!x.list.length||!Array.isArray(x.c.rooms)||Object.keys(defaults).some(k=>typeof x.c.copy[k]!=='string'))throw Error()
    check(x.list,x.c.usePhone!==false)
    if(confirm(x.list.length+'명과 설정을 불러올까요? 저장 전 변경은 사라지고 조회 허용은 꺼집니다.'))restore(x.c,x.list.map((r:string[])=>toSheet(r).join('\t')).join('\n'))
   }else{
    if(!list.length)throw Error('저장된 명단이 없습니다.')
    const salt=crypto.getRandomValues(new Uint8Array(16)),iv=crypto.getRandomValues(new Uint8Array(12))
    const data=await crypto.subtle.encrypt({name:'AES-GCM',iv},await key(pass,salt),enc.encode(JSON.stringify({format:'first-class-v2',c,list})))
    download(new Blob([salt,iv,data]),'반배정-'+new Date().toISOString().slice(0,10)+'.fc2');M('암호화한 백업 파일을 만들었습니다.')
   }
   P('')
  }catch(e){M(file?'백업 파일과 암호를 확인하세요.':(e as Error).message)}finally{B(false)}
 }
 return <div className="upload"><h2>암호화 백업 · 복원</h2><p>저장된 학생 명단과 설정, 반별 링크를 백업합니다. 조회 기록, 관리자 비밀번호, 보관본은 제외됩니다. 백업 암호 분실 시 복구할 수 없습니다.</p>
 <input aria-label="백업 암호" type="password" autoComplete="new-password" placeholder="백업 전용 암호 12자 이상" value={pass} onChange={e=>P(e.target.value)}/>
 <button className="quiet" disabled={busy||disabled} onClick={()=>work()}>백업 다운로드</button>
 <label>백업 복원<input type="file" disabled={busy||disabled} accept=".fc2" onChange={e=>{const f=e.target.files?.[0];e.target.value='';if(f)work(f)}}/></label>{msg&&<p role="status">{msg}</p>}</div>
}
export function resultImage(c:Config,name:string,assignment:string){
 const el=document.createElement('canvas');el.width=1080;el.height=900
 const ctx=el.getContext('2d')!;ctx.fillStyle='#e2f7f3';ctx.fillRect(0,0,1080,900);ctx.fillStyle='white';ctx.fillRect(48,48,984,804);ctx.textAlign='center'
 ;[c.copy.school,c.copy.year+' '+c.copy.result,name+' 학생',assignment].forEach((v,i)=>{ctx.font='bold '+[42,52,48,88][i]+'px sans-serif';ctx.fillStyle=i===3?'#007569':'#172c40';ctx.fillText(v,540,[200,325,520,680][i],900)})
 el.toBlob(b=>{if(b)download(b,'반배정결과.png')})
}
export function pretty(value:string,birth:boolean){
 const n=value.replace(/\D/g,'')
 if(birth)return normalize('학생',value,'',true)?JSON.parse(normalize('학생',value,'',true))[1].replace(/(....)(..)(..)/,'$1-$2-$3'):value
 return n.replace(/^(02|0\d{2})(\d{3,4})(\d{4})$/,'$1-$2-$3')
}
export function Countdown({start,offset}:{start:string,offset:number}){
 const [now,N]=useState(Date.now())
 useEffect(()=>{const t=setInterval(()=>N(Date.now()),1000);return()=>clearInterval(t)},[])
 const s=Math.max(0,Math.ceil((Date.parse(start+'T00:00:00+09:00')-now-offset)/1000))
 return <b>시작까지 {Math.floor(s/86400)}일 {Math.floor(s/3600)%24}시간 {Math.floor(s/60)%60}분 {s%60}초</b>
}
