import {normalize} from './common'
const headers=['성명','생년월일','학부모 연락처','반']
const aliases=[['성명','학생성명','학생이름','이름','학생명','신입생성명'],['생년월일','생일','생년월일6자리','생년월일8자리'],['학부모연락처','보호자연락처','연락처','학부모전화번호','보호자전화번호','전화번호','휴대폰번호','학부모휴대폰','학부모휴대전화'],['반','학반','배정학급','배정반','배정된반','학급','반이름','반명','학급명']]
export function download(data:Uint8Array|Blob,name:string){
 const a=document.createElement('a')
 a.href=URL.createObjectURL(data instanceof Blob?data:new Blob([new Uint8Array(data)]))
 a.download=name
 document.body.appendChild(a);a.click();a.remove()
 setTimeout(()=>URL.revokeObjectURL(a.href),60000)
}
async function book(){
 const mod=await import('exceljs')
 return new (mod.default||mod).Workbook()
}
export async function template(){
 const wb=await book(),s=wb.addWorksheet('신입생 명단',{views:[{state:'frozen',ySplit:1}]})
 s.columns=headers.map((header,i)=>({header,width:[22,24,28,20][i],style:{numFmt:'@',alignment:{horizontal:'center',vertical:'middle'}}}))
 s.getRow(1).height=32
 s.getRow(1).eachCell((cell,i)=>{
  cell.fill={type:'pattern',pattern:'solid',fgColor:{argb:'FF08796E'}}
  cell.font={bold:true,color:{argb:'FFFFFFFF'},size:12}
  cell.note=['학생 성명을 입력하세요.','200305 또는 2020-03-05','010-0000-0000','예시 1학년 2반'][i-1]
 })
 for(let i=2;i<=301;i++){const row=s.getRow(i);row.height=22;for(let j=1;j<=4;j++)row.getCell(j).numFmt='@'}
 const guide=wb.addWorksheet('작성 예시')
 guide.columns=headers.map(header=>({header,width:25}))
 guide.addRow(['김하늘','2020-03-05','010-0000-0000','1학년 2반'])
 guide.addRow(['첫 번째 시트에 실제 명단을 입력하세요. 이 예시 시트는 등록되지 않습니다.'])
 return new Uint8Array(await wb.xlsx.writeBuffer())
}
export function check(rows:string[][],required=false){
 const ids=new Map<string,number>()
 if(rows.length>1500)throw Error('1,500명까지 등록할 수 있습니다.')
 rows.forEach(([n,b,p,r],i)=>{
  const id=normalize(n||'',b||'',p||'',!required)
  if(!id||!r||r.length>50||n.length>60||b.length>24||p.length>24||rows[i].length!==4)throw Error((i+1)+'번째 학생의 성명, 생년월일, 연락처, 반을 확인해 주세요.')
  if(ids.has(id))throw Error(ids.get(id)+'번째와 '+(i+1)+'번째 학생의 조회 정보가 같습니다.')
  ids.set(id,i+1)
 })
}
export async function parseExcel(file:File,required=true){
 if(!/\.xlsx$/i.test(file.name)||file.size>10*1024*1024)throw Error('10MB 이하의 엑셀 통합 문서(.xlsx)를 선택하세요.')
 const wb=await book()
 try{await wb.xlsx.load(await file.arrayBuffer())}catch{throw Error('파일을 읽지 못했습니다. 암호가 없는 .xlsx 파일인지 확인하세요.')}
 const sheet=wb.worksheets[0]
 if(!sheet)throw Error('첫 시트가 비어 있습니다.')
 let cols:number[]=[],start=0
 for(let i=1;i<=Math.min(sheet.rowCount,20);i++){
  const row=sheet.getRow(i)
  cols=aliases.map(options=>{
   let pos=0
   row.eachCell((cell,j)=>{if(!pos&&options.includes(cell.text.replace(/[\s()*_·]/g,'')))pos=j})
   return pos
  })
  if(cols.every((v,i)=>v||(!required&&i===2))){start=i;break}
 }
 if(!start)throw Error('첫 시트에 성명, 생년월일, 학부모 연락처, 반 열 제목이 필요합니다.')
 const rows:string[][]=[]
 sheet.eachRow((row,i)=>{
  if(i<=start)return
  const values=cols.map((col,j)=>{
   if(!col)return ''
   const cell=row.getCell(col)
   const v=cell.formula?cell.result:cell.value
   if(v instanceof Date)return v.toISOString().slice(0,10)
   let str=cell.text.trim()
   if(typeof v==='number'){
    str=String(v)
    if(j===1&&v>=30000&&v<=60000)str=new Date((v-(wb.properties.date1904?24107:25569))*86400000).toISOString().slice(0,10)
    if(j===2&&!str.startsWith('0'))str='0'+str
   }
   if(/[\t\n\r,]/.test(str))throw Error(i+'행에 줄바꿈이나 쉼표가 있습니다.')
   return str
  })
  if(values.some(Boolean))rows.push(values)
 })
 if(!rows.length)throw Error('첫 시트에 학생을 입력하세요.')
 check(rows,required)
 return rows.map(row=>row.join('\t')).join('\n')
}
