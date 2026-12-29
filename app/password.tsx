import {useRef,useState} from 'react'
import {Eye,EyeOff,LockKeyhole} from 'lucide-react'

export default function Password({disabled,change}:{disabled:boolean,change:(current:string,next:string)=>Promise<void>}){
 const dialog=useRef<HTMLDialogElement>(null)
 const [values,set]=useState(['','',''])
 const [shown,toggle]=useState([false,false,false])
 const [error,report]=useState('')
 const [pending,wait]=useState(false)
 async function submit(){
  if(pending)return
  const [current,next,confirm]=values
  if(next.trim().length<12)return report('새 비밀번호는 12자 이상 입력하세요.')
  if(next===current)return report('현재 비밀번호와 다른 비밀번호를 입력하세요.')
  if(next!==confirm)return report('새 비밀번호가 서로 다릅니다.')
  wait(true)
  try{await change(current,next)}catch(e){report((e as Error).message)}finally{wait(false)}
 }
 return <>
 <button className="quiet" disabled={disabled} onClick={()=>dialog.current?.showModal()}><LockKeyhole size={16}/>비밀번호 변경</button>
 <dialog className="password" ref={dialog} aria-labelledby="pwTitle" onCancel={e=>{if(pending)e.preventDefault()}} onClose={()=>{set(['','','']);toggle([false,false,false]);report('')}}>
 <form onSubmit={e=>{e.preventDefault();void submit()}}>
 <h2 id="pwTitle">관리자 비밀번호 변경</h2>
 <p>새 비밀번호는 12~128자로 입력하세요. 변경하면 로그아웃되며 저장하지 않은 작업은 사라집니다.</p>
 {['현재 비밀번호','새 비밀번호','새 비밀번호 확인'].map((label,i)=><div key={i}>
 <label htmlFor={'pw'+i}>{label}</label>
 <div className="field"><input id={'pw'+i} type={shown[i]?'text':'password'} autoComplete={i?'new-password':'current-password'} required disabled={pending} maxLength={i?128:512} value={values[i]} onChange={e=>{set(values.map((x,j)=>i===j?e.target.value:x));report('')}}/>
 <button type="button" aria-label={label+(shown[i]?' 숨기기':' 보기')} onClick={()=>toggle(shown.map((v,j)=>i===j?!v:v))}>{shown[i]?<EyeOff/>:<Eye/>}</button></div></div>)}
 {error&&<p role="alert">{error}</p>}
 <button disabled={pending} className="primary">{pending?'변경 중…':'변경하고 로그아웃'}</button>
 <button type="button" className="again" disabled={pending} onClick={()=>dialog.current?.close()}>취소</button>
 </form></dialog></>
}
