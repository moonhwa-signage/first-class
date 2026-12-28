'use client'
import {useState} from 'react'
import {download,check} from './excel'
import {normalize,type Config} from './common'
import {FileDown,ImageDown} from 'lucide-react'
const labels=['번호','성명','생년월일','학부모 연락처','배정 반']
const weights=[.55,1.1,1.35,1.6,1.15]
type Page={title:string,rows:string[][]}
export function pages(rows:string[][],room:string,split:boolean,columns:number[],mask:boolean){
 const grouped=new Map<string,string[][]>()
 for(const row of rows){
  if(room&&row[3]!==room)continue
  const key=split?row[3]:''
  if(!grouped.has(key))grouped.set(key,[])
  grouped.get(key)!.push(row)
 }
 const result:Page[]=[]
 for(const title of [...grouped.keys()].sort((a,b)=>a.localeCompare(b,'ko',{numeric:true}))){
  const lines=grouped.get(title)!.map((row,i)=>{
   const line=[String(i+1),...row]
   const [,birth,phone]=JSON.parse(normalize(row[0],row[1],row[2],true))
   line[2]=birth.slice(0,4)+'-'+birth.slice(4,6)+'-'+birth.slice(6)
   if(phone.length===11)line[3]=phone.slice(0,3)+'-'+phone.slice(3,7)+'-'+phone.slice(7)
   if(mask&&phone)line[3]='***-****-'+row[2].replace(/\D/g,'').slice(-4)
   return columns.map(k=>line[k])
  })
  for(let i=0;i<lines.length;i+=30)result.push({title,rows:lines.slice(i,i+30)})
 }
 return result
}
async function render(page:Page,cols:number[],c:Config,index:number,total:number){
 const canvas=document.createElement('canvas')
 canvas.width=1654;canvas.height=2339
 const ctx=canvas.getContext('2d')!
 ctx.fillStyle='white';ctx.fillRect(0,0,1654,2339)
 function text(str:string,x:number,y:number,width:number,size:number,bold=false,color='#193648'){
  ctx.font=(bold?'700 ':'400 ')+size+'px "Malgun Gothic","Apple SD Gothic Neo","Noto Sans CJK KR",sans-serif'
  ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle=color
  ctx.fillText(str,x,y,width)
 }
 text(c.copy.school+'   ·   '+c.copy.year,827,104,1420,32,true,'#08796e')
 text('신입생 반 배정 명단'+(page.title?'  ·  '+page.title:''),827,191,1420,53,true)
 const sum=cols.reduce((s,k)=>s+weights[k],0)
 ;[cols.map(k=>labels[k]),...page.rows].forEach((line,i)=>{
  const y=286+i*60
  ctx.fillStyle=!i?'#116e67':i%2?'#ffffff':'#f2f8f8';ctx.fillRect(100,y,1454,60)
  let x=100
  line.forEach((val,j)=>{
   const w=1454*weights[cols[j]]/sum
   ctx.strokeStyle='#c0d4d5';ctx.strokeRect(x,y,w,60)
   text(val,x+w/2,y+30,w-22,29,!i,i?'#18384a':'white')
   x+=w
  })
 })
 text((index+1)+' / '+total,827,2245,1400,26,false,'#607680')
 const blob=await new Promise<Blob>((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(Error('페이지 생성 실패')),'image/jpeg',.94))
 canvas.width=canvas.height=1
 return new Uint8Array(await blob.arrayBuffer())
}
export async function createFile(pdf:boolean,list:Page[],columns:number[],c:Config,status:(msg:string)=>void){
   const filename='신입생_반배정명단'
   const doc=pdf?await (await import('pdf-lib')).PDFDocument.create():null
   const jpg:Record<string,Uint8Array>={}
   await document.fonts.ready
   for(const [i,page] of list.entries()){
    status((i+1)+' / '+list.length+'쪽 생성 중')
    const bytes=await render(page,columns,c,i,list.length)
    if(doc){
     const img=await doc.embedJpg(bytes)
     doc.addPage([595.28,841.89]).drawImage(img,{x:0,y:0,width:595.28,height:841.89})
    }else jpg[filename+'_'+String(i+1).padStart(3,'0')+'.jpg']=bytes
   }
   if(doc)return {bytes:await doc.save(),name:filename+'.pdf'}
   else if(list.length===1)return {bytes:Object.values(jpg)[0],name:filename+'.jpg'}
   else return {bytes:(await import('fflate')).zipSync(jpg,{level:0}),name:filename+'.zip'}
}
export default function Print({c,rows,draft}:{c:Config,rows:string[][],draft:boolean}){
 const [room,select]=useState(''),[split,divide]=useState(true),[columns,set]=useState([0,1,4]),[mask,hide]=useState(true),[index,flip]=useState(0),[progress,status]=useState(''),[err,error]=useState('')
 const rooms=[...new Set(rows.map(row=>row[3]))].sort((a,b)=>a.localeCompare(b,'ko',{numeric:true}))
 if(!rows.length)return <><h2>반 배정 명단 출력</h2><p>{Object.keys(c.counts).length?'이전 버전에서 등록한 명단은 원본 엑셀을 한 번 다시 등록해 주세요.':'학생 명단 탭에서 엑셀 파일을 불러오거나 명단을 붙여넣어 주세요.'}</p></>
 try{check(rows)}catch(e){return <p role="alert">{(e as Error).message}</p>}
 const list=pages(rows,room,split&&columns.includes(4),columns,mask)
 const current=list[Math.min(index,list.length-1)]
 async function save(pdf:boolean){
  status('준비 중');error('')
  try{
   const {bytes,name}=await createFile(pdf,list,columns,c,status)
   download(bytes,name)
  }catch{error('파일을 만들 수 없습니다. 한 반씩 선택해 다시 시도해 주세요.')}
  finally{status('')}
 }
 return <div className="print"><h2>반 배정 명단 출력</h2>
 <p>{draft?'저장 전 입력 명단':'저장된 명단'} · {rows.length}명</p>
 <label>출력 대상<select value={room} onChange={e=>{select(e.target.value);flip(0)}}><option value="">전체 학급</option>{rooms.map(r=><option key={r}>{r}</option>)}</select></label>
 <b>출력 항목</b><div className="options">{labels.map((name,k)=><label key={name} className="check"><input type="checkbox" checked={columns.includes(k)} onChange={e=>{set(e.target.checked?[...columns,k].sort():columns.filter(v=>v!==k));flip(0)}}/>{name}</label>)}</div>
 {columns.includes(3)&&<label className="check"><input type="checkbox" checked={mask} onChange={e=>hide(e.target.checked)}/>연락처 끝 4자리만 표시</label>}
 {columns.includes(4)&&!room&&<label className="check"><input type="checkbox" checked={split} onChange={e=>{divide(e.target.checked);flip(0)}}/>반마다 새 페이지에서 시작</label>}
 {columns.length===0?<p role="alert">한 항목 이상 선택하세요.</p>:current&&<>
 <div className="actions"><button className="primary" disabled={!!progress} onClick={()=>save(true)}><FileDown size={19}/>PDF 저장</button><button className="primary" disabled={!!progress} onClick={()=>save(false)}><ImageDown size={19}/>JPG 저장</button></div>
 <p>{progress||('A4 세로 · '+list.length+'쪽'+(list.length>1?' · JPG는 압축 파일로 저장됩니다.':''))}</p>
 {err&&<p role="alert">{err}</p>}
 <div className="pager"><button disabled={!index} onClick={()=>flip(index-1)}>이전</button><b>미리보기 {index+1} / {list.length}</b><button disabled={index>=list.length-1} onClick={()=>flip(index+1)}>다음</button></div>
 <div className="paper"><small>{c.copy.school} · {c.copy.year}</small><h3>신입생 반 배정 명단 {current.title}</h3>
 <table><thead><tr>{columns.map(k=><th key={k}>{labels[k]}</th>)}</tr></thead>
 <tbody>{current.rows.map((line,i)=><tr key={i}>{line.map((v,j)=><td key={j}>{v}</td>)}</tr>)}</tbody></table></div></>}
 </div>
}
