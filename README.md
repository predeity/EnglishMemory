# Weekly 100 — 영어 문단 암기 앱

매주 1분 영어 문단(약 100단어) 50개를 외우고 테스트하는 개인용 PWA.

- 암기 모드: 전체 / 빈칸 / 첫 글자 / 한글만, 덩어리별 보기, 문법 밑줄, 원어민 음성(TTS)
- 테스트: 문장·덩어리·전체 문단, 타이핑 또는 말하기(음성인식), 힌트(-2점), 시간 측정
- 자동 채점: 단어 단위 비교, 축약형·대소문자·문장부호 무시, A~D 등급
- 완료 규칙: 전체 문단 95점 이상을 서로 다른 날 2번 → 다음 문단 열림
- 기록은 이 기기에만 저장 (기록 화면에서 백업 파일 저장/불러오기)

## 개발
npm install
npm run dev        # 개발 서버
npm test           # 채점 로직 테스트
npm run build      # 콘텐츠 검사 + 타입 검사 + 빌드 (dist/)

문단은 content/stage-1..5.json 에 있다. 수정 후 npm run check:content 로 검사한다.

## Vercel 배포
1. vercel.com 에 GitHub 계정으로 로그인
2. Add New → Project → 이 저장소 Import
3. Framework: Vite (자동 인식), Build: npm run build, Output: dist → Deploy
4. 나온 주소를 폰에서 열고 "홈 화면에 추가"
