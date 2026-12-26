# 수학 앱 (mathpractice) 작업 안내

5학년 학생이 매일 쓰는 수학 연산 앱. 정적 웹앱(빌드 없음) + Firebase Firestore, Vercel 배포.
운영 https://mathpractice-five.vercel.app · 체험 `/demo`(가짜 반, 서버 없음) · 교사 `/teacher`, 체험 교사 `/demo?view=teacher`

**짝 저장소:** `JiHeeP/classcheckprogram`(학급 관리 사이트). 이 앱의 기록을 읽기만 해서 그날 '했음/안 함'과 누적(벌 명단)을 **따로 계산**한다.
`js/levels.js`의 통과 규칙·오늘 목표·레벨 목록을 바꾸면 그쪽 `public/js/lib/mathpractice.js`도 같이 바꿔 짝 PR로 낸다. 한쪽만 바꾸면 대조 검사가 실패한다.

## 꼭 지킬 것
- 학생은 **번호로만**. 이름을 코드·파일·PR·메모에 남기지 않는다. Firestore `students` 컬렉션은 읽지 않는다.
- 운영 Firestore에 쓰지 않는다. 반 코드를 어디에도 적지 않는다.
- `firestore.rules`가 바뀌는 PR은 선생님 Mac(`~/mathpractice` 안에서 `firebase deploy --only firestore:rules`) 배포가 끝난 것을 확인한 뒤 합친다.
- PR 하나에 변경 하나.

## 합치기 기준 (선생님 결정 2026-12-27)
승인이 꼭 필요한 것: ① 후보가 3개 이상인 작업 ② 통과 기준(통과 규칙·한 판 문제 수·'했음' 판정) ③ 벌 명단(누적 계산) ④ 삭제.
나머지는 검사를 통과하면 승인 없이 합치고, 합친 뒤 전후 그림과 되돌리는 방법을 알린다.

## 확인 절차
1. `node tools/test-all.js` — 검사 전부 + 체험 페이지가 `index.html`과 맞는지. PR마다 자동으로도 돈다(`.github/workflows/test.yml`, 대조 검사 포함).
2. `index.html`을 고쳤으면 `node tools/build-demo.js`로 `demo.html`을 다시 만든다.
3. 화면이 바뀌면 `demo.html`을 Playwright로 열어 전후 그림을 찍는다(gstatic 요청을 막으면 로컬 모드, 가짜 반 DEMO·번호 99). 크롬북 1366×768이 기준.
4. 대조 검사를 손으로: 옆 폴더에 classcheckprogram을 두고 그 폴더에서 `MATHPRACTICE_DIR=../mathpractice node --test test/cross-app.test.js`
5. 합친 뒤: main 커밋의 Vercel 표시가 success인지 보고, 운영 `/demo`의 파일이 main과 같은지 확인한다. 열어 둔 학생 창은 저절로 새 버전을 받는다(`js/app.js`의 `Update`).
6. 실제 반 서버 저장, 배틀 동시 접속, 기기 터치는 자동으로 확인할 수 없다 → 선생님이 99번으로 확인.

## 어디에 무엇이 있나
| 파일 | 내용 |
|---|---|
| `js/levels.js` | 레벨 목록, 통과 규칙(`passWindow`·`computeProgress`), 오늘 목표(`todayGoal`), 화면 이름 |
| `js/app.js` | 학생 흐름(반 코드 → 번호 → 레벨 → 연습), 새 버전 자동 반영 |
| `js/session.js` | 한 판의 뼈대(타이머·결과 화면·기록 저장) |
| `js/quiz.js` `js/numinput.js` `js/step-frac.js` | 문제 방식 3가지: 4지선다, 숫자 입력(기초), 과정형 |
| `js/generator.js` `js/review-gen.js` `js/review-gen2.js` | 문제 만들기(본 레벨, 1학기 복습, 2학기 복습) |
| `js/island.js` `js/game.js` `js/avatar.js` `js/fx.js` | 섬 지도, 반 보스·코인, 캐릭터, 문제 화면 효과 |
| `js/battle.js` `js/battle-ui.js` | 반 배틀 계산, 화면 |
| `js/teacher.js` | 교사 화면 |
| `js/db.js` | Firestore 읽기·쓰기 전부 |
| `js/scratch.js` `js/numpad.js` | 계산 연습장, 화면 숫자판 |
| `demo.html` `js/demo-seed.js` | 체험 페이지(직접 고치지 말고 `tools/build-demo.js`로 생성) |
| `tools/test-*.js` | 검사. 새 규칙을 넣으면 검사도 같이 넣는다 |

화면 이름과 속 이름이 다르다: 화면 `1-1`=B1, `2-16`=L15, `3-1`=L23, `4-1`=D1, `5-1`=A1, `6-1`=R11, `7-1`=R21. 기록·판정은 속 이름을 쓴다.
