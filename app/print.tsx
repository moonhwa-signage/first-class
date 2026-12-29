'use client'
import {useRef,useState} from 'react'
import {download,check} from './excel'
import {normalize,type Config} from './common'
import {GripVertical,ArrowUpDown,ArrowUp,ArrowDown,FileDown,ImageDown,Printer,FileSpreadsheet} from 'lucide-react'
const labels=['순번','학년','반','번호','성명','생년월일','연락처 1','연락처 2','연락처 3']
const weights=[.62,.65,.7,.62,1.1,1.35,1.6,1.6,1.6]
function contact(value:string,mask:boolean){
 const phone=(value||'').replace(/[^0-9]/g,'')
 if(mask&&phone)return '***-****-'+phone.slice(-4)
 return phone.length===11?phone.slice(0,3)+'-'+phone.slice(3,7)+'-'+phone.slice(7):phone
}
type Sort={key:number,desc:boolean}
const collator=new Intl.Collator('ko',{numeric:true})
export function reorder(columns:number[],from:number,to:number){
 const next=columns.slice()
 const i=next.indexOf(from),j=next.indexOf(to)
 if(i<0||j<0)return next
 next.splice(i,1)
 next.splice(j,0,from)
 return next
}
function Headers({columns,sort,onSort,onMove}:{columns:number[],sort:Sort|null,onSort:(k:number)=>void,onMove:(a:number,b:number)=>void}){
 const drag=useRef<{id:number,x:number,from:number,to:number,moved:boolean}|null>(null)
 const [target,mark]=useState<number|null>(null)
 const suppress=useRef(false)
 function cancel(){drag.current=null;mark(null)}
 return <thead><tr>{columns.map((k,i)=><th key={k} scope="col" data-column={k}
  className={target===k?'landing':''}
  aria-sort={sort?.key===k?(sort.desc?'descending':'ascending'):'none'}>
  <button type="button" title="클릭하여 정렬 · 끌어서 이동 · Alt + 좌우 화살표로 이동"
   onPointerDown={e=>{
    if(!e.isPrimary||e.button!==0)return
    suppress.current=false
    e.currentTarget.setPointerCapture(e.pointerId)
    drag.current={id:e.pointerId,x:e.clientX,from:k,to:k,moved:false}
   }}
   onPointerMove={e=>{
    const d=drag.current
    if(!d||d.id!==e.pointerId||(!d.moved&&Math.abs(e.clientX-d.x)<6))return
    d.moved=true
    const wrap=e.currentTarget.closest('.paper')!
    const box=wrap.getBoundingClientRect()
    if(e.clientX<box.left+26)wrap.scrollLeft-=18
    if(e.clientX>box.right-26)wrap.scrollLeft+=18
    const cells=Array.from(wrap.querySelectorAll<HTMLElement>('th[data-column]'))
    const dest=cells.find(cell=>e.clientX<cell.getBoundingClientRect().right)||cells[cells.length-1]
    d.to=Number(dest.dataset.column);mark(d.to)
   }}
   onPointerUp={e=>{
    const d=drag.current
    if(!d||d.id!==e.pointerId)return
    suppress.current=d.moved
    if(d.moved&&d.from!==d.to)onMove(d.from,d.to)
    cancel()
   }}
   onPointerCancel={cancel}
   onLostPointerCapture={cancel}
   onClick={e=>{if(!suppress.current||e.detail===0)onSort(k);suppress.current=false}}
   onKeyDown={e=>{
    if(!e.altKey||!['ArrowLeft','ArrowRight'].includes(e.key))return
    e.preventDefault()
    const neighbor=columns[i+(e.key==='ArrowLeft'?-1:1)]
    if(neighbor!==undefined)onMove(k,neighbor)
   }}>
   <GripVertical size={14}/>{labels[k]}{sort?.key===k?(sort.desc?<ArrowDown size={15}/>:<ArrowUp size={15}/>):<ArrowUpDown size={13}/>}
  </button>
 </th>)}</tr></thead>
}

