# 스토어 등록정보 — 7개 언어

> 작성: 2026-10-18 · 갱신: 2026-12-25 · 글자 수 확인: `node scripts/check-listings.mjs`
> (Play 앱 이름 30자 · 간단한 설명 80자 · 자세한 설명 4000자 / App Store 이름·부제 30자 · 키워드 100자 · 프로모션 텍스트 170자)

## 원칙

- **제목에 그 나라 말 '체스'를 넣는다** (Chess · Ajedrez · Xadrez · Schach · Échecs). 검색에서 가장 큰 단어다.
- 간단한 설명에는 퍼즐 · 배우기 · 오프라인을 넣는다. 사람들이 같이 찾는 말이다.
- 제목에 "최고", "1위", "무료" 같은 말은 쓰지 않는다 (Google 정책 위반).
- App Store 키워드에는 이름에 이미 있는 단어를 다시 넣지 않는다. 이름은 이미 검색에 잡히고 100자는 아껴 쓴다.
- 한 판에 걸리는 시간("3분" 등)은 약속하지 않는다. "5×5 판", "짧게"로 쓴다. 앱 안의 소개 문구(`src/i18n/*.ts`의 `subtitle`)와 같은 방향이다.
- 자세한 설명에 무료 범위와 일회성 구매를 함께 적는다. 근거는 [monetization.md](monetization.md)와 `src/billing/products.ts`이고, 범위가 바뀌면 7개 언어를 모두 고친다. 가격은 나라마다 다르므로 적지 않는다.
- 포켓몬을 떠올리게 하는 표현(이름, 유명 대사, 슬로건)은 쓰지 않는다.

## 올릴 그래픽 (언어마다)

