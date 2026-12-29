export const defaults={school:'첫교실',year:'2027학년도',title:'신입생 반 배정 조회',intro:'학생 정보를 입력하면 배정된 반을 확인할 수 있어요.',button:'배정 결과 조회',note:'입학 서류에 기재한 학부모 연락처를 입력해 주세요.',result:'반 배정 결과',welcome:'{이름} 학생의 입학을 축하합니다!',message:'아래 링크에서 우리 반 소식을 확인해 주세요.',link:'우리 반 바로가기',back:'다른 학생 조회',notice:'',admission:'',fail:'일치하는 정보가 없습니다. 입력 내용을 다시 확인해 주세요.'}
export function normalize(name:string,date:string,phone:string,optional=false){
 let b=date.trim().replace(/\s/g,'')
 const m=b.match(/^(\d{2}|\d{4})[.-](\d{1,2})[.-](\d{1,2})\.?$/)
 if(m)b=m[1]+m[2].padStart(2,'0')+m[3].padStart(2,'0')
 if(b.length===6)b='20'+b
 const p=phone.replace(/[\s().-]/g,''),n=name.normalize().replace(/\s/g,'')
 if(!/^20\d{6}$/.test(b)||(!(optional&&!phone)&&!/^0\d{8,10}$/.test(p))||!n||n.length>60)return ''
 const d=new Date(Date.UTC(+b.slice(0,4),+b.slice(4,6)-1,+b.slice(6)))
 if(d.toISOString().slice(0,10).replaceAll('-','')!==b||+d>Date.now())return ''
 return JSON.stringify([n,b,p])
}
export type Room={number?:string,name:string,url:string,label:string}
export type Config={theme?:number,period?:Period,usePhone?:boolean,copy:typeof defaults,rooms:Room[],counts:Record<string,number>,open:boolean,version:string}
export const initial:Config={copy:defaults,rooms:[],counts:{},open:false,version:''}

export function lookupId(n:string,b:string,p:string,usePhone=true){
 return normalize(n,b,usePhone?p:'',!usePhone)
}

export type Period={start:string,end:string}
export function validPeriod(p:Period){
 const valid=(s:string)=>typeof s==='string'&&/^\d{4}-\d\d-\d\d$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s
 return valid(p.start)&&valid(p.end)&&p.start<=p.end
}
export function phase(p?:Period,now=Date.now()){
 if(!p)return '조회 중'
 if(!validPeriod(p))return '날짜 확인 필요'
 const day=new Date(now+32400000).toISOString().slice(0,10)
 return day<p.start?'조회 예정':day>p.end?'조회 종료':'조회 중'
}
// Keep the original four columns stable in encrypted snapshots.
export function fromSheet(r:string[]){
 if(r.length===7||r.length===8){
  const [n,b,p,p2,p3,g,c,num='']=r
  const integer=(v:string)=>/^\d+$/.test(v)&&Number.isSafeInteger(+v)&&+v>0
  const room=integer(g)&&integer(c)?Number(g)+'학년 '+Number(c)+'반':''
  return [n,b,p,room,p2,p3,integer(num)?String(+num):num]
 }
 if(r.length===3)return [r[0],r[1],'',r[2]]
 if(r.length===5||r.length===6)return [r[0],r[1],r[2],r[r.length-1],...r.slice(3,-1)]
 return r
}
export function placement(room:string,num?:string){const label=/^\d+$/.test(room.trim())?room.trim()+'반':room;return num?label+' '+num+'번':label}
export function toSheet(r:string[]){
 const match=r[3].match(/^(\d+)학년 (\d+)반$/)
 if(r.length===7&&match)return [r[0],r[1],r[2],r[4],r[5],match[1],match[2],r[6]]
 return [r[0],r[1],r[2],...r.slice(4,6),r[3]]}
export function contacts(r:string[]){
 return [...new Set([r[2],...r.slice(4,6)].filter(Boolean).map(p=>p.replace(/[\s().-]/g,'')))]
}
export function keysFor(row:string[],required:boolean,i:number){
 const [n,b,,room]=row
 const prefix=(i+1)+'번째 학생의 '
 if(row.length===7&&(!/^\d+학년 \d+반$/.test(room)||(row[6]&&!/^[1-9]\d*$/.test(row[6]))))throw Error(prefix+'학년·반은 양의 정수로 입력하고 번호는 숫자로 입력하거나 비워 주세요.')
 if(row.length<4||row.length>7||!room||room.length>50||!n||n.length>60||!b||b.length>24||!normalize(n,b,'',true))throw Error(prefix+'성명, 생년월일, 반을 확인하세요.')
 for(const [j,p] of [row[2],...row.slice(4,6)].entries()){
  if(p&&(p.length>24||!normalize(n,b,p)))throw Error(prefix+'연락처 '+(j+1)+' 형식을 확인하세요.')
 }
 const numbers=contacts(row)
 if(required&&!numbers.length)throw Error(prefix+'연락처를 한 개 이상 입력하세요.')
 return required?numbers.map(p=>normalize(n,b,p)):[normalize(n,b,'',true)]
}