type Page={title:string,rows:string[][]}
export function pages(rows:string[][],room:string,split:boolean,columns:number[],mask:boolean,sort:Sort|null=null){
 const grouped=new Map<string,string[][]>()
 for(const row of rows){
  if(room&&row[3]!==room)continue
  const key=split?row[3]:''
  if(!grouped.has(key))grouped.set(key,[])
  grouped.get(key)!.push(row)
 }
 const result:Page[]=[]
 for(const title of [...grouped.keys()].sort((a,b)=>a.localeCompare(b,'ko',{numeric:true}))){
  const data=grouped.get(title)!.map((row,i)=>{
   const parts=row[3].trim().match(/^(?:(\d+)학년\s*)?(.+?)반$/)
   const [,birth]=JSON.parse(normalize(row[0],row[1],row[2],true))
   const line=[String(i+1),parts?.[1]||'',parts?.[2]||row[3],row[6]||'',row[0],
    birth.slice(0,4)+'-'+birth.slice(4,6)+'-'+birth.slice(6),
    ...[2,4,5].map(k=>contact(row[k],mask))]
   return line
  })
  if(sort)data.sort((a,b)=>{
   const x=a[sort.key],y=b[sort.key]
   if(!x||!y)return Number(!x)-Number(!y)
   return collator.compare(x,y)*(sort.desc?-1:1)
  })
  const lines=data.map((line,i)=>columns.map(k=>k===0&&sort?.key!==0?String(i+1):line[k]))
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
   const safe=(s:string)=>s.replace(/[\\/:*?"<>|]/g,'_').slice(0,60)
   const filename='신입생_반배정명단_'+(list[0].title?safe(list.at(-1)?.title===list[0].title?list[0].title:'반별'):'전체')
   const doc=pdf?await (await import('pdf-lib')).PDFDocument.create():null
   const jpg:Record<string,Uint8Array>={}
   await document.fonts.ready
   for(const [i,page] of list.entries()){
    status((i+1)+' / '+list.length+'쪽 생성 중')
    const bytes=await render(page,columns,c,i,list.length)
    if(doc){
     const img=await doc.embedJpg(bytes)
     doc.addPage([595.28,841.89]).drawImage(img,{x:0,y:0,width:595.28,height:841.89})
    }else jpg[filename+(page.title&&list[0].title!==list.at(-1)?.title?'_'+safe(page.title):'')+'_'+String(i+1).padStart(3,'0')+'.jpg']=bytes
   }
   if(doc)return {bytes:await doc.save(),name:filename+'.pdf'}
   else if(list.length===1)return {bytes:Object.values(jpg)[0],name:filename+'.jpg'}
   else return {bytes:(await import('fflate')).zipSync(jpg,{level:0}),name:filename+'.zip'}
}
export async function exportWorkbook(list:Page[],columns:number[],c:Config){
 const mod=await import('exceljs')
 const wb=new (mod.default||mod).Workbook()
 const groups=new Map<string,string[][]>()
 for(const page of list){
  const key=page.title||'전체 명단'
  if(!groups.has(key))groups.set(key,[])
  groups.get(key)!.push(...page.rows)
 }
 const used=new Set<string>()
 for(const [title,rows] of groups){
  const base=title.replace(/[\\/?*:\[\]']/g,'_').trim().slice(0,28)||'명단'
  let name=base,n=1
  while(used.has(name.toLowerCase())||name.toLowerCase()==='history')name=base.slice(0,25)+'_'+(++n)
  used.add(name.toLowerCase())
  const sheet=wb.addWorksheet(name,{views:[{state:'frozen',ySplit:1}],pageSetup:{paperSize:9,orientation:columns.length>6?'landscape':'portrait',fitToPage:true,fitToWidth:1,fitToHeight:0}})
  sheet.columns=columns.map(k=>({header:labels[k],width:[10,10,12,10,20,19,23,23,23][k],style:{alignment:{horizontal:'center',vertical:'middle'},numFmt:k>=4?'@':'0'}}))
  sheet.getRow(1).height=29
  sheet.getRow(1).eachCell(cell=>{
   cell.font={bold:true,color:{argb:'FFFFFFFF'},size:12}
   cell.fill={type:'pattern',pattern:'solid',fgColor:{argb:'FF116E67'}}
  })
  rows.forEach((values,i)=>{
   const row=sheet.addRow(values.map((v,j)=>!v?null:columns[j]<4&&/^[0-9]+$/.test(v)?Number(v):v))
   row.height=22
   if(i%2)row.eachCell({includeEmpty:true},cell=>{cell.fill={type:'pattern',pattern:'solid',fgColor:{argb:'FFEDF7F6'}}})
  })
  sheet.autoFilter={from:{row:1,column:1},to:{row:rows.length+1,column:columns.length}}
  sheet.pageSetup.printTitlesRow='1:1'
  sheet.headerFooter.oddHeader='&C'+[c.copy.school,c.copy.year,title].join(' · ').slice(0,100).replaceAll('&','&&')
  sheet.headerFooter.oddFooter='&C&P / &N'
 }
 return new Uint8Array(await wb.xlsx.writeBuffer())
}

export default function Print({c,rows,draft}:{c:Config,rows:string[][],draft:boolean}){
 const [room,select]=useState(''),[split,divide]=useState(false),[columns,set]=useState([1,2,3,4]),[separate,pack]=useState(false),[mask,hide]=useState(true),[index,flip]=useState(0),[progress,status]=useState(''),[err,error]=useState('')
 const [sort,order]=useState<Sort|null>(null)
 const rooms=[...new Set(rows.map(row=>row[3]))].sort((a,b)=>a.localeCompare(b,'ko',{numeric:true}))
 if(!rows.length)return <><h2>반 배정 명단 출력</h2><p>{Object.keys(c.counts).length?'이전 버전에서 등록한 명단은 원본 엑셀을 한 번 다시 등록해 주세요.':'학생 명단 탭에서 엑셀 파일을 불러오거나 명단을 붙여넣어 주세요.'}</p></>
 try{check(rows)}catch(e){return <p role="alert">{(e as Error).message}</p>}
 const list=pages(rows,split?room:'',split,columns,mask,sort)
 const bundled=split&&!room&&rooms.length>1&&separate
 const current=list[Math.min(index,list.length-1)]
 async function excel(){
  status('엑셀 파일 생성 중');error('')
  try{
   download(await exportWorkbook(list,columns,c),'신입생_반배정명단_'+(split?(room?'선택반':'반별'):'전체')+'.xlsx')
  }catch{error('엑셀 파일을 만들지 못했습니다. 반 이름과 출력 항목을 확인하세요.')}
  finally{status('')}
 }
 async function save(pdf:boolean){
  status('준비 중');error('')
  try{
   if(pdf&&bundled){
    const files:Record<string,Uint8Array>={}
    for(const [i,r] of rooms.entries()){
     const item=await createFile(true,list.filter(p=>p.title===r),columns,c,()=>status((i+1)+' / '+rooms.length+'개 반 생성 중'))
     files[String(i+1).padStart(3,'0')+'_'+item.name]=item.bytes
    }
    download((await import('fflate')).zipSync(files,{level:0}),'신입생_반별_PDF.zip')
    return
   }
   const {bytes,name}=await createFile(pdf,list,columns,c,status)
   download(bytes,name)
  }catch{error('파일을 만들 수 없습니다. 한 반씩 선택해 다시 시도해 주세요.')}
  finally{status('')}
 }
 return <div className="print"><h2>반 배정 명단 출력</h2>
 <p>{draft?'저장 전 입력 명단':'저장된 명단'} · {rows.length}명</p>
 <div className="printModes">{['전체 명단 출력','반별 출력'].map((label,i)=><button key={label} aria-pressed={split===!!i} onClick={()=>{divide(!!i);select('');flip(0)}}>{label}</button>)}</div>
 {split?<><label>출력 대상<select value={room} onChange={e=>{select(e.target.value);flip(0)}}><option value="">모든 반 · 반마다 새 페이지</option>{rooms.map(r=><option key={r}>{r}</option>)}</select></label>
 {!room&&rooms.length>1&&<label className="check"><input type="checkbox" checked={separate} onChange={e=>pack(e.target.checked)}/>반마다 PDF 파일을 따로 저장 (ZIP)</label>}</>:<p>반 구분 없이 전체 학생을 이어서 출력합니다.</p>}
 <p>순번은 {split?'반마다':'전체 명단에서'} 1부터 매깁니다. 번호는 엑셀 H열 값이며 미입력 시 빈칸으로 둡니다.</p>
 <b>출력 항목</b><div className="options">{labels.map((name,k)=><label key={name} className="check"><input type="checkbox" checked={columns.includes(k)} onChange={e=>{if(!e.target.checked&&sort?.key===k)order(null);set(e.target.checked?[...columns,k]:columns.filter(v=>v!==k));flip(0)}}/>{name}</label>)}</div>
 {columns.some(k=>k>=6)&&<label className="check"><input type="checkbox" checked={mask} onChange={e=>hide(e.target.checked)}/>연락처 끝 4자리만 표시</label>}
 {columns.length===0?<p role="alert">한 항목 이상 선택하세요.</p>:current&&<>
 <div className="actions"><button className="primary" disabled={!!progress} onClick={excel}><FileSpreadsheet size={19}/>엑셀 저장</button><button className="primary" disabled={!!progress} onClick={()=>save(true)}><FileDown size={19}/>{bundled?'PDF 묶음 저장':'PDF 저장'}</button><button className="primary" disabled={!!progress} onClick={()=>save(false)}><ImageDown size={19}/>JPG 저장</button><button className="primary" disabled={!!progress} onClick={()=>window.print()}><Printer size={19}/>인쇄</button></div>
 <p>엑셀은 {split&&!room?'반마다 별도 시트로':'한 시트로'} 저장됩니다. 선택한 항목과 연락처 가림 설정이 적용됩니다.</p>
 <p>{progress||('A4 세로 · '+list.reduce((n,p)=>n+p.rows.length,0)+'명 · '+list.length+'쪽'+(list.length>1?' · JPG는 압축 파일로 저장됩니다.':''))}</p>
 {err&&<p role="alert">{err}</p>}
 <div className="pager"><button disabled={!index} onClick={()=>flip(index-1)}>이전</button><b>미리보기 {index+1} / {list.length}</b><button disabled={index>=list.length-1} onClick={()=>flip(index+1)}>다음</button></div>
 <div className="sortBar"><span aria-live="polite">{sort?labels[sort.key]+(sort.desc?' 내림차순':' 오름차순'):'원본 순서'} · {split?'각 반 안에서 정렬':'전체 학생 정렬'}</span>
 <button onClick={()=>{order(null);set([...columns].sort((a,b)=>a-b));flip(0)}}>정렬·열 순서 초기화</button></div>
 <p className="sortGuide">열 제목을 누르면 정렬되고, 좌우로 끌면 열이 이동합니다.</p>
 <div className="paper"><small>{c.copy.school} · {c.copy.year}</small><h3>신입생 반 배정 명단 {current.title}</h3>
 <table><Headers columns={columns} sort={sort} onSort={k=>{
  order({key:k,desc:sort?.key===k?!sort.desc:false});flip(split?list.findIndex(p=>p.title===current.title):0)
 }} onMove={(a,b)=>set(reorder(columns,a,b))}/>
 <tbody>{current.rows.map((line,i)=><tr key={i}>{line.map((v,j)=><td key={j}>{v}</td>)}</tr>)}</tbody></table></div>
 <div className="hardcopy">{list.map((page,i)=><div key={i}><b>{c.copy.school} · {c.copy.year}</b><h2>신입생 반 배정 명단 {page.title}</h2>
 <table><thead><tr>{columns.map(k=><th key={k}>{labels[k]}</th>)}</tr></thead>
 <tbody>{page.rows.map((line,j)=><tr key={j}>{line.map((v,k)=><td key={k}>{v}</td>)}</tr>)}</tbody></table>
 <p>{i+1} / {list.length}</p></div>)}</div></>}
 </div>
}

