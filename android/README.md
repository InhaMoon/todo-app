# ToDomino 안드로이드 위젯

- 빌드: 저장소 맨 위의 `.env.local` 과 이 폴더의 `signing.properties`, `todomino.jks` 를 두고 `gradle assembleRelease` (안드로이드 SDK 36, JDK 17 이상)
- 배포: `app/build/outputs/apk/release/app-release.apk` 를 `public/todomino-<버전>.apk` 로 복사하고 이전 버전 파일은 지운다. `src/lib/apk.ts` 와 `vercel.json` 의 버전도 같이 올린다 (예전 주소 `/todomino.apk` 는 새 파일로 넘어간다)
- 업데이트는 같은 서명 키로 만들고 `versionCode` 를 올려야 설치된다. 서명 파일은 git 에 올리지 않는다
- 서명 키를 바꾸면 `public/.well-known/assetlinks.json` 의 지문도 바꾼다 (웹을 주소창 없이 여는 데 쓴다)
- 푸시: `app/google-services.json`(git 에 올리지 않음)이 있어야 빌드된다. 서버 쪽은 `db/008_push.sql` 과 `supabase/functions/push`
- 출석 알림: 8:00, 12:30, 18:30, 22:00 에 `Remind` 가 동기화한 뒤 출석 전이면 띄운다. 출석 기준은 `db/011_star_attendance.sql`, `db/012_star_count.sql`, 대사와 표정은 `Mood`
- 위젯에서 출석 조건을 채우면 누른 날의 날짜를 적어 두었다가 완료 표시와 함께 보낸다. 늦게 연결돼도 그날 출석으로 남는다. 로그아웃은 동기화가 끝난 뒤(`SyncJob.LOCK`) 못 보낸 변경을 보내고 지운다
