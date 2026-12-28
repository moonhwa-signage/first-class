export const defaults={school:'첫교실',year:'2027학년도',title:'신입생 반 배정 조회',intro:'학생 정보를 입력하면 배정된 반을 확인할 수 있어요.',button:'배정 결과 조회',note:'입학 서류에 기재한 학부모 연락처를 입력해 주세요.',result:'반 배정 결과',welcome:'{이름} 학생의 입학을 축하합니다!',message:'아래 링크에서 우리 반 소식을 확인해 주세요.',link:'우리 반 바로가기',back:'다른 학생 조회',fail:'일치하는 정보가 없습니다. 입력 내용을 다시 확인해 주세요.'}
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
export type Room={name:string,url:string,label:string}
export type Config={usePhone?:boolean,copy:typeof defaults,rooms:Room[],counts:Record<string,number>,open:boolean,version:string}
export const initial:Config={copy:defaults,rooms:[],counts:{},open:false,version:''}

export function lookupId(n:string,b:string,p:string,usePhone=true){
 return normalize(n,b,usePhone?p:'',!usePhone)
}
