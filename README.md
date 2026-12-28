# 첫교실 | 신입생 반 배정 조회

학생 성명, 생년월일, 학부모 연락처로 배정 학급과 학급 링크를 확인합니다.

관리자는 화면 문구와 링크를 설정하고 엑셀 명단을 일괄 등록할 수 있습니다. 명단 출력에서 반과 항목을 선택해 PDF 또는 JPG로 저장합니다.

## 실행 환경

- Node.js 24, npm, Vinext, Cloudflare Workers 및 D1
- 의존성 설치 `npm ci`, 빌드 `npm run build`
- 로컬 DB 초기화 `npx wrangler d1 execute DB --local --config dist/server/wrangler.json --persist-to .wrangler/state --file drizzle/0000_curious_cerebro.sql`
- 로컬 개발 `npm run dev`

현재 ChatGPT Sites 배포 환경에 맞춘 소스입니다. 독립 배포 전 관리자 인증을 별도로 구성하세요. 신뢰할 수 있는 인증 프록시에서만 사용자 ID 헤더를 설정해야 합니다. 새 배포 시 관리자 등록 코드 해시와 호스팅 프로젝트 ID를 교체하세요.

학생 명단, 운영 DB와 관리자 등록 코드는 저장소에 포함하지 않습니다.