| 무엇 | 파일 | 비고 |
|---|---|---|
| 휴대폰 스크린샷 6장 | `assets/store/listing/<언어>/01~06.png` (1080×1920) | 제목이 들어간 홍보용. 첫 장이 "5×5 미니 체스" 배틀 화면 |
| App Store용 iPhone 스크린샷 6장 | `assets/store/app-store/iphone/<언어>/01~06.png` (1320×2868) | 만드는 법은 [app-store.md](app-store.md#스크린샷) |
| 대표 이미지 | `assets/store/feature-<언어>.png` (1024×500) | |
| 미리보기 영상 | `assets/store/video/preview-<언어>.mp4` (1080×1920, 약 22초) | git에는 없음. `node scripts/store-video.mjs <주소> <언어>`로 다시 만듦. Play는 **YouTube 주소**만 받으므로 YouTube에 올린 뒤 주소 입력 (Shorts로도 그대로 사용 가능) |

다시 만들기: 개발 서버(`npm run web`)를 켜고 `node scripts/store-screenshots.mjs` → `node design/store-listing.mjs` → `node design/feature.mjs`

**Play Console에서 넣는 곳**: 스토어 등록정보 → 기본 언어(한국어) / **번역 관리 → 언어 추가**
English (United States) en-US · 日本語 ja-JP · Español (Latinoamérica) es-419 · Español (España) es-ES (같은 문구) · Português (Brasil) pt-BR · Deutsch de-DE · Français (France) fr-FR · Français (Canada) fr-CA (같은 문구)

---

## ko — 한국어 (기본)

**Play 앱 이름**
```
캡슐체스: 몬스터 미니 체스
```

**Play 간단한 설명**
```
귀여운 몬스터와 즐기는 5×5 미니 체스. 캡슐 리그, 매일 퍼즐, 폰 진화까지
```

**Play 자세한 설명**
```
캡슐에서 튀어나온 체스 몬스터들과 한 판 붙어 볼까요?

캡슐체스는 5×5 작은 판에서 두는 미니 체스예요. 킹, 퀸, 룩, 비숍, 나이트, 폰까지 모든 기물이 귀여운 몬스터가 되어 등장하고, 판이 작아서 짧게 한 판 즐기기 좋아요. 체스를 처음 배우기에도, 이미 아는 사람이 새롭게 즐기기에도 딱이에요.

■ 첫 캡슐을 열어 봐요
처음 켜면 흔들리는 캡슐이 기다려요. 톡 누르면 나만의 블루 팀이 튀어나오고, 손가락 가이드와 함께 바로 첫 배틀!

■ 캡슐 리그
4개의 캡슐, 20명의 레드 팀 상대와 차례로 배틀! 캡슐마다 마지막엔 마스터전이 기다려요. 적은 수로 이길수록 별을 더 받고, 캡슐을 모두 깨면 배지를 모아요.

■ 캡슐 랭크
첫 캡슐을 깨면 열리는 랭크전! 브론즈부터 마스터까지 AI와 겨루며 점수를 올려요. 골드부터는 매판 배치가 섞이는 캡슐 셔플, 매달 새 시즌.

■ 복기로 실력 쑥쑥
판이 끝나면 승부를 가른 수와 더 좋은 수를 짚어 줘요.

■ 폰이 퀸으로 진화!
폰이 끝 줄에 닿는 순간, 반짝반짝 진화 연출과 함께 퀸으로 변신해요.

■ 오늘의 퍼즐
매일 새로운 "N수 만에 메이트" 퍼즐. 같은 날엔 모두 같은 문제를 풀어요. 연속 기록을 이어 가고 결과 카드를 친구에게 공유해 보세요.

■ 퍼즐 도장 120문제
1수 메이트부터 3수 메이트까지, 쉬운 문제부터 차근차근 실력을 키워요.

■ 체스가 처음이어도 괜찮아요
8개의 짧은 레슨으로 기물 움직이는 법부터 체크메이트까지 배워요. 규칙은 언제든 ? 버튼으로 다시 볼 수 있어요.

■ 모으는 재미
업적 18종을 달성하면 숲·바다·사탕·밤하늘 같은 새 판이 열려요.

■ 자유 대전
AI 난이도(쉬움·보통·어려움)를 골라 연습하거나, 기기 하나로 친구와 대결하세요.

■ 무료로 시작하고, 구매는 한 번만
• 무료: 첫 캡슐 5단계, 캡슐 랭크, 오늘의 퍼즐, 퍼즐 도장 1~10번, 레슨, 자유 대전
• 전체 게임 열기(일회성 앱 내 구매): 캡슐 리그 15단계와 퍼즐 도장 110문제 추가
• 한 번 결제하면 계속 플레이할 수 있어요. 구독은 없어요.

■ 이런 점이 좋아요
• 광고 없이 오프라인 플레이
• 회원가입 없음
• 손맛 나는 효과음과 진동
• 한국어·영어·일본어·스페인어·포르투갈어·독일어·프랑스어 지원. 앱 설정에서 변경 가능

[캡슐체스 규칙]
• 폰은 처음에도 한 칸만 앞으로 가요.
• 캐슬링과 앙파상은 없어요.
• 폰이 끝 줄에 닿으면 퀸으로 진화해요.
```

**App Store 이름**
```
캡슐체스: 몬스터 미니 체스
```

**App Store 부제**
```
5×5 판에서 즐기는 미니 체스
```

**App Store 키워드**
```
퍼즐,체크메이트,메이트,보드게임,두뇌게임,전략,초보,입문,배우기,오프라인,귀여운,5x5,캐주얼,한판
```

**App Store 프로모션 텍스트**
```
첫 캡슐을 열면 블루 팀 몬스터들이 튀어나와요! 5×5 배틀로 레드 팀 라이벌 20명을 꺾고 배지를 모아 보세요.
```

---

## en — English (United States)

**Play 앱 이름**
```
Capsule Chess: Mini Chess
```

**Play 간단한 설명**
```
Quick 5×5 chess with monster pieces, daily puzzles, and an offline campaign.
```

**Play 자세한 설명**
```
Open a capsule, meet your monster chess team, and play a quick game of chess on a tiny board!

Capsule Chess is mini chess on a 5×5 board. Every piece is a cute monster — king, queen, rook, bishop, knight and pawns — and the small board keeps games short. It's the easiest way to learn chess, and a fresh challenge if you already play.

■ Open your first capsule
A wobbling capsule is waiting for you. Tap it open, meet your Blue team, and jump straight into your first battle with a finger guide.

■ Capsule League
Battle 20 Red team rivals across 4 capsules, each ending in a Master battle. Win in fewer moves to earn more stars, and collect a badge for every capsule you clear.

■ Capsule Rank
Clear your first capsule to unlock ranked battles and climb from Bronze to Master against the AI. From Gold, Capsule Shuffle mixes up every starting setup, with a new season every month.

■ Learn from every game
After each game, Review shows the move that decided it and a better one to try.

■ Pawns evolve!
The moment a pawn reaches the far row, it sparkles and evolves into a Queen.

■ Daily chess puzzle
A new "mate in N" puzzle every day, the same for everyone. Keep your streak going and share your result with friends.

■ Puzzle Dojo: 120 chess puzzles
From mate in 1 to mate in 3, sharpen your tactics step by step.

■ Learn chess the easy way
8 bite-sized lessons take you from how the pieces move all the way to checkmate. Tap ? anytime to see the rules.

■ The joy of collecting
Earn 18 achievements to unlock new boards like Forest, Ocean, Candy and Night Sky.

■ Free Play
Play against the AI (Easy, Normal or Hard) or challenge a friend on one device.

■ Free to start, one purchase for the rest
• Free: the first capsule (5 stages), Capsule Rank, the Daily Puzzle, Dojo puzzles 1–10, all lessons and Free Play
• Full game (one-time in-app purchase): 15 more League stages and 110 more Dojo puzzles
• Pay once and keep playing. No subscription.

■ Why you'll love it
• Play offline without ads
• No sign-up
• Satisfying sound effects and haptics
• In English, Spanish, Portuguese, German, French, Japanese and Korean. Switch anytime in Settings

[Capsule Chess rules]
• Pawns move one square forward, even on their first move.
• No castling and no en passant.
• A pawn that reaches the last row evolves into a queen.
```

**App Store 이름**
```
Capsule Chess: Mini Chess
```

**App Store 부제**
```
Cute monster chess puzzles
```

**App Store 키워드**
```
puzzle,checkmate,mate,board,strategy,learn,beginner,offline,brain,tactics,cute,5x5,quick,daily,game
```

**App Store 프로모션 텍스트**
```
Open your first capsule and meet the Blue team! Beat 20 rivals in quick 5×5 battles and collect every badge.
```

---

## ja — 日本語

**Play 앱 이름**
```
カプセルチェス: モンスターミニチェス
```

**Play 간단한 설명**
```
かわいいモンスターと5×5ミニチェス!カプセルリーグ、今日のパズル、ポーンの進化
```

**Play 자세한 설명**
```
カプセルから飛び出したチェスモンスターと、1局勝負してみませんか?

カプセルチェスは5×5の小さなボードで遊ぶミニチェス。キング、クイーン、ルーク、ビショップ、ナイト、ポーン、すべての駒がかわいいモンスターになって登場します。ボードが小さいので、サクッと1局楽しめます。チェスの入門にも、チェスを知っている人の新しい遊び方にもぴったりです。

■ はじめてのカプセルを開けよう
最初に待っているのは、ゆらゆら揺れるカプセル。タップするとブルーチームが飛び出して、指ガイドといっしょにすぐ最初のバトル!

■ カプセルリーグ
4つのカプセル、20人のレッドチームと順番にバトル!各カプセルの最後にはマスター戦が待っています。少ない手数で勝つほど★がたくさんもらえ、カプセルをクリアするとバッジをゲット。

■ カプセルランク
最初のカプセルをクリアすると開くランク戦!ブロンズからマスターまで、AIと戦ってポイントを上げよう。ゴールドからは毎回配置が変わるカプセルシャッフル、毎月新シーズン。

■ 振り返りで上達
対局が終わると、勝負を分けた一手と、もっといい手を教えてくれます。

■ ポーンがクイーンに進化!
ポーンが最後の列に着いた瞬間、キラキラの進化演出とともにクイーンに変身します。

■ 今日のパズル
毎日新しい「N手詰め」パズル。同じ日はみんな同じ問題。連続記録をつなげて、結果カードを友だちにシェアしよう。

■ パズル道場 120問
1手詰めから3手詰めまで、やさしい問題から少しずつ実力アップ。

■ チェスがはじめてでも大丈夫
8つの短いレッスンで、駒の動かし方からチェックメイトまで学べます。ルールはいつでも ? ボタンで確認できます。

■ 集める楽しさ
18種類の実績を達成すると、森・海・キャンディ・夜空などの新しいボードが開放されます。

■ フリー対戦
AIの強さ(やさしい・ふつう・むずかしい)を選んで練習したり、1台の端末で友だちと対戦したり。

■ 無料で始めて、購入は一度だけ
• 無料: 最初のカプセル(5ステージ)、カプセルランク、今日のパズル、パズル道場1〜10番、レッスン、フリー対戦
• 完全版(アプリ内で一度だけ購入): カプセルリーグ15ステージとパズル道場110問を追加
• 一度の購入でずっと遊べます。サブスクはありません。

■ おすすめポイント
• 広告なし、オフラインで遊べる
• 会員登録なし
• 気持ちいい効果音と振動
• 日本語・英語・韓国語・スペイン語・ポルトガル語・ドイツ語・フランス語に対応。アプリの設定で切り替えできます

[カプセルチェスのルール]
• ポーンは最初の一手でも1マスだけ進みます。
• キャスリングとアンパッサンはありません。
• ポーンが最後の列に着くとクイーンに進化します。
```

**App Store 이름**
```
カプセルチェス: ミニチェス
```

**App Store 부제**
```
かわいいモンスターと5×5チェス
```

**App Store 키워드**
```
パズル,詰めチェス,チェックメイト,ボードゲーム,脳トレ,戦略,初心者,入門,オフライン,かわいい,5x5,暇つぶし
```

**App Store 프로모션 텍스트**
```
はじめてのカプセルを開けると、ブルーチームのモンスターが飛び出す!5×5のバトルでライバル20人に勝って、バッジを集めよう。
```

---

## es — Español (Latinoamérica · España 공통)

**Play 앱 이름**
```
Capsule Chess: Mini Ajedrez
```

**Play 간단한 설명**
```
¡Ajedrez rápido 5×5 con monstruos! Puzzles diarios, lecciones y sin internet
```

**Play 자세한 설명**
```
¡Abre una cápsula, conoce a tu equipo de monstruos y juega una partida rápida de ajedrez!

Capsule Chess es mini ajedrez en un tablero diminuto de 5×5. Todas las piezas son monstruos adorables —rey, reina, torre, alfil, caballo y peones— y, como el tablero es pequeño, las partidas son cortas. Es la forma más fácil de aprender ajedrez y un reto nuevo si ya sabes jugar.

■ Abre tu primera cápsula
Una cápsula que se tambalea te está esperando. Ábrela con un toque, conoce a tu equipo Azul y lánzate a tu primera batalla con una guía paso a paso.

■ Liga Cápsula
Enfréntate a 20 rivales del equipo Rojo en 4 cápsulas; cada una termina con una batalla de maestro. Gana en menos jugadas para conseguir más estrellas y llévate una medalla por cada cápsula superada.

■ Rango Cápsula
Al superar la primera cápsula se abren las batallas clasificatorias: sube de Bronce a Maestro contra la IA. Desde Oro, cada partida empieza con una colocación sorpresa, y cada mes hay temporada nueva.

■ Aprende de cada partida
Al terminar, el Repaso te muestra la jugada clave y una mejor para probar.

■ ¡Los peones evolucionan!
En cuanto un peón llega a la última fila, brilla y evoluciona a Reina.

■ Puzzle de ajedrez diario
Un nuevo puzzle de "mate en N" cada día, el mismo para todo el mundo. Mantén tu racha y comparte tu resultado con tus amigos.

■ Dojo de puzzles: 120 problemas de ajedrez
Del mate en 1 al mate en 3, mejora tu táctica paso a paso.

■ Aprende ajedrez de forma fácil
8 lecciones cortas te enseñan desde cómo se mueven las piezas hasta el jaque mate. Toca ? cuando quieras para ver las reglas.

■ El placer de coleccionar
Consigue 18 logros para desbloquear tableros nuevos como Bosque, Océano, Dulces y Noche estrellada.

■ Partida libre
Juega contra la IA (Fácil, Normal o Difícil) o reta a un amigo en el mismo dispositivo.

■ Empieza gratis y paga una sola vez
• Gratis: la primera cápsula (5 etapas), Rango Cápsula, el puzzle diario, los puzzles 1 a 10 del Dojo, las lecciones y la partida libre
• Juego completo (compra única dentro de la app): 15 etapas más de la Liga y 110 puzzles más del Dojo
• Pagas una sola vez y sigues jugando. Sin suscripción.

■ Por qué te va a encantar
• Sin anuncios y sin conexión, cuando quieras
• Sin registro
• Efectos de sonido y vibración muy satisfactorios
• En español, inglés, portugués, alemán, francés, japonés y coreano. Cámbialo en Ajustes

[Reglas de Capsule Chess]
• Los peones avanzan una casilla, incluso en su primer movimiento.
• No hay enroque ni captura al paso.
• Un peón que llega a la última fila evoluciona a reina.
```

**App Store 이름**
```
Capsule Chess: Mini Ajedrez
```

**App Store 부제**
```
Ajedrez de monstruos en 5×5
```

**App Store 키워드**
```
puzzle,problemas,jaque,mate,tablero,estrategia,aprender,principiantes,sin internet,mente,táctica
```

**App Store 프로모션 텍스트**
```
¡Abre tu primera cápsula y conoce al equipo Azul! Vence a 20 rivales en batallas rápidas de 5×5 y consigue todas las medallas.
```

---

## pt — Português (Brasil)

**Play 앱 이름**
```
Capsule Chess: Mini Xadrez
```

**Play 간단한 설명**
```
Xadrez rápido 5×5 com monstrinhos! Puzzles diários, lições e jogo offline
```

**Play 자세한 설명**
```
Abra uma cápsula, conheça seu time de monstrinhos e jogue uma partida rápida de xadrez!

Capsule Chess é um mini xadrez num tabuleiro minúsculo de 5×5. Todas as peças são monstrinhos fofos — rei, rainha, torre, bispo, cavalo e peões — e, como o tabuleiro é pequeno, as partidas são curtas. É o jeito mais fácil de aprender xadrez e um desafio novo para quem já joga.

■ Abra sua primeira cápsula
Uma cápsula balançando está esperando por você. Abra com um toque, conheça seu time Azul e comece a primeira batalha com um guia passo a passo.

■ Liga Cápsula
Enfrente 20 rivais do time Vermelho em 4 cápsulas, cada uma terminando numa batalha do mestre. Vença em menos lances para ganhar mais estrelas e leve uma medalha por cápsula concluída.

■ Ranque Cápsula
Ao concluir a primeira cápsula, você libera as partidas ranqueadas: suba do Bronze ao Mestre contra a IA. A partir do Ouro, cada partida começa com uma posição surpresa, e todo mês tem temporada nova.

■ Aprenda com cada partida
No fim de cada jogo, a Revisão mostra o lance decisivo e um melhor para tentar.

■ Os peões evoluem!
Assim que um peão chega à última fileira, ele brilha e evolui para Rainha.

■ Puzzle de xadrez diário
Um novo puzzle de "mate em N" todo dia, o mesmo para todo mundo. Mantenha sua sequência e compartilhe o resultado com os amigos.

■ Dojo de puzzles: 120 problemas de xadrez
Do mate em 1 ao mate em 3, melhore sua tática passo a passo.

■ Aprenda xadrez do jeito fácil
8 lições curtinhas ensinam desde como as peças andam até o xeque-mate. Toque em ? quando quiser para ver as regras.

■ O prazer de colecionar
Ganhe 18 conquistas para desbloquear tabuleiros novos como Floresta, Oceano, Doces e Céu estrelado.

■ Partida livre
Jogue contra a IA (Fácil, Normal ou Difícil) ou desafie um amigo no mesmo aparelho.

■ Comece grátis e pague uma vez só
• Grátis: a primeira cápsula (5 fases), Ranque Cápsula, o puzzle diário, os puzzles 1 a 10 do Dojo, as lições e a partida livre
• Jogo completo (compra única no app): mais 15 fases da Liga e mais 110 puzzles do Dojo
• Pague uma vez só e continue jogando. Sem assinatura.

■ Por que você vai adorar
• Sem anúncios e offline, quando quiser
• Sem cadastro
• Efeitos sonoros e vibração caprichados
• Em português, inglês, espanhol, alemão, francês, japonês e coreano. Mude quando quiser nas Configurações

[Regras do Capsule Chess]
• O peão anda uma casa para a frente, mesmo no primeiro lance.
• Não há roque nem en passant.
• O peão que chega à última fileira evolui para rainha.
```

**App Store 이름**
```
Capsule Chess: Mini Xadrez
```

**App Store 부제**
```
Xadrez de monstrinhos em 5×5
```

**App Store 키워드**
```
puzzle,problemas,xeque,mate,tabuleiro,estratégia,aprender,iniciante,offline,raciocínio,tática,jogo
```

**App Store 프로모션 텍스트**
```
Abra sua primeira cápsula e conheça o time Azul! Vença 20 rivais em batalhas rápidas 5×5 e junte todas as medalhas.
```

---

## de — Deutsch

**Play 앱 이름**
```
Capsule Chess: Mini-Schach
```

**Play 간단한 설명**
```
Schnelles 5×5-Schach mit süßen Monstern! Tagesrätsel, Lektionen, offline
```

**Play 자세한 설명**
```
Öffne eine Kapsel, lerne dein Monster-Team kennen und spiel eine schnelle Partie Schach!

Capsule Chess ist Minischach auf einem winzigen 5×5-Brett. Jede Figur ist ein süßes Monster – König, Dame, Turm, Läufer, Springer und Bauern – und weil das Brett so klein ist, bleiben die Partien schön kurz. Der einfachste Weg, Schach zu lernen, und eine neue Herausforderung, wenn du schon spielst.

■ Öffne deine erste Kapsel
Eine wackelnde Kapsel wartet auf dich. Tipp sie auf, triff dein Team Blau und starte mit einem Finger-Guide direkt in deinen ersten Kampf.

■ Kapsel-Liga
Tritt in 4 Kapseln gegen 20 Gegner von Team Rot an – jede Kapsel endet mit einem Meisterkampf. Gewinne mit weniger Zügen für mehr Sterne und hol dir für jede geschaffte Kapsel ein Abzeichen.

■ Kapsel-Rang
Nach der ersten Kapsel warten Ranglisten-Kämpfe: Steig gegen die KI von Bronze bis Meister auf. Ab Gold beginnt jede Partie mit einer Zufallsaufstellung, und jeden Monat startet eine neue Saison.

■ Aus jeder Partie lernen
Nach jedem Spiel zeigt dir die Analyse den entscheidenden Zug und einen besseren.

■ Bauern werden zur Dame!
Sobald ein Bauer die letzte Reihe erreicht, funkelt er und entwickelt sich zur Dame.

■ Tägliches Schachrätsel
Jeden Tag ein neues „Matt in N“-Rätsel, für alle dasselbe. Halte deine Serie und teile dein Ergebnis mit Freunden.

■ Rätsel-Dojo: 120 Schachrätsel
Von Matt in 1 bis Matt in 3 – verbessere deine Taktik Schritt für Schritt.

■ Schach lernen leicht gemacht
8 kurze Lektionen zeigen dir alles, von den Zügen der Figuren bis zum Schachmatt. Tippe jederzeit auf ?, um die Regeln zu sehen.

■ Sammelspaß
Hol dir 18 Erfolge und schalte neue Bretter wie Wald, Ozean, Bonbon und Sternenhimmel frei.

■ Freies Spiel
Spiel gegen die KI (Leicht, Mittel oder Schwer) oder gegen Freunde an einem Gerät.

■ Kostenlos starten, nur einmal zahlen
• Kostenlos: die erste Kapsel (5 Stufen), Kapsel-Rang, das Tagesrätsel, die Dojo-Rätsel 1–10, alle Lektionen und Freies Spiel
• Vollversion (einmaliger In-App-Kauf): 15 weitere Liga-Stufen und 110 weitere Dojo-Rätsel
• Einmal zahlen und immer weiterspielen. Kein Abo.

■ Darum wirst du es lieben
• Offline und ohne Werbung spielbar
• Keine Anmeldung
• Befriedigende Soundeffekte und Vibration
• Auf Deutsch, Englisch, Spanisch, Portugiesisch, Französisch, Japanisch und Koreanisch. In den Einstellungen umschaltbar

[Regeln von Capsule Chess]
• Bauern ziehen ein Feld vorwärts, auch beim ersten Zug.
• Keine Rochade und kein en passant.
• Ein Bauer auf der letzten Reihe wird zur Dame.
```

**App Store 이름**
```
Capsule Chess: Mini-Schach
```

**App Store 부제**
```
Monster-Schach im 5×5-Format
```

**App Store 키워드**
```
rätsel,matt,schachmatt,brettspiel,strategie,lernen,anfänger,offline,denkspiel,taktik,gehirn,5x5
```

**App Store 프로모션 텍스트**
```
Öffne deine erste Kapsel und lerne Team Blau kennen! Besiege 20 Rivalen in schnellen 5×5-Kämpfen und sammle alle Abzeichen.
```

---

## fr — Français (France · Canada 공통)

**Play 앱 이름**
```
Capsule Chess : Mini Échecs
```

**Play 간단한 설명**
```
Des échecs express 5×5 avec des monstres ! Puzzles, leçons et jeu hors ligne
```

**Play 자세한 설명**
```
Ouvre une capsule, découvre ton équipe de monstres et joue une partie d’échecs express !

Capsule Chess, ce sont des mini échecs sur un minuscule plateau 5×5. Chaque pièce est un adorable monstre — roi, dame, tour, fou, cavalier et pions — et comme le plateau est petit, les parties sont courtes. C’est la façon la plus simple d’apprendre les échecs, et un nouveau défi si tu sais déjà jouer.

■ Ouvre ta première capsule
Une capsule qui se dandine t’attend. Touche-la pour l’ouvrir, découvre ton équipe Bleue et lance-toi dans ton premier combat avec un guide pas à pas.

■ Ligue Capsule
Affronte 20 rivaux de l’équipe Rouge dans 4 capsules, chacune se terminant par un combat de maître. Gagne en moins de coups pour obtenir plus d’étoiles et remporte un badge pour chaque capsule réussie.

■ Rang Capsule
Dès ta première capsule réussie, place aux combats classés : grimpe de Bronze à Maître contre l’IA. Dès l’Or, chaque partie commence avec un placement surprise, et une nouvelle saison démarre chaque mois.

■ Progresse à chaque partie
Après chaque partie, l’Analyse te montre le coup décisif et un meilleur coup à essayer.

■ Les pions évoluent !
Dès qu’un pion atteint la dernière rangée, il scintille et évolue en Dame.

■ Puzzle d’échecs du jour
Un nouveau puzzle « mat en N » chaque jour, le même pour tout le monde. Garde ta série et partage ton résultat avec tes amis.

■ Dojo des puzzles : 120 problèmes d’échecs
Du mat en 1 au mat en 3, progresse en tactique pas à pas.

■ Apprendre les échecs facilement
8 leçons express t’apprennent tout, du déplacement des pièces jusqu’à l’échec et mat. Touche ? à tout moment pour revoir les règles.

■ Le plaisir de collectionner
Débloque 18 succès et de nouveaux plateaux comme Forêt, Océan, Bonbon et Nuit étoilée.

■ Partie libre
Joue contre l’IA (Facile, Normal ou Difficile) ou défie un ami sur le même appareil.

■ Commence gratuitement, paie une seule fois
• Gratuit : la première capsule (5 étapes), Rang Capsule, le puzzle du jour, les puzzles 1 à 10 du Dojo, les leçons et la partie libre
• Jeu complet (achat unique dans l’appli) : 15 étapes de Ligue et 110 puzzles du Dojo en plus
• Paie une seule fois et continue à jouer. Sans abonnement.

■ Pourquoi tu vas adorer
• Sans pub et jouable hors ligne
• Sans inscription
• Effets sonores et vibrations satisfaisants
• En français, anglais, espagnol, portugais, allemand, japonais et coréen. À changer dans les Réglages

[Règles de Capsule Chess]
• Les pions avancent d’une case, même au premier coup.
• Pas de roque ni de prise en passant.
• Un pion qui atteint la dernière rangée évolue en dame.
```

**App Store 이름**
```
Capsule Chess : Mini Échecs
```

**App Store 부제**
```
Échecs de monstres en 5×5
```

**App Store 키워드**
```
puzzle,problèmes,mat,échec,plateau,stratégie,apprendre,débutant,hors ligne,réflexion,tactique,jeu
```

**App Store 프로모션 텍스트**
```
Ouvre ta première capsule et découvre l’équipe Bleue ! Bats 20 rivaux en combats express 5×5 et collectionne tous les badges.
```
