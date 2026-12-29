import {keysFor,fromSheet} from './common'
const headers=['성명','생년월일','학부모 연락처 1','학부모 연락처 2','학부모 연락처 3','학년','반','번호']
const aliases=[['성명','학생성명','학생이름','이름','학생명','신입생성명'],['생년월일','생일','생년월일6자리','생년월일8자리'],['학부모연락처','보호자연락처','연락처','학부모전화번호','보호자전화번호','전화번호','휴대폰번호','학부모휴대폰','학부모휴대전화'],['반','학반','배정학급','배정반','배정된반','학급','반이름','반명','학급명']]
const phones=aliases[2]
aliases.splice(2,1,[...phones,...phones.map(x=>x+'1')],phones.map(x=>x+'2'),phones.map(x=>x+'3'))
aliases.splice(5,0,['학년','배정학년'])
aliases.push(['번호','출석번호','학생번호','배정번호'])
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
export function pastedRows(raw:string){
 const lines=raw.split(/\r?\n/).filter(s=>s.trim()).map(s=>s.split(s.includes('\t')?'\t':',').map(v=>v.trim()))
 const first=lines[0]||[]
 const numbered=['순','순번'].includes(first[0])||first.length===9||
  (first.length===8&&/^\d+$/.test(first[0])&&!/^\d+$/.test(first[1]))
 return lines.map(r=>numbered?r.slice(1):r)
  .filter((r,i)=>r.some(Boolean)&&!(i===0&&['성명','이름','학생 성명'].includes(r[0])&&r[1]?.includes('생년')))
  .map(fromSheet)
}
export async function template(){
 const titles=['순',...headers]
 const wb=await book(),s=wb.addWorksheet('신입생 명단',{views:[{state:'frozen',ySplit:1}]})
 s.columns=titles.map((header,i)=>({header,width:[9,22,24,26,26,26,12,12,12][i],style:{numFmt:i>=1&&i<=5?'@':'0',alignment:{horizontal:'center',vertical:'middle'}}}))
 s.getRow(1).height=32
 s.getRow(1).eachCell((cell,i)=>{
  cell.fill={type:'pattern',pattern:'solid',fgColor:{argb:'FF08796E'}}
  cell.font={bold:true,color:{argb:'FFFFFFFF'},size:12}
  cell.note=['입력용 순번입니다. 학생 번호는 I열에 입력하세요.','학생 성명을 입력하세요.','200305 또는 2020-03-05','010-0000-0000','선택 입력','선택 입력','숫자만 입력 (예시 1)','숫자만 입력 (예시 2)','선택 입력 · 비우면 학년과 반만 표시됩니다.'][i-1]
 })
 for(let i=2;i<=501;i++){
  const row=s.getRow(i);row.height=22
  row.getCell(1).value=i-1
  row.getCell(1).font={color:{argb:'FF587281'}}
 }
 for(const col of ['G','H','I'])for(let k=2;k<=501;k++)s.getCell(col+k).dataValidation={type:'whole',operator:'greaterThan',formulae:[0],allowBlank:col==='I',showErrorMessage:true,errorTitle:'입력 확인',error:'1 이상의 정수만 입력하세요.'}
 const guide=wb.addWorksheet('작성 예시',{views:[{state:'frozen',ySplit:1}],properties:{tabColor:{argb:'FF08796E'}},pageSetup:{paperSize:9,orientation:'landscape',fitToPage:true,fitToWidth:1,fitToHeight:2}})
 guide.columns=titles.map((header,i)=>({header,width:[9,18,21,24,24,24,11,11,11][i],style:{numFmt:i>=1&&i<=5?'@':'0',alignment:{horizontal:'center',vertical:'middle'}}}))
 guide.getRow(1).height=32
 guide.getRow(1).eachCell((cell,k)=>{cell.style={...s.getRow(1).getCell(k).style}})
 guide.getCell('A1').note='가상 학생 50명입니다. 등록할 명단은 첫 번째 시트에 입력하세요.'
 const names='김하늘 이서준 박지우 최예린 정시우 강다은 조현우 윤서아 장도윤 임수빈 한지호 오채원 신예준 서하윤 권민재 황소율 안유준 송지안 전시윤 홍서연 유건우 고유나 문하준 손아린 양우진 배예은 백지후 허나윤 남도현 심다인 김연우 이수아 박준서 최지민 정이안 강예나 조민준 윤하린 장시온 임채윤 한은우 오다현 신재윤 서예진 권태오 황지유 안서진 송유진 전준우 홍소윤'.split(' ')
 names.forEach((name,i)=>{
  const birth=new Date(Date.UTC(2020,0,1+(i*71+64)%366)).toISOString().slice(0,10)
  const phone=(k:number)=>'010-0000-'+String(k*100+i+1).padStart(4,'0')
  const group=Math.floor(i/10)+1
  const row=guide.addRow([i+1,name,birth,phone(0),i%3===0?'':phone(1),i%3===2?phone(2):'',1,group,i%10===9?null:i%10+1])
  row.height=23
  row.eachCell((cell,k)=>{
   cell.fill={type:'pattern',pattern:'solid',fgColor:{argb:k>=7?'FFD9F2EB':group%2?'FFF0F8FA':'FFFFFFFF'}}
   cell.font={size:11,bold:k>=7,color:{argb:k>=7?'FF08665E':'FF19394A'}}
   if(i%10===0)cell.border={top:{style:'thin',color:{argb:'FF86B7B5'}}}
  })
 })
 guide.autoFilter='A1:I51'
 guide.pageSetup.printTitlesRow='1:1'
 guide.headerFooter.oddHeader='&C첫교실  |  가상 학생 50명 작성 예시'
 return new Uint8Array(await wb.xlsx.writeBuffer())
}
export function check(rows:string[][],required?:boolean){
 const ids=new Map<string,number>()
 if(rows.length>1500)throw Error('1,500명까지 등록할 수 있습니다.')
 rows.forEach((row,i)=>{
  for(const id of keysFor(row,required??!![row[2],...row.slice(4,6)].some(Boolean),i)){
   if(ids.has(id))throw Error(ids.get(id)+'번째와 '+(i+1)+'번째 학생의 조회 정보가 같습니다.')
   ids.set(id,i+1)
  }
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
  if(cols[0]&&cols[1]&&cols[6]&&(!required||cols.slice(2,5).some(Boolean))){start=i;break}
 }
 if(!start)throw Error('첫 시트에 성명, 생년월일, 학부모 연락처, 반 열 제목이 필요합니다.')
 if(!cols[5]&&cols[7])throw Error('번호 열을 사용하려면 학년 열도 추가해 주세요.')
 if(!cols[5])cols=[...cols.slice(0,5),cols[6]]
 const errors:string[]=[],ids=new Map<string,number>()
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
    if(j>=2&&j<=4&&!str.startsWith('0'))str='0'+str
   }
   if(/[\t\n\r,]/.test(str))errors.push(i+'행 '+headers[j]+'에 줄바꿈이나 쉼표가 있습니다.')
   return str
  })
  if(values.some(Boolean)){
   rows.push(values)
   const r=fromSheet(values)
   try{
    for(const id of keysFor(r,required,i-1)){
     if(ids.has(id))errors.push(i+'행 조회 정보가 '+ids.get(id)+'행과 중복됩니다.')
     else ids.set(id,i)
    }
   }catch(e){errors.push(i+'행 '+(e as Error).message.replace(/^.*?학생의 /,''))}
  }
 })
 if(!rows.length)throw Error('첫 시트에 학생을 입력하세요.')
 if(errors.length)throw Error('엑셀 오류 '+errors.length+'건\n'+errors.join('\n'))
 check(rows.map(fromSheet),required)
 return rows.map(row=>row.join('\t')).join('\n')
}
