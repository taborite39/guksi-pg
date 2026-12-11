# 스포츠지도사 필기 대비 (경북전문대학교 파크골프학과)

스포츠지도사 필기시험을 준비하는 학생용 웹앱입니다. 2021·2022·2023·2025년 기출문제가 들어 있습니다.

- **학생:** 오늘의 20문제, 과목별 풀기, 오답노트(1·2·4·7·15일 복습), ★ 다시 볼 문제, 교수님 모의고사, 혼자 보는 실전 연습, 마이페이지(통계·합격 예측)
- **교수:** 학생 현황과 주의 학생, 엑셀 내려받기, 모의고사 회차 관리와 통계, 신고함, 시험 날짜(D-day)

## 다른 컴퓨터에서 이어서 개발하기

1. [Node.js](https://nodejs.org) LTS와 [Git](https://git-scm.com)을 설치합니다.
2. 코드를 내려받습니다.
   ```
   git clone <이 저장소 주소>
   cd guksi-pg
   npm install
   ```
3. `.env.example`을 복사해 `.env.local`을 만들고 `PROFESSOR_PASSWORD`와 `SESSION_SECRET`을 채웁니다.
4. `npm run dev`를 실행하고 http://localhost:3000 을 엽니다.

학생 기록은 각 컴퓨터의 `.data/pglite` 폴더에 따로 저장되며 GitHub에는 올라가지 않습니다. 새 컴퓨터에서는 빈 상태로 시작합니다.

작업한 뒤에는 `git add -A`, `git commit -m "설명"`, `git push`로 올리고, 다른 컴퓨터에서는 `git pull`로 받습니다.

## 구조

| 위치 | 내용 |
|---|---|
| `src/data/qYYYY.json` | 연도별 기출문제 (문제를 고치려면 여기) |
| `src/lib/` | 서버 로직: 출제·채점(`study.ts`, `exam.ts`), 통계(`mypage.ts`, `prof.ts`), DB(`db.ts`) |
| `src/app/api/` | API |
| `src/app/` | 화면 (home, solve, wrong, exam, me, prof 등) |

- Next.js 16 (App Router) + Tailwind 4
- DB: 내 컴퓨터에서는 PGlite, 배포할 때는 `DATABASE_URL`(Neon Postgres)
- 검사: `npx tsc --noEmit`, `npx eslint src`
