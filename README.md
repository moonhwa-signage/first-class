# 첫교실 | 신입생 반 배정 조회

Cloudflare Workers + D1 전용 버전입니다. 학부모는 회원가입 없이 학생 성명, 생년월일, 학부모 연락처로 배정 결과와 학급 링크를 조회합니다.

## GitHub 연동 배포

1. Cloudflare Workers에서 GitHub의 yourjune21/first-class 저장소와 main 브랜치를 연결합니다.
2. 이름은 first-class, 루트는 저장소 최상위, 빌드는 `npm run build`, 배포는 `npm run deploy`로 지정합니다. Node.js 24를 권장합니다.
3. Wrangler가 first-class-db라는 D1을 연결하거나 생성합니다. 새 배포에는 D1 편집 권한이 필요합니다. 이미 같은 이름의 다른 DB가 있다면 먼저 wrangler.jsonc의 database_name을 변경하세요. 자동 연결을 사용할 수 없는 경우 D1에서 전용 DB를 만들고 d1_databases의 첫 객체에 database_id를 추가하세요. 바인딩 이름은 DB입니다. 첫 API 요청에서 테이블을 준비합니다.
4. Worker의 Settings → Variables and Secrets에서 아래 두 값을 **Secret**으로 추가하고 변경을 배포합니다. 빌드 변수가 아닙니다. 저장소에 넣지 마세요.
   - ADMIN_PASSWORD — 관리자 로그인용 강력한 임의 비밀번호 12자 이상
   - ROSTER_KEY — 비밀번호와 다른 암호화용 임의 문자열 32자 이상. 예를 들어 로컬에서 `openssl rand -hex 32`로 생성합니다. 별도로 안전하게 보관하세요. 분실 또는 변경하면 기존 조회와 출력이 불가능하며 원본 엑셀로 재등록해야 합니다.
5. 관리자 로그인 후 화면 문구와 반별 링크를 확인하고 학생 명단에서 엑셀 양식을 내려받아 작성합니다. 명단 저장은 전체 교체입니다. 기존 ChatGPT Sites 데이터는 이전되지 않습니다. 조회 허용을 켜고 전체 저장한 뒤 가상 학생으로 먼저 점검하세요.

한 번에 관리자 세션 하나를 사용합니다. 다시 로그인하면 이전 세션은 만료됩니다. 로그인 유효 시간은 1시간입니다. 명단 출력은 선택 항목으로 PDF 또는 JPG를 생성합니다. 사용 종료 후 관리자 화면에서 명단을 삭제할 수 있습니다.

## 로컬 확인

Node.js 24에서 `npm ci` 후 .dev.vars에 테스트용 ADMIN_PASSWORD와 ROSTER_KEY를 각각 KEY=value 형식으로 적고 `npm run dev`를 실행합니다. `npm run build && npm run check`로 원격 변경 없이 빌드와 패키징을 확인합니다.
