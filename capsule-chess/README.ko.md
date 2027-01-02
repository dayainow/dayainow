<div align="center">

<img width="84" alt="" src="assets/brand/mascot-happy.svg">

# 캡슐체스

**5×5 체스판에서 일곱 수 안에 레드 킹을 체크메이트할 수 있을까요?**

[**첫 대국 시작 →**](https://dayainow.github.io/dayainow/campaign/1?firstBattle=1&lang=ko)　·　[한 수 퍼즐](https://dayainow.github.io/dayainow/practice/1?lang=ko)　·　[킹 움직여 보기](https://dayainow.github.io/dayainow/learn/king?lang=ko)　·　[English](README.md)

</div>

<p align="center">
  <a href="https://dayainow.github.io/dayainow/?lang=ko"><img width="29%" src="assets/store/screenshots/ko/07-opening.png" alt="첫 캡슐 열기"></a>
  <a href="https://dayainow.github.io/dayainow/campaign/1?firstBattle=1&amp;lang=ko"><img width="29%" src="assets/store/screenshots/ko/02-battle.png" alt="5×5 대국 화면"></a>
  <a href="https://dayainow.github.io/dayainow/daily?lang=ko"><img width="29%" src="assets/store/screenshots/ko/04-daily.png" alt="오늘의 퍼즐"></a>
</p>

## 첫 별 세 개에 도전해 보세요

[첫 대국](https://dayainow.github.io/dayainow/campaign/1?firstBattle=1&lang=ko)을 열면 바로 블루 팀 차례입니다. 설치나 가입 없이 브라우저에서 시작하세요.

1. 가운데 줄 바로 아래에서 반짝이는 **파란 폰**을 누르세요. 점이 찍힌 칸을 한 번 더 누르면 폰이 앞으로 한 칸 움직입니다.
2. 레드 팀이 응수하면 퀸과 비숍이 나갈 길을 찾아보세요. 폰이 반대편 끝에 닿으면 자동으로 퀸으로 진화합니다.
3. 레드 킹이 체크에서 벗어나지 못하면 승리입니다. 첫 단계에서 힌트와 무르기 없이 **일곱 수 안에** 이기면 별 세 개를 받습니다.

잠깐 짬이 났다면 [오늘의 퍼즐](https://dayainow.github.io/dayainow/daily?lang=ko)을 풀어 보세요. 기물의 움직임이 낯설다면 [첫 레슨](https://dayainow.github.io/dayainow/learn/king?lang=ko)에서 킹을 움직여 별 세 개를 모아 보세요.

## 같은 판에서 AI는 왜 다른 수를 둘까요?

첫 대국에서 상대 이름 옆 **공격형**을 누르고 **함정형 → 두기 후**를 선택해 보세요. 공격형은 룩으로 체크를 걸고, 함정형은 나이트로 룩과 비숍을 동시에 노립니다. 별도 예시 판이라 대국 기록은 바뀌지 않습니다.

[체스 엔진](src/engine/chessEngine.ts)이 합법적인 수를 찾고 [AI](src/engine/chessAI.ts)가 각 수를 평가합니다. 리그에서는 최고 점수가 같은 후보가 여럿일 때 [상대의 성향](src/engine/rivalStyle.ts)이 결정에 영향을 줍니다. [4,000판 시뮬레이션 결과](DEVELOPMENT.ko.md#상대의-수를-읽는-법)도 공개했습니다.

## 웹 체험판에서 할 수 있는 것

[홈 화면](https://dayainow.github.io/dayainow/?lang=ko)에서 첫 캡슐을 열고 리그 **5단계**, 퍼즐 도장 **10문제**, 오늘의 퍼즐을 즐길 수 있습니다. 기록은 이 브라우저에 남습니다. 공유 링크의 언어는 이번 접속에만 적용됩니다.

전체판은 리그 20단계와 도장 120문제로 구성되며 스토어 출시를 준비하고 있습니다. [지원 및 개인정보처리방침](https://dayainow.github.io/dayainow/site/)

## 내 컴퓨터에서 실행하기

Git과 Node.js 22.22 이상, npm을 준비하세요. 여러 프로젝트가 있는 저장소에서 게임 폴더만 가져옵니다.

```sh
git clone --depth 1 --filter=blob:none --sparse https://github.com/dayainow/dayainow.git
cd dayainow
git sparse-checkout set capsule-chess
cd capsule-chess
npm ci
npm run web
```

Expo가 연 브라우저에서 캡슐을 누르고 **첫 배틀 시작!**을 고르세요. 창이 열리지 않으면 터미널에 표시된 웹 주소를 여세요. 종료는 `Ctrl+C`, 다음 실행은 `npm run web`입니다.

**개발 검증** · 게임 폴더에서 `npm test -- --runInBand`와 `npx tsc --noEmit`을 실행하세요.

[개발 기록과 빌드 방법](DEVELOPMENT.ko.md) · [퍼즐 풀이 로직](src/engine/mateSolver.ts) · [첫 수 가이드](src/game/guide.ts) · [배포 과정](../.github/workflows/capsule-chess-pages.yml)

---

[English](https://dayainow.github.io/dayainow/?lang=en) · [한국어](https://dayainow.github.io/dayainow/?lang=ko) · [日本語](https://dayainow.github.io/dayainow/?lang=ja) · [Español](https://dayainow.github.io/dayainow/?lang=es) · [Português](https://dayainow.github.io/dayainow/?lang=pt) · [Deutsch](https://dayainow.github.io/dayainow/?lang=de) · [Français](https://dayainow.github.io/dayainow/?lang=fr)
