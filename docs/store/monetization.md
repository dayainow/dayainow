# 전체 게임 잠금 해제 출시

캡슐체스는 무료 다운로드로 배포한다. 첫 캡슐 5단계, 캡슐 랭크, 오늘의 퍼즐, 퍼즐 도장 1~10번, 레슨과 자유 대전은 무료다. 캡슐 랭크는 첫 캡슐을 깨면 구매 없이 열린다. 전체 게임을 열면 캡슐 리그 15단계와 퍼즐 도장 110문제가 추가된다. 진행 기록과 게임 순서는 결제 전후에 이어진다.

## 스토어 상품

- 상품 ID `com.dayainow.capsulechess.full_game`
- 유형은 Apple 비소모성 상품과 Google Play 일회성 비소모성 상품
- 이름과 설명은 아래 표의 7개 언어로 등록한다. Apple은 이름 30자, 설명 45자까지 받는다.
- 미국 가격은 **$2.99**를 기준으로 설정한다. 한국 가격은 각 콘솔의 원화 가격 구간과 예상 정산액을 확인한다. 게임에는 스토어가 반환한 현지 가격을 표시한다.
- [App Store Connect의 상품 생성](https://developer.apple.com/help/app-store-connect/manage-in-app-purchases/create-in-app-purchases/). 유료 앱 계약, 세금·정산 정보, 언어별 메타데이터와 심사 스크린샷을 입력하고 첫 인앱 구매를 앱 버전과 함께 제출한다.
- [Google Play 일회성 상품](https://support.google.com/googleplay/android-developer/answer/16430488). 상품에 기본 구매 옵션을 추가하고 테스트 국가에서 활성화한다. 내부 테스트 빌드와 라이선스 테스터로 확인한다.

언어별 이름과 설명 (이름은 앱의 구매 화면 제목과 같음)

| 언어 | 이름 | 설명 |
|---|---|---|
| 한국어 | 전체 게임 열기 | 캡슐 리그 15단계와 퍼즐 도장 110문제를 영구적으로 열어요. |
| 영어 | Unlock the full game | Unlock 15 more stages and 110 Dojo puzzles. |
| 일본어 | 完全版を開放 | カプセルリーグ15ステージとパズル道場110問を追加します。 |
| 스페인어 | Desbloquea el juego completo | 15 etapas más de Liga y 110 puzzles del Dojo |
| 포르투갈어 | Desbloqueie o jogo completo | Mais 15 fases da Liga e 110 puzzles do Dojo |
| 독일어 | Vollversion freischalten | 15 weitere Liga-Stufen und 110 Dojo-Rätsel |
| 프랑스어 | Débloque le jeu complet | 15 étapes de Ligue et 110 puzzles en plus |

일본어·스페인어·포르투갈어·독일어·프랑스어 설명은 원어민 검수 전이다.

## 제출 전 실기기 확인

1. 설치 직후 결제 창 없이 첫 대전과 오늘의 퍼즐을 열 수 있는지 확인한다. 5단계→6단계, 퍼즐 10번→11번, 목록과 직접 링크에서 구매 화면이 같은 권한을 검사하는지 확인한다.
2. iOS는 StoreKit 샌드박스 또는 TestFlight, Android는 Play 내부 테스트와 라이선스 테스터를 사용한다. 미국과 한국 스토어에서 가용성 및 현지 가격 표시를 확인한다.
3. 취소·결제 실패·승인 대기에는 콘텐츠가 열리지 않는지, 승인 완료에는 바로 열리는지 확인한다. Android에서는 구매 승인이 처리되었는지 Play Console에서도 확인한다.
4. 구매 후 앱을 오프라인으로 재실행한다. 앱 재설치 후 같은 플랫폼의 같은 계정으로 구매를 복원한다. 환불·취소된 구매는 스토어가 최신 권한을 반환할 때 잠금이 다시 적용되는지 확인한다.
5. 현재 접근 권한은 기기 스토어에서 확인하고 마지막으로 확인한 값을 로컬에 저장한다. Android 구매 토큰 서버 검증이나 플랫폼 간 구매 이전은 제공하지 않는다. 실기기 테스트 후 개인정보 라벨 및 데이터 보안 양식을 구매 처리 흐름과 대조한다.

미국에서 Apple Small Business 수수료 15%를 적용하면 $99 연회비에 필요한 잠금 해제는 약 39건이다. 무료 설치의 2%가 결제한다고 가정하면 약 1,950회 설치에 해당한다. 세금과 환불을 제외한 계산이며 실제 설치 대비 구매율은 출시 후 판단한다.
