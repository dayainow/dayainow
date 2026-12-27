# 캡슐체스 App Store 제출 준비

첫 제출은 광고와 앱 내 구입이 없는 **유료 앱**이다. 한 번 사면 전체 게임이 들어 있다. [가격과 판매 방식](monetization.md)

- App Store 이름: 한국어 **캡슐체스: 몬스터 미니 체스**, 영어 **Capsule Chess: Mini Chess**. 이름·부제·키워드의 원본은 [listings.md](listings.md)이므로 고칠 때는 원본을 먼저 고치고 여기에 옮긴다.
- 기기에 표시되는 이름: 한국어 **캡슐체스**, 영어 **Capsule Chess**
- 번들 ID: `com.dayainow.capsulechess`
- 버전: `1.0.0`
- 플랫폼: iPhone 전용
- 기본 카테고리 후보: 게임 → 보드

## 스토어 문구

문구는 [listings.md](listings.md) 한 곳에서만 고친다. 글자 수는 `node scripts/check-listings.mjs`로 확인한다.

| App Store Connect 칸 | listings.md에서 가져올 것 |
|---|---|
| 이름 · 부제 · 키워드 · 프로모션 텍스트 | 언어마다 "App Store …" 항목 |
| 설명 | 언어마다 "Play 자세한 설명" (두 스토어 공용) |

| listings.md | App Store Connect 언어 |
|---|---|
| ko | Korean |
| en | English (U.S.) — 기본 언어. 다른 영어권은 이 문구가 그대로 보임 |
| ja | Japanese |
| es | Spanish (Mexico), Spanish (Spain) |
| pt | Portuguese (Brazil) |
| de | German |
| fr | French, French (Canada) |

## 스크린샷

- iPhone 6.9형 (1320×2868): `assets/store/app-store/iphone/<언어>/01~06.png`. 이 크기 하나만 올리면 더 작은 iPhone에는 자동으로 줄여서 보인다.
- 다시 만들기: 개발 서버를 `EXPO_PUBLIC_FULL_GAME=1`로 켜고 `node scripts/store-screenshots.mjs <주소> <언어> iphone` → `node design/store-listing.mjs <언어> iphone`
- 웹 화면으로 찍은 것이므로 올리기 전에 TestFlight 빌드의 실제 화면과 같은지 확인한다.
- **첫 버전은 iPhone 전용이다** (2026-12-28 결정, `app.json`의 `supportsTablet: false`). iPad용 스크린샷은 필요 없다. iPad에서 화면이 휴대폰 폭으로 작게 뜨고 진화 창이 왼쪽으로 쏠리는 문제를 고친 뒤, 업데이트에서 iPad를 지원한다.
- iPhone 전용 앱도 iPad에서 iPhone 크기로 실행될 수 있고, 심사 지침 [2.4.1](https://developer.apple.com/app-store/review/guidelines/)은 iPad에서도 되도록 실행되게 하라고 한다. 제출 전에 iPad에서도 한 번 열어 본다.

## 제출 정보

- 지원 URL: `https://dayainow.github.io/dayainow/site/`
- 개인정보처리방침 URL: `https://dayainow.github.io/dayainow/site/privacy/`
- 7개 언어(한국어·영어·일본어·스페인어·포르투갈어·독일어·프랑스어) 등록정보를 App Store Connect에 각각 추가한다. 문구는 [listings.md](listings.md)에 있다.
- 출시 노트: `캡슐체스 첫 출시. 5×5 대전, 캡슐 리그, 매일 퍼즐과 퍼즐 도장을 만나 보세요.`
- Release notes: `First release. Play 5×5 chess, take on the Capsule League, and try the Daily Puzzle and Puzzle Dojo.`

심사 메모

> Capsule Chess is an offline 5×5 chess game. Open the first capsule, then choose Start first battle to try the guided match. The home screen gives access to the Capsule League, Capsule Rank, Daily Puzzle, Puzzle Dojo, lessons, and AI or same-device two-player matches. No login is required. Clearing the first capsule (5 stages) unlocks Capsule Rank, a ranked mode against AI opponents only. Settings contains the language options (English, Korean, Japanese, Spanish, Portuguese, German, and French) and the privacy policy. The daily puzzle reminder is optional and uses local notifications. This is a paid app with no in-app purchases, so all content is included. League stages and Dojo puzzles open in order as the player clears them.

## 서명 빌드 전

1. `npm ci`, `npm test -- --runInBand`, `npx tsc --noEmit`, `npx expo export --platform all`을 실행한다.
2. [Google Play 가이드의 공개 절차](google-play.md#4-소개지원-및-개인정보처리방침-공개)에 따라 지원 및 정책 페이지를 게시하고 앱 설정에서 링크가 열리는지 확인한다.
3. `npx eas-cli build --platform ios --profile ios-simulator`로 시뮬레이터 빌드를 만들 수 있다. 로컬 실행에는 Xcode와 iOS Simulator가 필요하다. 배포 바이너리의 SDK는 [Apple 제출 요건](https://developer.apple.com/news/upcoming-requirements/?id=04282026a)에 따라 Xcode 26 및 iOS 26 SDK 이상이어야 한다. 이 프로젝트의 SDK 57용 빌드 이미지를 EAS에서 사용한다.
4. 7개 언어를 iPhone에서 첫 캡슐, 첫 배틀, AI 응답, 퍼즐, 공유, 언어·진행 기록 재실행 후 유지, 알림 및 정책 링크를 확인한다. 준비한 이미지가 [스크린샷 규격](https://developer.apple.com/help/app-store-connect/reference/app-information/screenshot-specifications)과 실제 앱 화면에 맞는지도 확인한다.

## App Store Connect 제출

1. App Store Connect에 앱을 만들고 위 번들 ID를 연결한다. [앱 추가 안내](https://developer.apple.com/help/app-store-connect/create-an-app-record/add-a-new-app/)
2. `npx eas-cli build --platform ios --profile production`으로 서명된 빌드를 만들고 TestFlight에 업로드한다. 내부 테스터로 실기기를 확인한다.
3. 최종 빌드와 SDK를 대조하여 [App Privacy](https://developer.apple.com/help/app-store-connect/manage-app-information/manage-app-privacy/), 연령 등급, 수출 규정, 심사 연락처를 입력한다. 개인정보 라벨 후보는 ‘수집하는 데이터 없음’이다. 최종 네이티브 개인정보 매니페스트와 SDK 동작을 확인한다.
4. 유료 앱 계약과 세금·은행 정보를 먼저 마치고 [앱 가격을 $1.99로 설정](monetization.md)한다. 앱 내 구입 상품은 만들지 않는다. [한국 스토어 등록 정보](https://developer.apple.com/help/app-store-connect/manage-compliance-information/manage-korea-compliance-information/)도 확인한다.
5. 언어별 스크린샷, 소개, 지원·정책 URL 및 심사 메모를 등록한 뒤 심사에 제출한다.
6. 출시일을 정하면 App Store Connect의 Featuring에서 [추천 후보 신청](https://developer.apple.com/help/app-store-connect/manage-featuring-nominations/nominate-your-app-for-featuring)을 낸다. 애플은 최소 2~3주, 넓게 검토받으려면 최대 3개월 전에 내라고 안내한다. 그래서 심사를 먼저 통과시키고 수동 출시로 날짜를 잡는다.

최신 의존성 감사와 제출 보류 항목은 [출시 체크리스트](release-checklist.md)를 따른다. 출시 빌드의 딥링크도 그 목록에서 검증한다.
